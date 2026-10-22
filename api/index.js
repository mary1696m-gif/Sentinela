const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, "../frontend")));

// BANCO DE DADOS
const DB_FILE = path.join(__dirname, "db.json");

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    return {
      usuarios: [],
      pacientes: [],
      triagens: [],
      consultas: []
    };
  }

  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));

  db.usuarios ||= [];
  db.pacientes ||= [];
  db.triagens ||= [];
  db.consultas ||= [];
  db.chamadas ||= [];

  return db;
}

function writeDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

// LOGIN
app.post("/login", (req, res) => {
  try {
    const { usuario, senha } = req.body || {};

    if (!usuario || !senha) {
      return res.status(400).json({
        erro: "Informe o usuário e a senha."
      });
    }

    const db = readDB();

    const user = db.usuarios.find(
      u => u.usuario === usuario && u.senha === senha
    );

    if (!user) {
      return res.status(401).json({
        erro: "Usuário ou senha incorretos."
      });
    }

    const { senha: senhaOculta, ...usuarioSeguro } = user;
    return res.json(usuarioSeguro);
  } catch (erro) {
    console.error("Erro no login:", erro);
    return res.status(500).json({
      erro: "Erro ao consultar o banco de dados."
    });
  }
});

// CADASTRAR USUÁRIO
app.post("/usuarios", (req, res) => {
  try {
    const { usuario, senha, tipo } = req.body || {};
    const tiposValidos = [
      "triagem",
      "medico",
      "atendimento",
      "medicacoes"
    ];

    if (
      typeof usuario !== "string" ||
      !usuario.trim() ||
      typeof senha !== "string" ||
      !senha ||
      !tiposValidos.includes(tipo)
    ) {
      return res.status(400).json({
        erro: "Informe usuário, senha e tipo válido."
      });
    }

    const db = readDB();
    const nome = usuario.trim();

    if (
      db.usuarios.some(
        u => u.usuario.toLowerCase() === nome.toLowerCase()
      )
    ) {
      return res.status(409).json({
        erro: "Esse usuário já existe."
      });
    }

    const novoUsuario = {
      id: Date.now(),
      usuario: nome,
      senha,
      tipo
    };

    db.usuarios.push(novoUsuario);
    writeDB(db);

    return res.status(201).json({
      mensagem: "Usuário cadastrado com sucesso."
    });
  } catch (erro) {
    console.error("Erro ao cadastrar usuário:", erro);
    return res.status(500).json({
      erro: "Não foi possível cadastrar o usuário."
    });
  }
});

// LISTAR USUÁRIOS
app.get("/usuarios", (req, res) => {
  try {
    const db = readDB();

    return res.json(
      db.usuarios.map(({ senha, ...u }) => u)
    );
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({
      erro: "Não foi possível listar os usuários."
    });
  }
});

// EXCLUIR USUÁRIO
app.delete("/usuarios/:usuario", (req, res) => {
  try {
    const db = readDB();
    const nome = req.params.usuario;

    const indice = db.usuarios.findIndex(
      u => u.usuario === nome
    );

    if (indice === -1) {
      return res.status(404).json({
        erro: "Usuário não encontrado."
      });
    }

    db.usuarios.splice(indice, 1);
    writeDB(db);

    return res.json({
      mensagem: "Usuário excluído com sucesso."
    });
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({
      erro: "Não foi possível excluir o usuário."
    });
  }
});

// ATENDIMENTO
app.post("/atendimento", (req, res) => {
  try {
    const db = readDB();
    const { nome, cpf, tipo } = req.body || {};

    if (!nome) {
      return res.status(400).json({
        erro: "Informe o nome do paciente."
      });
    }

    const paciente = {
      id: Date.now(),
      nome,
      cpf: cpf || "",
      tipo: tipo || "",
      status: "triagem",
      createdAt: new Date().toISOString()
    };

    db.pacientes.push(paciente);
    writeDB(db);

    return res.status(201).json(paciente);
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({
      erro: "Erro ao registrar atendimento."
    });
  }
});

// LISTAR PACIENTES
app.get("/pacientes", (req, res) => {
  try {
    return res.json(readDB().pacientes);
  } catch (erro) {
    console.error("Erro ao listar pacientes:", erro);
    return res.status(500).json({
      erro: "Não foi possível listar os pacientes."
    });
  }
});

// TRIAGEM
app.post("/triagem", (req, res) => {
  try {
    const db = readDB();
    const dados = req.body || {};
    const temperatura =
      dados.temperatura === "" || dados.temperatura == null
        ? null
        : Number(dados.temperatura);

    if (
      temperatura !== null &&
      (!Number.isFinite(temperatura) || temperatura < 0 || temperatura > 100)
    ) {
      return res.status(400).json({
        erro: "Informe uma temperatura válida."
      });
    }

    let risco = dados.risco || "verde";

    if (temperatura !== null && temperatura >= 39) {
      risco = "vermelho";
    } else if (temperatura !== null && temperatura >= 38) {
      risco = "amarelo";
    }

    const nome = typeof dados.nome === "string" ? dados.nome.trim() : "";

    if (!nome) {
      return res.status(400).json({
        erro: "Selecione ou informe o nome do paciente."
      });
    }

    const triagem = {
      id: Date.now(),
      pacienteId: dados.pacienteId || null,
      nome,
      sintoma: dados.sintoma || "",
      temperatura,
      alergia: dados.alergia || "",
      observacao: dados.observacao || "",
      risco,
      status: "aguardando_medico",
      createdAt: new Date().toISOString()
    };

    db.triagens.push(triagem);

    if (triagem.pacienteId) {
      const paciente = db.pacientes.find(
        p => String(p.id) === String(triagem.pacienteId)
      );
      if (paciente) paciente.status = "aguardando_medico";
    }

    writeDB(db);

    return res.status(201).json(triagem);
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({
      erro: "Erro ao registrar triagem."
    });
  }
});

// LISTAR TRIAGENS
app.get("/triagens", (req, res) => {
  try {
    return res.json(readDB().triagens);
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({
      erro: "Erro ao listar triagens."
    });
  }
});

// LISTA DE MEDICAÇÕES
app.get("/lista-medicacoes", (req, res) => {
  res.json([
    "Dipirona",
    "Paracetamol",
    "Ibuprofeno",
    "Amoxicilina",
    "Azitromicina",
    "Loratadina",
    "Omeprazol",
    "Buscopan",
    "Dramin",
    "Soro fisiológico"
  ]);
});

// CONSULTA
app.post("/consulta", (req, res) => {
  try {
    const db = readDB();
    const dados = req.body || {};

    const consulta = {
      id: Date.now(),
      paciente: dados.paciente || "",
      diagnostico: dados.diagnostico || "",
      medicacao: dados.medicacao || "",
      obs: dados.obs || "",
      createdAt: new Date().toISOString()
    };

    db.consultas.push(consulta);
    writeDB(db);

    return res.status(201).json(consulta);
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({
      erro: "Erro ao registrar consulta."
    });
  }
});

// LISTAR CONSULTAS
app.get("/medicacoes", (req, res) => {
  try {
    return res.json(readDB().consultas);
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({
      erro: "Erro ao listar consultas."
    });
  }
});


// CHAMAR PACIENTE NA TV
app.post("/tv/chamar", (req, res) => {
  try {
    const { paciente, localTipo, localNumero } = req.body || {};

    if (typeof paciente !== "string" || !paciente.trim()) {
      return res.status(400).json({ erro: "Informe o nome do paciente." });
    }

    const db = readDB();
    const chamada = {
      id: Date.now(),
      paciente: paciente.trim(),
      localTipo: typeof localTipo === "string" && localTipo.trim() ? localTipo.trim() : "GUICHÊ",
      localNumero: typeof localNumero === "string" && localNumero.trim() ? localNumero.trim() : "01",
      createdAt: new Date().toISOString()
    };

    db.chamadas.unshift(chamada);
    db.chamadas = db.chamadas.slice(0, 20);
    writeDB(db);

    return res.status(201).json({ mensagem: "Paciente chamado na TV.", chamada });
  } catch (erro) {
    console.error("Erro ao chamar paciente na TV:", erro);
    return res.status(500).json({ erro: "Não foi possível chamar o paciente na TV." });
  }
});

// CHAMADA ATUAL E HISTÓRICO DA TV
app.get("/tv/chamada", (req, res) => {
  try {
    const chamadas = readDB().chamadas;
    return res.json({ chamada: chamadas[0] || null, historico: chamadas });
  } catch (erro) {
    console.error("Erro ao carregar chamadas da TV:", erro);
    return res.status(500).json({ erro: "Não foi possível carregar as chamadas." });
  }
});

// INICIAR SERVIDOR
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Sentinela rodando em http://localhost:${PORT}`);
  });
}

module.exports = app;