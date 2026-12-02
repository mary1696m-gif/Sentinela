// Liga a API (api/index.js) na porta 3000. O api/index.js já serve a pasta frontend.
const app = require("../api/index.js");

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("Sentinela rodando em http://localhost:" + PORT);
});
