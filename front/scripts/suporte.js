// ==========================================================================
// SUPORTE.JS — REPARAÊ
// Formulário de suporte e histórico. Somente interface: com
// REPARAE_RECURSOS.suporte = false NADA é enviado; o pedido fica apenas na
// memória da página, rotulado como "não enviado". Contrato proposto em
// INTEGRACAO-BACKEND.md: POST/GET /suporte/chamados.
// Depende de: config.js, utilitarios.js, ui.js, app.js.
// ==========================================================================

const CATEGORIAS_SUPORTE = {
  conta: "Minha conta e acesso", solicitacao: "Problema com uma solicitação", profissional: "Sobre um profissional ou cliente",
  pagamento: "Pagamentos", bug: "Erro ou problema no site", sugestao: "Sugestão ou elogio", outro: "Outro assunto",
};

const suporteEstado = { historico: [] }; // memória da página (não persiste)

/** Ponto único de integração com o backend. */
async function enviarChamadoSuporte(dados) {
  if (!REPARAE_RECURSOS.suporte) return { ok: true, enviado: false };
  try {
    const r = await requisicaoAutenticada("/suporte/chamados", { method: "POST", body: JSON.stringify(dados) });
    return { ok: true, enviado: true, chamado: r };
  } catch (erro) { return { ok: false, erro: erro.message }; }
}

async function carregarHistoricoSuporte() {
  if (!REPARAE_RECURSOS.suporte) return;
  try { suporteEstado.historico = await requisicaoAutenticada("/suporte/chamados"); } catch (_) { /* mantém vazio */ }
}

function renderizarHistoricoSuporte() {
  const alvo = document.getElementById("historicoSuporte");
  if (!suporteEstado.historico.length) {
    alvo.innerHTML = htmlEstadoVazio("support_agent", "Você ainda não enviou nenhum pedido de ajuda.");
    return;
  }
  alvo.innerHTML = suporteEstado.historico.map(function (c) {
    const local = c.local;
    return `<article class="chamado">
      <div class="chamado-topo"><strong>${escaparHtml(c.assunto)}</strong>
        <span class="status-pill ${local ? "s-cancelada" : "s-pendente"}">${local ? "Não enviado" : escaparHtml(c.status || "Aberto")}</span></div>
      <span class="chamado-meta">${escaparHtml(CATEGORIAS_SUPORTE[c.categoria] || c.categoria)} · ${escaparHtml(new Date(c.criado_em || Date.now()).toLocaleString("pt-BR"))}</span>
    </article>`;
  }).join("");
}

function configurarSuporte() {
  const formulario = document.getElementById("formSuporte");
  if (!formulario) return;
  const resultado = document.getElementById("resultadoSuporte");
  document.getElementById("avisoSuporte").hidden = REPARAE_RECURSOS.suporte;
  configurarContadorCaracteres("suporteDescricao", "contadorSuporte");

  const erro = function (id, texto) { document.getElementById(id).textContent = texto; };

  formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();
    resultado.innerHTML = "";
    ["erroSuporteCategoria", "erroSuporteAssunto", "erroSuporteDescricao"].forEach(function (i) { erro(i, ""); });
    const categoria = document.getElementById("suporteCategoria").value;
    const assunto = document.getElementById("suporteAssunto").value.trim();
    const descricao = document.getElementById("suporteDescricao").value.trim();

    let valido = true;
    if (!categoria) { erro("erroSuporteCategoria", "Escolha uma categoria."); valido = false; }
    if (assunto.length < 5) { erro("erroSuporteAssunto", "Escreva um assunto com pelo menos 5 caracteres."); valido = false; }
    if (descricao.length < 20) { erro("erroSuporteDescricao", "Descreva o problema com pelo menos 20 caracteres."); valido = false; }
    if (!valido) return;

    const botao = document.getElementById("botaoEnviarSuporte");
    definirCarregando(botao, true, "Enviando...");
    const r = await enviarChamadoSuporte({ categoria: categoria, assunto: assunto, descricao: descricao });
    definirCarregando(botao, false);

    if (!r.ok) {
      resultado.innerHTML = `<div class="aviso-info suporte-erro" role="alert"><span class="icone">error</span><p><strong>Não foi possível enviar.</strong> ${escaparHtml(r.erro || "Tente novamente em instantes.")} Seu texto foi mantido no formulário.</p></div>`;
      return;
    }
    suporteEstado.historico.unshift({ categoria: categoria, assunto: assunto, criado_em: new Date().toISOString(), local: !r.enviado, status: "Aberto" });
    renderizarHistoricoSuporte();
    formulario.reset();
    document.getElementById("suporteDescricao").dispatchEvent(new Event("input"));
    resultado.innerHTML = r.enviado
      ? '<div class="aviso-info suporte-sucesso"><span class="icone">check_circle</span><p><strong>Pedido enviado!</strong> Você receberá a resposta no e-mail da sua conta.</p></div>'
      : '<div class="aviso-info alerta suporte-sucesso"><span class="icone">science</span><p><strong>Formulário validado — mas NÃO enviado.</strong> O servidor ainda não recebe pedidos de suporte. Ele aparece em "Seus pedidos" apenas nesta página.</p></div>';
  });

  carregarHistoricoSuporte().then(renderizarHistoricoSuporte);
  renderizarHistoricoSuporte();
}

document.addEventListener("DOMContentLoaded", configurarSuporte);
