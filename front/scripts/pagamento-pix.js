// ==========================================================================
// PAGAMENTO-PIX.JS — REPARAÊ
// Tela "Pagar serviço": mostra serviço, profissional, valor, QR Code Pix,
// código copia e cola e status. O valor e o status vêm SEMPRE do servidor;
// o token do Mercado Pago nunca passa pelo navegador.
//   POST /pagamentos/pix                    { solicitacao_id }
//   GET  /pagamentos/solicitacao/:id        (consulta + confirmação via API do MP)
// Depende de: config.js, utilitarios.js, ui.js, app.js (requisicaoAutenticada).
// ==========================================================================

const INTERVALO_CONSULTA_PIX_MS = 5000;
const ROTULO_PIX = {
  criando:    { texto: "Gerando cobrança",       icone: "hourglass_top", classe: "status-andamento" },
  pendente:   { texto: "Aguardando pagamento",   icone: "schedule",      classe: "status-aceita" },
  pago:       { texto: "Pagamento confirmado",   icone: "check_circle",  classe: "status-concluida" },
  expirado:   { texto: "Pix expirado",           icone: "timer_off",     classe: "status-cancelada" },
  rejeitado:  { texto: "Pagamento recusado",     icone: "block",         classe: "status-cancelada" },
  cancelado:  { texto: "Cobrança cancelada",     icone: "cancel",        classe: "status-cancelada" },
  estornado:  { texto: "Pagamento estornado",    icone: "undo",          classe: "status-cancelada" },
  divergente: { texto: "Pagamento em análise",   icone: "policy",        classe: "status-aceita" },
};

document.addEventListener("DOMContentLoaded", function () {
  const raiz = document.getElementById("pagamentoConteudo");
  if (raiz) iniciarTelaPagamento(raiz);
});

async function iniciarTelaPagamento(raiz) {
  const id = Number(new URLSearchParams(location.search).get("id"));
  if (!Number.isInteger(id) || id <= 0) { raiz.innerHTML = htmlEstadoErro("Solicitação inválida."); return; }
  const voltar = `solicitacao-detalhe.html?id=${id}`;
  let tempo = null, contagem = null, pag = null, gerando = false;

  function parar() { clearTimeout(tempo); clearInterval(contagem); }

  async function gerar() {
    if (gerando) return;
    gerando = true; parar();
    raiz.innerHTML = htmlSkeletonLinhas(2, 180);
    try {
      pag = await requisicaoAutenticada("/pagamentos/pix", { method: "POST", body: JSON.stringify({ solicitacao_id: id }) });
      desenhar();
    } catch (erro) {
      raiz.innerHTML = `<a href="${voltar}" class="btn-texto voltar-link"><span class="icone">arrow_back</span> Voltar à solicitação</a>${htmlEstadoErro(erro.message, true)}`;
      const t = raiz.querySelector("[data-tentar-novamente]");
      if (t) t.addEventListener("click", gerar);
    } finally { gerando = false; }
  }

  async function consultar() {
    try {
      pag = await requisicaoAutenticada(`/pagamentos/solicitacao/${id}`);
      if (pag.status === "pendente") { atualizarStatus(); agendar(); } else desenhar();
    } catch (_) { agendar(); }
  }

  function agendar() { clearTimeout(tempo); tempo = setTimeout(consultar, INTERVALO_CONSULTA_PIX_MS); }

  function selo() {
    const r = ROTULO_PIX[pag.status] || ROTULO_PIX.pendente;
    return `<span class="status-badge ${r.classe}" id="seloPix"><span class="icone">${r.icone}</span> ${escaparHtml(r.texto)}</span>`;
  }

  function atualizarStatus() {
    const el = document.getElementById("seloPix");
    if (el) el.outerHTML = selo();
  }

  function restante() {
    const s = Math.max(0, Math.floor((new Date(pag.expiracao) - Date.now()) / 1000));
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }

  function desenhar() {
    parar();
    const pendente = pag.status === "pendente" && pag.qr_code;
    let corpo = "";
    if (pendente) {
      corpo = `
        <div class="pix-qr">
          ${pag.qr_code_base64 ? `<img src="data:image/png;base64,${escaparHtml(pag.qr_code_base64)}" alt="QR Code Pix" width="220" height="220">` : ""}
          <p class="texto-ajuda"><span class="icone">schedule</span> Expira em <strong id="pixRestante">${restante()}</strong></p>
        </div>
        <div class="grupo-campo">
          <label class="rotulo-campo" for="pixCopiaCola">Pix copia e cola</label>
          <textarea id="pixCopiaCola" class="textarea-campo pix-codigo" rows="4" readonly>${escaparHtml(pag.qr_code)}</textarea>
          <button type="button" class="btn btn-primario" id="botaoCopiarPix"><span class="icone">content_copy</span>Copiar código Pix</button>
        </div>
        <p class="texto-ajuda"><span class="icone">sync</span> A confirmação é automática: esta tela atualiza sozinha assim que o pagamento for aprovado.</p>`;
    } else if (pag.status === "pago") {
      corpo = `<div class="pix-resultado pix-ok"><span class="icone">check_circle</span><h2>Pagamento confirmado!</h2><p>Recebemos o seu Pix${pag.pago_em ? " em " + escaparHtml(new Date(pag.pago_em).toLocaleString("pt-BR")) : ""}.</p></div>`;
    } else if (["expirado", "cancelado", "rejeitado"].includes(pag.status)) {
      corpo = `<div class="pix-resultado"><span class="icone">${ROTULO_PIX[pag.status].icone}</span><p>${escaparHtml(ROTULO_PIX[pag.status].texto)}. Gere um novo QR Code para pagar.</p></div>
        <button type="button" class="btn btn-primario" id="botaoNovoPix"><span class="icone">qr_code_2</span>Gerar novo Pix</button>`;
    } else {
      corpo = `<div class="pix-resultado"><span class="icone">${(ROTULO_PIX[pag.status] || ROTULO_PIX.divergente).icone}</span><p>Este pagamento está em análise. Fale com o suporte se precisar de ajuda.</p></div>`;
    }
    raiz.innerHTML = `
      <a href="${voltar}" class="btn-texto voltar-link"><span class="icone">arrow_back</span> Voltar à solicitação</a>
      <section class="cartao pix-cartao">
        <header class="pix-cabecalho"><h1>Pagar serviço</h1>${selo()}</header>
        <dl class="detalhe-dados pix-resumo">
          <div><dt>Serviço</dt><dd>${escaparHtml(pag.servico)}</dd></div>
          <div><dt>Profissional</dt><dd>${escaparHtml(pag.profissional || "—")}</dd></div>
          <div><dt>Valor</dt><dd><strong class="pagamento-valor">${formatarMoeda(pag.valor)}</strong></dd></div>
        </dl>
        ${corpo}
      </section>`;

    const copiar = document.getElementById("botaoCopiarPix");
    if (copiar) copiar.addEventListener("click", async function () {
      const campo = document.getElementById("pixCopiaCola");
      try { await navigator.clipboard.writeText(pag.qr_code); }
      catch (_) { campo.select(); document.execCommand("copy"); }
      mostrarToast("Código Pix copiado.", "sucesso");
    });
    const novo = document.getElementById("botaoNovoPix");
    if (novo) novo.addEventListener("click", gerar);
    if (pendente) {
      contagem = setInterval(function () {
        const el = document.getElementById("pixRestante");
        if (el) el.textContent = restante();
        if (new Date(pag.expiracao) <= Date.now()) { clearInterval(contagem); consultar(); }
      }, 1000);
      agendar();
    }
  }

  document.addEventListener("visibilitychange", function () { if (!document.hidden && pag && pag.status === "pendente") consultar(); });
  await gerar();
}
