// ==========================================================================
// ADMIN-LOGIN.JS — REPARAÊ
// Interface de acesso administrativo. Usa o MESMO endpoint POST /login do
// site (nenhuma autenticação nova). A verificação tipo === "admin" aqui é só
// de experiência de uso: a autorização real das rotas é do backend.
// ==========================================================================

document.addEventListener("DOMContentLoaded", function () {
  const formulario = document.getElementById("formAdminLogin");
  const mensagem = document.getElementById("mensagemAdminLogin");
  const botao = document.getElementById("botaoAdminEntrar");
  if (!formulario) return;

  function msg(texto, tipo) { mensagem.textContent = texto; mensagem.className = "adm-msg " + tipo; }

  formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();
    const email = document.getElementById("adminEmail").value.trim();
    const senha = document.getElementById("adminSenha").value;
    if (!validarEmail(email) || senha.length < 6) { msg("Informe um e-mail válido e a senha.", "erro"); return; }

    botao.disabled = true;
    msg("Verificando...", "sucesso");
    try {
      const resposta = await fetch(`${API_BASE_URL}/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email, senha: senha }),
      });
      const dados = await resposta.json().catch(function () { return {}; });
      if (!resposta.ok) { msg(dados.detail || "E-mail ou senha inválidos.", "erro"); return; }
      const usuario = dados.usuario;
      if (!usuario || !dados.access_token) { msg("A API não retornou os dados necessários para o login.", "erro"); return; }
      if (usuario.tipo !== "admin") {
        // Não grava sessão: conta comum não deve ficar logada por esta tela.
        msg("Esta conta não tem acesso administrativo.", "erro");
        return;
      }
      sessionStorage.setItem("token", dados.access_token);
      sessionStorage.setItem("usuario", JSON.stringify(usuario));
      msg("Acesso liberado. Redirecionando...", "sucesso");
      setTimeout(function () { window.location.href = "admin.html"; }, 500);
    } catch (erro) {
      msg("Não foi possível conectar com o servidor.", "erro");
    } finally {
      botao.disabled = false;
    }
  });
});
