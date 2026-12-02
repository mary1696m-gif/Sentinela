const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();

app.use(express.json());
app.use(cors());

app.use(express.static(path.join(__dirname, "../frontend")));

// Verificação simples para o Render confirmar que o servidor está ativo.
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", app: "Sentinela" });
});

// Localmente usa api/db.json; no Render pode apontar para um disco persistente via DB_FILE.
const DB_FILE = process.env.DB_FILE || path.join(__dirname, "db.json");

function readDB() {
  const vazio = {
    usuarios: [],
    pacientes: [],
    triagens: [],
    consultas: [],
    chamadas: [],
    estoque: [],
    historicoEstoque: []
  };

  if (!fs.existsSync(DB_FILE)) {
    return vazio;
  }

  // Completa as listas que faltarem no db.json (evita "undefined") e ignora BOM do Windows
  const texto = fs.readFileSync(DB_FILE, "utf8").replace(/^\uFEFF/, "");
  return { ...vazio, ...JSON.parse(texto) };
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// LOGIN
app.post("/login", (req, res) => {
  const db = readDB();

  const user = db.usuarios.find(u =>
    u.usuario === req.body.usuario &&
    u.senha === req.body.senha
  );

  if (!user) {
    return res.status(401).json({
      erro: "Login inválido"
    });
  }

  res.json(user);
});

// USUÁRIOS (tela de administração)
const TIPOS = ["atendimento", "triagem", "medico"];

app.get("/usuarios", (req, res) => {
  const db = readDB();
  // nunca devolve a senha na listagem
  res.json(db.usuarios.map(u => ({ usuario: u.usuario, tipo: u.tipo })));
});

app.post("/usuarios", (req, res) => {
  const db = readDB();

  const usuario = String(req.body.usuario || "").trim();
  const senha = String(req.body.senha || "");
  const tipo = String(req.body.tipo || "");

  if (!usuario || !senha || !tipo) {
    return res.status(400).json({ erro: "Preencha todos os campos." });
  }

  if (!TIPOS.includes(tipo)) {
    return res.status(400).json({ erro: "Setor inválido." });
  }

  if (db.usuarios.some(u => u.usuario.toLowerCase() === usuario.toLowerCase())) {
    return res.status(409).json({ erro: "Esse usuário já existe." });
  }

  db.usuarios.push({ usuario, senha, tipo });
  writeDB(db);

  res.status(201).json({ usuario, tipo });
});

// ATENDIMENTO
app.post("/atendimento", (req, res) => {
  const db = readDB();

  const paciente = {
    id: Date.now(),
    nome: req.body.nome,
    cpf: req.body.cpf,
    tipo: req.body.tipo,
    status: "triagem",
    createdAt: new Date()
  };

  db.pacientes.push(paciente);
  writeDB(db);

  res.json(paciente);
});

// LISTAR PACIENTES (fila da triagem)
app.get("/pacientes", (req, res) => {
  const db = readDB();
  res.json(db.pacientes);
});

// TRIAGEM
app.post("/triagem", (req, res) => {
  const db = readDB();

  let risco = req.body.risco;

  if (req.body.temperatura >= 39) {
    risco = "vermelho";
  } else if (req.body.temperatura >= 38) {
    risco = "amarelo";
  } else if (!risco) {
    risco = "verde";
  }

  const triagem = {
    id: Date.now(),
    nome: req.body.nome,
    sintoma: req.body.sintoma,
    temperatura: req.body.temperatura,
    alergia: req.body.alergia,
    observacao: req.body.observacao,
    risco,
    status: "aguardando_medico",
    createdAt: new Date()
  };

  db.triagens.push(triagem);

  // o paciente triado sai da fila de triagem e segue para o médico
  const nomeTriado = String(req.body.nome || "").trim().toLowerCase();
  const paciente = db.pacientes.find(p =>
    p.status === "triagem" &&
    String(p.nome).trim().toLowerCase() === nomeTriado
  );
  if (paciente) paciente.status = "aguardando_medico";

  writeDB(db);

  res.json(triagem);
});

// LISTAR TRIAGENS
app.get("/triagens", (req, res) => {
  const db = readDB();
  res.json(db.triagens);
});

// IMPLEMENTADO: rota com lista fixa de medicações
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
  const db = readDB();

  const consulta = {
    id: Date.now(),
    paciente: req.body.paciente,
    diagnostico: req.body.diagnostico,
    medicacao: req.body.medicacao,
    obs: req.body.obs,
    createdAt: new Date()
  };

  db.consultas.push(consulta);
  writeDB(db);

  res.json(consulta);
});

// MEDICAÇÕES
app.get("/medicacoes", (req, res) => {
  const db = readDB();
  res.json(db.consultas);
});

// TV: CHAMAR PACIENTE
app.post("/tv/chamar", (req, res) => {
  const db = readDB();

  const paciente = String(req.body.paciente || "").trim();

  if (!paciente) {
    return res.status(400).json({ erro: "Informe o paciente." });
  }

  const chamada = {
    id: Date.now(),
    localTipo: req.body.localTipo || "GUICHÊ",
    localNumero: req.body.localNumero || req.body.LocalNumero || "01",
    paciente,
    createdAt: new Date()
  };

  db.chamadas = [chamada, ...db.chamadas].slice(0, 20);
  writeDB(db);

  res.json(chamada);
});

// TV: ÚLTIMA CHAMADA + HISTÓRICO
app.get("/tv/chamada", (req, res) => {
  const db = readDB();
  const [chamada = null, ...resto] = db.chamadas;

  res.set("Cache-Control", "no-store");
  res.json({ chamada, historico: resto.slice(0, 4) });
});

// ALMOXARIFADO / ESTOQUE
// Todas as alterações são salvas no mesmo db.json usado pelo restante do sistema.
function registrarHistoricoEstoque(db, dados) {
  const registro = {
    id: Date.now(),
    tipo: dados.tipo,
    medicamentoId: dados.medicamentoId ?? null,
    nome: dados.nome,
    qtd: dados.qtd,
    unidade: dados.unidade || "unidades",
    observacao: dados.observacao || "",
    responsavel: dados.responsavel || "Almoxarifado",
    createdAt: new Date().toISOString()
  };

  db.historicoEstoque.unshift(registro);
  db.historicoEstoque = db.historicoEstoque.slice(0, 500);
  return registro;
}

function encontrarMedicamento(db, id) {
  return db.estoque.find(item => String(item.id) === String(id));
}

function ajustarQuantidade(req, res) {
  const body = req.body || {};
  const db = readDB();
  const medicamento = encontrarMedicamento(db, req.params.id);

  if (!medicamento) {
    return res.status(404).json({ erro: "Medicamento não encontrado." });
  }

  const quantidade = Number(body.quantidade);
  if (!Number.isInteger(quantidade) || quantidade === 0) {
    return res.status(400).json({ erro: "Informe uma quantidade inteira diferente de zero." });
  }

  const novaQuantidade = Number(medicamento.quantidade) + quantidade;
  if (novaQuantidade < 0) {
    return res.status(400).json({ erro: "A quantidade em estoque não pode ficar negativa." });
  }

  medicamento.quantidade = novaQuantidade;
  medicamento.updatedAt = new Date().toISOString();

  registrarHistoricoEstoque(db, {
    tipo: quantidade > 0 ? "reposicao" : "ajuste",
    medicamentoId: medicamento.id,
    nome: medicamento.nome,
    qtd: quantidade,
    unidade: medicamento.unidade,
    observacao: body.observacao,
    responsavel: body.responsavel
  });

  writeDB(db);
  return res.json({ mensagem: "Estoque atualizado com sucesso.", medicamento });
}

// Lista todos os medicamentos cadastrados.
app.get("/estoque", (req, res) => {
  const db = readDB();
  const estoque = [...db.estoque].sort((a, b) =>
    String(a.nome).localeCompare(String(b.nome), "pt-BR")
  );
  res.set("Cache-Control", "no-store");
  res.json(estoque);
});

// Cadastra um novo medicamento com saldo inicial.
app.post("/estoque", (req, res) => {
  const body = req.body || {};
  const db = readDB();
  const nome = String(body.nome || "").trim();
  const unidade = String(body.unidade || "unidades").trim();
  const categoria = String(body.categoria || "geral").trim();
  const quantidade = Number(body.quantidade);

  if (!nome) {
    return res.status(400).json({ erro: "Informe o nome do medicamento." });
  }
  if (!Number.isInteger(quantidade) || quantidade <= 0) {
    return res.status(400).json({ erro: "A quantidade inicial deve ser um número inteiro maior que zero." });
  }

  const jaExiste = db.estoque.some(item =>
    String(item.nome).trim().toLowerCase() === nome.toLowerCase()
  );
  if (jaExiste) {
    return res.status(409).json({ erro: "Esse medicamento já está cadastrado. Use a opção Repor Estante." });
  }

  const agora = new Date().toISOString();
  const medicamento = {
    id: Date.now(), nome, quantidade, unidade, categoria,
    createdAt: agora, updatedAt: agora
  };

  db.estoque.push(medicamento);
  registrarHistoricoEstoque(db, {
    tipo: "entrada",
    medicamentoId: medicamento.id,
    nome: medicamento.nome,
    qtd: quantidade,
    unidade: medicamento.unidade,
    observacao: "Cadastro inicial",
    responsavel: body.responsavel
  });

  writeDB(db);
  res.status(201).json({ mensagem: "Medicamento cadastrado no estoque.", medicamento });
});

// Reposição ou ajuste: quantidade positiva adiciona; negativa retira.
app.patch("/estoque/:id", ajustarQuantidade);
// Compatibilidade com a versão anterior da página, que usava POST para editar.
app.post("/estoque/:id", ajustarQuantidade);

// Histórico de entradas, reposições, ajustes e remoções.
app.get("/estoque/historico", (req, res) => {
  const db = readDB();
  res.set("Cache-Control", "no-store");
  res.json(db.historicoEstoque);
});

// Remove um medicamento do cadastro.
app.delete("/estoque/:id", (req, res) => {
  const body = req.body || {};
  const db = readDB();
  const indice = db.estoque.findIndex(item => String(item.id) === String(req.params.id));

  if (indice === -1) {
    return res.status(404).json({ erro: "Medicamento não encontrado." });
  }

  const [medicamento] = db.estoque.splice(indice, 1);
  registrarHistoricoEstoque(db, {
    tipo: "remocao",
    medicamentoId: medicamento.id,
    nome: medicamento.nome,
    qtd: medicamento.quantidade,
    unidade: medicamento.unidade,
    observacao: "Medicamento removido do cadastro",
    responsavel: body.responsavel
  });

  writeDB(db);
  res.json({ mensagem: "Medicamento removido do estoque.", medicamento });
});

// START
module.exports = app;