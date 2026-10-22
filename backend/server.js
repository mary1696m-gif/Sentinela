
const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

// CONFIGURAÇÕES
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, "../frontend")));

// BANCO DE DADOS
const DB_FILE = path.join(__dirname, "db.json");

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    const bancoInicial = {
      usuarios: [],
      pacientes: [],
      triagens: [],
      consultas: []
    };

    writeDB(bancoInicial);
    return bancoInicial;
  }

  const db = JSON.parse(
    fs.readFileSync(DB_FILE, "utf8")
  );

  // Garante que todas as listas existam
  db.usuarios ||= [];
  db.pacientes ||= [];
  db.triagens ||= [];
  db.consultas ||= [];
  db.chamadas ||= [];

  return db;
}

function writeDB(db) {
  fs.writeFileSync(
    DB_FILE,
    JSON.stringify(db, null, 2),
    "utf8"
  );
}

// TRATAMENTO DE ERROS
app.use((erro, req, res, next) => {
  console.error("Erro no servidor:", erro);

  if (res.headersSent) {
    return next(erro);
  }

  res.status(500).json({
    erro: "Ocorreu um erro interno no servidor."
  });
});

// ==========================
// LOGIN
// ==========================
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
      u =>
        u.usuario === usuario &&
        u.senha === senha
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
      erro: "Não foi possível realizar o login."
    });
  }
});

// ==========================
// CADASTRAR USUÁRIO
// ==========================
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
    const nomeUsuario = usuario.trim();

    const jaExiste = db.usuarios.some(
      u =>
        typeof u.usuario === "string" &&
        u.usuario.toLowerCase() ===
          nomeUsuario.toLowerCase()
    );

    if (jaExiste) {
      return res.status(409).json({
        erro: "Esse usuário já existe."
      });
    }

    const novoUsuario = {
      id: Date.now(),
      usuario: nomeUsuario,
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

// ==========================
// LISTAR USUÁRIOS
// ==========================
app.get("/usuarios", (req, res) => {
  try {
    const db = readDB();

    const usuariosSeguros = db.usuarios.map(
      ({ senha, ...usuario }) => usuario
    );

    return res.json(usuariosSeguros);
  } catch (erro) {
    console.error("Erro ao listar usuários:", erro);

    return res.status(500).json({
      erro: "Não foi possível listar os usuários."
    });
  }
});

// ==========================
// EXCLUIR USUÁRIO
// ==========================
app.delete("/usuarios/:usuario", (req, res) => {
  try {
    const db = readDB();
    const nomeUsuario = req.params.usuario;

    const indice = db.usuarios.findIndex(
      u => u.usuario === nomeUsuario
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
    console.error("Erro ao excluir usuário:", erro);

    return res.status(500).json({
      erro: "Não foi possível excluir o usuário."
    });
  }
});

// ==========================
// CADASTRAR ATENDIMENTO
// ==========================
app.post("/atendimento", (req, res) => {
  try {
    const { nome, cpf, tipo } = req.body || {};

    if (typeof nome !== "string" || !nome.trim()) {
      return res.status(400).json({
        erro: "Informe o nome do paciente."
      });
    }

    const db = readDB();

    const paciente = {
      id: Date.now(),
      nome: nome.trim(),
      cpf: cpf || "",
      tipo: tipo || "",
      status: "triagem",
      createdAt: new Date().toISOString()
    };

    db.pacientes.push(paciente);
    writeDB(db);

    return res.status(201).json(paciente);
  } catch (erro) {
    console.error("Erro ao registrar atendimento:", erro);

    return res.status(500).json({
      erro: "Erro ao registrar atendimento."
    });
  }
});

// ==========================
// LISTAR PACIENTES
// CORRIGIDO: DEFINE O BANCO COM readDB()
// ==========================

app.get("/pacientes", (req, res) => {
  try {
    const db = readDB();
    res.json(db.pacientes);
  } catch (erro) {
    console.error("Erro ao listar pacientes:", erro);
    res.status(500).json({
      erro: "Não foi possível listar os pacientes."
    });
  }
});


// ==========================
// REGISTRAR TRIAGEM
// ==========================
app.post("/triagem", (req, res) => {
  try {
    const db = readDB();
    const dados = req.body || {};

    const temperatura =
      dados.temperatura === "" ||
      dados.temperatura == null
        ? null
        : Number(dados.temperatura);

    if (
      temperatura !== null &&
      (!Number.isFinite(temperatura) ||
        temperatura < 0 ||
        temperatura > 100)
    ) {
      return res.status(400).json({
        erro: "Informe uma temperatura válida."
      });
    }

    let risco = dados.risco || "verde";

    if (temperatura !== null && temperatura >= 39) {
      risco = "vermelho";
    } else if (
      temperatura !== null &&
      temperatura >= 38
    ) {
      risco = "amarelo";
    }

    const triagem = {
      id: Date.now(),
      pacienteId: dados.pacienteId || null,
      nome: dados.nome || "",
      sintoma: dados.sintoma || "",
      temperatura,
      alergia: dados.alergia || "",
      observacao: dados.observacao || "",
      risco,
      status: "aguardando_medico",
      createdAt: new Date().toISOString()
    };

    db.triagens.push(triagem);

    // Atualiza o status do paciente, quando o ID é informado
    if (triagem.pacienteId) {
      const paciente = db.pacientes.find(
        p => String(p.id) === String(triagem.pacienteId)
      );

      if (paciente) {
        paciente.status = "aguardando_medico";
      }
    }

    writeDB(db);

    return res.status(201).json(triagem);
  } catch (erro) {
    console.error("Erro ao registrar triagem:", erro);

    return res.status(500).json({
      erro: "Erro ao registrar triagem."
    });
  }
});

// ==========================
// LISTAR TRIAGENS
// ==========================
app.get("/triagens", (req, res) => {
  try {
    const db = readDB();

    return res.json(db.triagens);
  } catch (erro) {
    console.error("Erro ao listar triagens:", erro);

    return res.status(500).json({
      erro: "Erro ao listar triagens."
    });
  }
});

// ==========================
// LISTA DE MEDICAÇÕES
// ==========================
app.get("/lista-medicacoes", (req, res) => {
  return res.json([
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

// ==========================
// REGISTRAR CONSULTA
// ==========================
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
    console.error("Erro ao registrar consulta:", erro);

    return res.status(500).json({
      erro: "Erro ao registrar consulta."
    });
  }
});

// ==========================
// LISTAR CONSULTAS
// Mantém a rota /medicacoes do projeto original
// ==========================
app.get("/medicacoes", (req, res) => {
  try {
    const db = readDB();

    return res.json(db.consultas);
  } catch (erro) {
    console.error("Erro ao listar consultas:", erro);

    return res.status(500).json({
      erro: "Erro ao listar consultas."
    });
  }
});


// ==========================
// CHAMAR PACIENTE NA TV
// ==========================
app.post("/tv/chamar", (req, res) => {
  try {
    const { paciente, localTipo, localNumero } = req.body || {};

    if (typeof paciente !== "string" || !paciente.trim()) {
      return res.status(400).json({
        erro: "Informe o nome do paciente."
      });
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

    return res.status(201).json({
      mensagem: "Paciente chamado na TV.",
      chamada
    });
  } catch (erro) {
    console.error("Erro ao chamar paciente na TV:", erro);
    return res.status(500).json({
      erro: "Não foi possível chamar o paciente na TV."
    });
  }
});

// ==========================
// CHAMADA ATUAL E HISTÓRICO DA TV
// ==========================
app.get("/tv/chamada", (req, res) => {
  try {
    const chamadas = readDB().chamadas;
    return res.json({
      chamada: chamadas[0] || null,
      historico: chamadas
    });
  } catch (erro) {
    console.error("Erro ao carregar chamadas da TV:", erro);
    return res.status(500).json({
      erro: "Não foi possível carregar as chamadas."
    });
  }
});

// ==========================
// INICIAR SERVIDOR
// ==========================
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(
      `🏥 Hospital Pro rodando em http://localhost:${PORT}`
    );
  });
}

module.exports = app;
