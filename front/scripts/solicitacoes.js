// ==========================================================================
// SOLICITACOES.JS — REPARAÊ
// Lista, detalhe e avaliação de solicitações (cliente e profissional).
// Depende de: config.js, utilitarios.js, ui.js e app.js (requisicaoAutenticada,
// iniciaisDoNome, htmlEstadoVazio).
//
// A lógica de negócio NÃO mudou: continuam sendo usados
//   GET   /solicitacoes            GET   /solicitacoes/:id
//   PATCH /solicitacoes/:id/status  { status: "Aceita"|"Recusada"|"Concluída"|"Cancelada" }
// Nomes de pessoas/serviços são enriquecidos com endpoints públicos já
// existentes (GET /profissionais/:id e GET /servicos); se falharem, o card
// mostra o identificador numérico.
// ==========================================================================

/* ---------------------------------------------------------------------- */
/* Regras visuais por perfil e status                                     */
/* ---------------------------------------------------------------------- */

/** Ações possíveis (espelham as regras que já existiam em configurarSolicitacaoDetalhe). */
function acoesDaSolicitacao(perfil, status) {
  const chave = infoStatusSolicitacao(status).chave;
  if (perfil === "cliente" && chave === "pendente")
    return [{ novo: "Cancelada", rotulo: "Cancelar pedido", icone: "cancel", classe: "btn-secundario", perigo: true,
              titulo: "Cancelar este pedido?", texto: "O profissional será informado e o pedido não poderá ser reativado." }];
  if (perfil === "profissional" && chave === "pendente")
    return [{ novo: "Aceita", rotulo: "Aceitar", icone: "thumb_up", classe: "btn-primario",
              titulo: "Aceitar este pedido?", texto: "O cliente verá que você aceitou o serviço." },
            { novo: "Recusada", rotulo: "Recusar", icone: "block", classe: "btn-secundario", perigo: true,
              titulo: "Recusar este pedido?", texto: "Essa decisão não pode ser desfeita." }];
  if (perfil === "profissional" && chave === "aceita")
    return [{ novo: "Concluída", rotulo: "Marcar como concluído", icone: "task_alt", classe: "btn-primario",
              titulo: "Marcar serviço como concluído?", texto: "Depois disso o cliente poderá avaliar o seu trabalho." }];
  return [];
}

/** Cliente pode pagar depois que o profissional aceitou e enquanto não houver Pix pago. */
function podePagarSolicitacao(perfil, item) {
  const chave = infoStatusSolicitacao(item.status).chave;
  return perfil === "cliente" && (chave === "aceita" || chave === "concluida") && item.pagamento_status !== "pago";
}

function htmlBotaoPagar(item) {
  return `<a class="btn btn-primario btn-pequeno" href="pagamento.html?id=${encodeURIComponent(item.id)}"><span class="icone">qr_code_2</span>Pagar serviço</a>`;
}

function htmlSeloPago(item) {
  return item.pagamento_status === "pago" ? '<span class="badge-pago-solicitacao"><span class="icone">check_circle</span>Pago</span>' : "";
}

function htmlBotoesAcao(acoes, extra) {
  return acoes.map(function (a) {
    return `<button type="button" class="btn ${a.classe} btn-pequeno${a.perigo ? " btn-contorno-perigo" : ""}" data-novo-status="${escaparHtml(a.novo)}" data-sol-id="${escaparHtml(extra)}"><span class="icone">${a.icone}</span>${escaparHtml(a.rotulo)}</button>`;
  }).join("");
}

function nomeDoPapel(perfil) { return perfil === "profissional" ? "Cliente" : "Profissional"; }

/* ---------------------------------------------------------------------- */
/* Enriquecimento de nomes (cache; falha em silêncio)                     */
/* ---------------------------------------------------------------------- */

const cacheSolicitacoes = { servicos: null, profissionais: {} };

async function buscarCatalogoServicos() {
  if (cacheSolicitacoes.servicos) return cacheSolicitacoes.servicos;
  const r = await chamarApi("/servicos");
  cacheSolicitacoes.servicos = r.ok && Array.isArray(r.dados) ? r.dados : [];
  return cacheSolicitacoes.servicos;
}

async function buscarProfissionalPublico(id) {
  if (cacheSolicitacoes.profissionais[id] !== undefined) return cacheSolicitacoes.profissionais[id];
  const r = await chamarApi(`/profissionais/${encodeURIComponent(id)}`);
  cacheSolicitacoes.profissionais[id] = r.ok ? r.dados : null;
  return cacheSolicitacoes.profissionais[id];
}

/** Preenche nomes reais nos elementos [data-servico-id] e [data-prof-id] dentro de `raiz`. */
async function enriquecerNomes(raiz) {
  const servicos = raiz.querySelectorAll("[data-servico-id]");
  if (servicos.length) {
    const catalogo = await buscarCatalogoServicos();
    servicos.forEach(function (el) {
      const s = catalogo.find(function (c) { return String(c.id) === el.dataset.servicoId; });
      if (s) { el.textContent = s.nome; if (el.dataset.preco !== undefined && s.preco !== undefined) el.dataset.precoValor = s.preco; }
    });
  }
  const ids = Array.from(new Set(Array.from(raiz.querySelectorAll("[data-prof-id]")).map(function (e) { return e.dataset.profId; })));
  await Promise.all(ids.map(async function (id) {
    const p = await buscarProfissionalPublico(id);
    if (!p) return;
    raiz.querySelectorAll(`[data-prof-id="${CSS.escape(id)}"]`).forEach(function (el) { el.textContent = p.nome; });
    raiz.querySelectorAll(`[data-prof-avatar="${CSS.escape(id)}"]`).forEach(function (el) { el.textContent = iniciaisDoNome(p.nome); });
  }));
}

/* ---------------------------------------------------------------------- */
/* Card de solicitação                                                    */
/* ---------------------------------------------------------------------- */

/**
 * @param {object} item  { id, profissional_id, servico_id, status, data, ... }
 * @param {{perfil?:"cliente"|"profissional", compacto?:boolean}} opcoes
 * Compatível com o uso antigo cartaoSolicitacao(item): sem opções assume o perfil da sessão.
 */
function cartaoSolicitacao(item, opcoes) {
  const o = opcoes || {};
  let perfil = o.perfil;
  if (!perfil) { try { perfil = (JSON.parse(sessionStorage.getItem("usuario") || "null") || {}).tipo; } catch (_) {} }
  perfil = perfil === "profissional" ? "profissional" : "cliente";
  const info = infoStatusSolicitacao(item.status);
  const enviada = perfil === "cliente";
  const nomeServico = item.servico_nome || `Serviço #${item.servico_id}`;
  let pessoa;
  if (enviada) {
    const nome = item.profissional_nome || `Profissional #${item.profissional_id}`;
    pessoa = `<span class="avatar avatar-pequeno" data-prof-avatar="${escaparHtml(item.profissional_id)}">${escaparHtml(iniciaisDoNome(item.profissional_nome || "P"))}</span>
      <div><span class="sol-papel">Profissional</span><strong ${item.profissional_nome ? "" : `data-prof-id="${escaparHtml(item.profissional_id)}"`}>${escaparHtml(nome)}</strong></div>`;
  } else {
    const nome = item.cliente_nome || (item.cliente_id ? `Cliente #${item.cliente_id}` : "Cliente");
    pessoa = `<span class="avatar avatar-pequeno avatar-cliente">${escaparHtml(iniciaisDoNome(item.cliente_nome || "C"))}</span>
      <div><span class="sol-papel">Cliente</span><strong>${escaparHtml(nome)}</strong></div>`;
  }
  const acoes = o.compacto ? [] : acoesDaSolicitacao(perfil, item.status);
  const podeAvaliar = perfil === "cliente" && info.chave === "concluida" && !o.compacto;
  return `<article class="sol-card sol-${info.chave}${o.compacto ? " sol-compacto" : ""}" data-sol="${escaparHtml(item.id)}">
    <div class="sol-topo">
      <span class="sol-direcao ${enviada ? "enviada" : "recebida"}"><span class="icone">${enviada ? "north_east" : "south_west"}</span>${enviada ? "Enviada por você" : "Recebida"}</span>
      <span>${htmlSeloPago(item)} ${htmlStatusSolicitacao(item.status)}</span>
    </div>
    <h3 class="sol-servico"><span class="icone">${visualCategoria(item.servico_nome || "").icone}</span><span ${item.servico_nome ? "" : `data-servico-id="${escaparHtml(item.servico_id)}"`}>${escaparHtml(nomeServico)}</span></h3>
    <div class="sol-pessoa">${pessoa}</div>
    <div class="sol-meta"><span><span class="icone">tag</span>${escaparHtml(item.id)}</span>${item.data ? `<span><span class="icone">event</span>${escaparHtml(formatarDataSolicitacao(item.data))}</span>` : ""}</div>
    <div class="sol-acoes">
      <a class="btn btn-secundario btn-pequeno" href="solicitacao-detalhe.html?id=${encodeURIComponent(item.id)}">Ver detalhes<span class="icone">chevron_right</span></a>
      ${htmlBotoesAcao(acoes, item.id)}
      ${!o.compacto && podePagarSolicitacao(perfil, item) ? htmlBotaoPagar(item) : ""}
      ${podeAvaliar ? `<a class="btn btn-primario btn-pequeno" href="solicitacao-detalhe.html?id=${encodeURIComponent(item.id)}#avaliar"><span class="icone">star</span>Avaliar</a>` : ""}
    </div>
  </article>`;
}

/** PATCH de status com confirmação. Devolve true se mudou. */
async function executarMudancaStatus(id, acao, botao) {
  const confirmou = await confirmarAcao({ titulo: acao.titulo, mensagem: acao.texto, confirmar: acao.rotulo, perigo: Boolean(acao.perigo) });
  if (!confirmou) return false;
  definirCarregando(botao, true, "Salvando...");
  try {
    await requisicaoAutenticada(`/solicitacoes/${id}/status`, { method: "PATCH", body: JSON.stringify({ status: acao.novo }) });
    mostrarToast(`Solicitação #${id}: ${infoStatusSolicitacao(acao.novo).rotulo.toLowerCase()}.`, "sucesso");
    return true;
  } catch (erro) {
    mostrarToast(erro.message, "erro");
    definirCarregando(botao, false);
    return false;
  }
}

/* ---------------------------------------------------------------------- */
/* Lista com abas por status                                              */
/* ---------------------------------------------------------------------- */

async function carregarSolicitacoes(container, abas, tipo) {
  const estado = { itens: [], filtro: "todas" };
  const botaoAtualizar = document.getElementById("botaoAtualizarSolicitacoes");

  function renderizar() {
    const contagem = { todas: estado.itens.length };
    Object.keys(STATUS_SOLICITACAO).forEach(function (k) {
      contagem[k] = estado.itens.filter(function (i) { return infoStatusSolicitacao(i.status).chave === k; }).length;
    });
    abas.forEach(function (aba) {
      const n = contagem[aba.dataset.status] || 0;
      let marca = aba.querySelector(".aba-contagem");
      if (!marca) { marca = document.createElement("span"); marca.className = "aba-contagem"; aba.appendChild(marca); }
      marca.textContent = n;
      aba.classList.toggle("ativa", aba.dataset.status === estado.filtro);
      aba.setAttribute("aria-selected", String(aba.dataset.status === estado.filtro));
    });
    const lista = estado.itens
      .filter(function (i) { return estado.filtro === "todas" || infoStatusSolicitacao(i.status).chave === estado.filtro; })
      .sort(function (a, b) { return Number(b.id) - Number(a.id); });
    if (!lista.length) {
      const msg = estado.itens.length === 0
        ? (tipo === "cliente" ? "Você ainda não enviou nenhuma solicitação." : "Você ainda não recebeu solicitações.")
        : "Nenhuma solicitação neste status.";
      container.innerHTML = htmlEstadoVazio("inbox", msg) + (estado.itens.length === 0 && tipo === "cliente" ? '<div style="text-align:center"><a class="btn btn-primario" href="busca.html">Buscar profissionais</a></div>' : "");
      return;
    }
    container.innerHTML = lista.map(function (i) { return cartaoSolicitacao(i, { perfil: tipo }); }).join("");
    enriquecerNomes(container);
  }

  async function carregar() {
    container.innerHTML = htmlSkeletonLinhas(3, 150);
    if (botaoAtualizar) botaoAtualizar.disabled = true;
    try {
      estado.itens = await requisicaoAutenticada("/solicitacoes");
      renderizar();
    } catch (erro) {
      container.innerHTML = htmlEstadoErro(erro.message, true);
    }
    if (botaoAtualizar) botaoAtualizar.disabled = false;
  }

  abas.forEach(function (aba) {
    aba.addEventListener("click", function () { estado.filtro = aba.dataset.status; renderizar(); });
  });
  if (botaoAtualizar) botaoAtualizar.addEventListener("click", carregar);

  container.addEventListener("click", async function (e) {
    if (e.target.closest("[data-tentar-novamente]")) { carregar(); return; }
    const botao = e.target.closest("[data-novo-status]");
    if (!botao) return;
    const id = botao.dataset.solId;
    const item = estado.itens.find(function (i) { return String(i.id) === String(id); });
    if (!item) return;
    const acao = acoesDaSolicitacao(tipo, item.status).find(function (a) { return a.novo === botao.dataset.novoStatus; });
    if (acao && await executarMudancaStatus(id, acao, botao)) carregar();
  });

  await carregar();
}

function configurarSolicitacoesCliente() {
  const container = document.getElementById("listaSolicitacoesCliente");
  if (container) carregarSolicitacoes(container, document.querySelectorAll("#abasSolicitacoesCliente .aba"), "cliente");
}

function configurarSolicitacoesProfissional() {
  const container = document.getElementById("listaSolicitacoesProfissional");
  if (container) carregarSolicitacoes(container, document.querySelectorAll("#abasSolicitacoesProfissional .aba"), "profissional");
}

/* ---------------------------------------------------------------------- */
/* Detalhe da solicitação                                                 */
/* ---------------------------------------------------------------------- */

const ETAPAS_LINHA_DO_TEMPO = [
  { chave: "pendente", rotulo: "Pedido enviado" },
  { chave: "aceita", rotulo: "Aceito pelo profissional" },
  { chave: "concluida", rotulo: "Serviço concluído" },
];

function htmlLinhaDoTempo(status) {
  const info = infoStatusSolicitacao(status);
  if (info.chave === "recusada" || info.chave === "cancelada") {
    return `<ol class="linha-tempo"><li class="feito"><span class="lt-ponto"><span class="icone">check</span></span><span>Pedido enviado</span></li>
      <li class="encerrado"><span class="lt-ponto"><span class="icone">${info.icone}</span></span><span>${info.rotulo === "Recusada" ? "Recusado pelo profissional" : "Cancelado pelo cliente"}</span></li></ol>`;
  }
  const atual = ETAPAS_LINHA_DO_TEMPO.findIndex(function (e) { return e.chave === info.chave; });
  return `<ol class="linha-tempo">${ETAPAS_LINHA_DO_TEMPO.map(function (e, i) {
    const classe = i < atual || (i === atual && info.chave === "concluida") ? "feito" : i === atual ? "atual" : "";
    return `<li class="${classe}"><span class="lt-ponto"><span class="icone">${classe === "feito" ? "check" : "radio_button_unchecked"}</span></span><span>${e.rotulo}</span></li>`;
  }).join("")}</ol>`;
}

const TEXTO_STATUS_DETALHE = {
  cliente: {
    pendente: "Aguardando o profissional responder ao seu pedido.",
    aceita: "O profissional aceitou. Pague o serviço via Pix e combinem os detalhes.",
    recusada: "O profissional não pôde atender este pedido. Você pode buscar outro profissional.",
    concluida: "Serviço concluído. Conte como foi a sua experiência!",
    cancelada: "Você cancelou este pedido.",
  },
  profissional: {
    pendente: "Novo pedido: aceite ou recuse para responder ao cliente.",
    aceita: "Você aceitou este pedido. Marque como concluído ao finalizar.",
    recusada: "Você recusou este pedido.",
    concluida: "Serviço concluído. O cliente poderá deixar uma avaliação.",
    cancelada: "O cliente cancelou este pedido.",
  },
};

async function configurarSolicitacaoDetalhe() {
  const container = document.getElementById("detalheSolicitacaoConteudo");
  if (!container) return;
  const id = Number(new URLSearchParams(location.search).get("id"));
  if (!Number.isInteger(id) || id <= 0) { container.innerHTML = htmlEstadoErro("Solicitação inválida."); return; }
  let usuario = null;
  try { usuario = JSON.parse(sessionStorage.getItem("usuario") || "null"); } catch (_) {}
  const perfil = usuario && usuario.tipo === "profissional" ? "profissional" : "cliente";
  const voltar = perfil === "profissional" ? "solicitacoes-profissional.html" : "solicitacoes-cliente.html";

  async function carregar() {
    container.innerHTML = htmlSkeletonLinhas(2, 160);
    let item;
    try { item = await requisicaoAutenticada(`/solicitacoes/${id}`); }
    catch (erro) { container.innerHTML = `<a href="${voltar}" class="btn-texto voltar-link"><span class="icone">arrow_back</span> Voltar às solicitações</a>` + htmlEstadoErro(erro.message, true); return; }

    const info = infoStatusSolicitacao(item.status);
    const acoes = acoesDaSolicitacao(perfil, item.status);
    const textoStatus = (TEXTO_STATUS_DETALHE[perfil] || {})[info.chave] || "";
    const enviada = perfil === "cliente";
    const contraparte = enviada
      ? `<div class="detalhe-pessoa"><span class="avatar" data-prof-avatar="${escaparHtml(item.profissional_id)}">${escaparHtml(iniciaisDoNome(item.profissional_nome || "P"))}</span>
          <div><span class="sol-papel">Profissional</span><strong data-prof-id="${escaparHtml(item.profissional_id)}">${escaparHtml(item.profissional_nome || "Profissional #" + item.profissional_id)}</strong>
          <a href="perfil-profissional.html?id=${encodeURIComponent(item.profissional_id)}">Ver perfil</a></div></div>`
      : `<div class="detalhe-pessoa"><span class="avatar avatar-cliente">${escaparHtml(iniciaisDoNome(item.cliente_nome || "C"))}</span>
          <div><span class="sol-papel">Cliente</span><strong>${escaparHtml(item.cliente_nome || (item.cliente_id ? "Cliente #" + item.cliente_id : "Cliente"))}</strong></div></div>`;

    container.innerHTML = `
      <a href="${voltar}" class="btn-texto voltar-link"><span class="icone">arrow_back</span> Voltar às solicitações</a>
      <header class="detalhe-cabecalho sol-${info.chave}">
        <div class="detalhe-cabecalho-topo">
          <div><span class="sol-direcao ${enviada ? "enviada" : "recebida"}"><span class="icone">${enviada ? "north_east" : "south_west"}</span>${enviada ? "Enviada por você" : "Recebida de um cliente"}</span>
          <h1>Solicitação #${escaparHtml(item.id)}</h1></div>
          <span>${htmlSeloPago(item)} ${htmlStatusSolicitacao(item.status)}</span>
        </div>
        <p class="detalhe-status-texto">${escaparHtml(textoStatus)}</p>
        ${htmlLinhaDoTempo(item.status)}
      </header>

      <div class="detalhe-grade">
        <section class="cartao"><h2>Serviço</h2>
          <p class="detalhe-servico"><span class="icone">handyman</span><strong data-servico-id="${escaparHtml(item.servico_id)}">${escaparHtml(item.servico_nome || "Serviço #" + item.servico_id)}</strong></p>
          <dl class="detalhe-dados"><div><dt>Data do pedido</dt><dd>${escaparHtml(formatarDataSolicitacao(item.data) || "—")}</dd></div>
          <div><dt>Número</dt><dd>#${escaparHtml(item.id)}</dd></div></dl>
        </section>
        <section class="cartao"><h2>${enviada ? "Profissional" : "Cliente"}</h2>${contraparte}</section>
      </div>

      ${podePagarSolicitacao(perfil, item) ? `<section class="cartao detalhe-acoes"><h2>Pagamento</h2><p class="texto-ajuda">Pague com Pix de forma segura. A confirmação é automática.</p><div class="sol-acoes">${htmlBotaoPagar(item)}</div></section>` : ""}
      ${acoes.length ? `<section class="cartao detalhe-acoes"><h2>O que você pode fazer</h2><div class="sol-acoes" id="acoesSolicitacao">${htmlBotoesAcao(acoes, item.id)}</div></section>` : ""}
      <p id="erroAtualizacaoSolicitacao" role="alert" class="erro-campo"></p>
      <div id="blocoAvaliacao"></div>`;

    enriquecerNomes(container);
    container.querySelectorAll("[data-novo-status]").forEach(function (botao) {
      botao.addEventListener("click", async function () {
        const acao = acoes.find(function (a) { return a.novo === botao.dataset.novoStatus; });
        if (acao && await executarMudancaStatus(id, acao, botao)) carregar();
      });
    });
    const tentar = container.querySelector("[data-tentar-novamente]");
    if (tentar) tentar.addEventListener("click", carregar);

    renderizarBlocoAvaliacao(document.getElementById("blocoAvaliacao"), item, perfil);
    if (location.hash === "#avaliar") { const b = document.getElementById("blocoAvaliacao"); if (b) b.scrollIntoView({ behavior: "smooth" }); }
  }
  await carregar();
}

/* ---------------------------------------------------------------------- */
/* Avaliação do cliente (SOMENTE interface; nada é gravado sem backend)   */
/* Regra exibida ao usuário: só é possível avaliar um serviço CONTRATADO  */
/* e CONCLUÍDO. A regra real precisa ser validada pelo servidor.          */
/* ---------------------------------------------------------------------- */

/**
 * Ponto único de integração. Com REPARAE_RECURSOS.avaliacoes = false não envia nada.
 * Contrato proposto (ver INTEGRACAO-BACKEND.md):
 *   POST /solicitacoes/:id/avaliacao  multipart/form-data { nota, comentario, imagens[] }
 */
async function enviarAvaliacaoCliente(solicitacaoId, nota, comentario, arquivos) {
  if (!REPARAE_RECURSOS.avaliacoes) return { ok: true, enviada: false };
  const token = sessionStorage.getItem("token");
  const form = new FormData();
  form.append("nota", String(nota));
  form.append("comentario", comentario);
  arquivos.forEach(function (a) { form.append("imagens", a, a.name); });
  try {
    const r = await fetch(`${API_BASE_URL}/solicitacoes/${encodeURIComponent(solicitacaoId)}/avaliacao`, {
      method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form,
    });
    if (!r.ok) { const d = await r.json().catch(function () { return null; }); return { ok: false, erro: (d && typeof d.detail === "string") ? d.detail : `Falha ao enviar (${r.status}).` }; }
    return { ok: true, enviada: true };
  } catch (_) { return { ok: false, erro: "Não foi possível conectar com o servidor." }; }
}

function renderizarBlocoAvaliacao(raiz, item, perfil) {
  if (!raiz) return;
  const info = infoStatusSolicitacao(item.status);

  if (perfil === "profissional") {
    raiz.innerHTML = `<section class="cartao bloco-avaliacao"><h2>Avaliação do cliente</h2>
      <p class="texto-ajuda"><span class="icone">verified</span> Depois que o serviço for concluído, o cliente poderá avaliar. As avaliações aparecem no seu perfil público.</p></section>`;
    return;
  }
  if (info.chave !== "concluida") {
    raiz.innerHTML = `<section class="cartao bloco-avaliacao bloqueado" id="avaliar"><h2>Avalie este serviço</h2>
      <p class="texto-ajuda"><span class="icone">lock</span> A avaliação fica disponível depois que o profissional marcar o serviço como <strong>concluído</strong>. Só clientes que contrataram o serviço podem avaliar.</p></section>`;
    return;
  }

  raiz.innerHTML = `<section class="cartao bloco-avaliacao" id="avaliar">
    <h2>Avalie este serviço</h2>
    <p class="selo-contrato"><span class="icone">verified</span> Avaliação vinculada ao serviço concluído #${escaparHtml(item.id)}</p>
    ${REPARAE_RECURSOS.avaliacoes ? "" : '<div class="aviso-info alerta"><span class="icone">science</span><p><strong>Pré-visualização.</strong> O servidor ainda não recebe avaliações: ao enviar, nada será gravado nem publicado. Você verá apenas como a avaliação ficará.</p></div>'}
    <form id="formAvaliacao" novalidate>
      <div class="grupo-campo"><span class="rotulo-campo" id="rotuloNota">Sua nota *</span><div id="seletorNota" aria-labelledby="rotuloNota"></div><span class="erro-campo" id="erroNota"></span></div>
      <div class="grupo-campo"><label class="rotulo-campo" for="textoAvaliacao">Conte como foi</label>
        <textarea id="textoAvaliacao" class="textarea-campo" maxlength="1000" rows="5" placeholder="Pontualidade, qualidade do trabalho, atendimento..."></textarea>
        <div class="contador-linha"><span>Seja respeitoso e descreva apenas o serviço contratado.</span><span class="contador" id="contadorAvaliacao">0/1000</span></div></div>
      <div class="grupo-campo"><span class="rotulo-campo">Fotos do serviço (opcional)</span><div id="anexosAvaliacao"></div></div>
      <button type="submit" class="btn btn-primario" id="botaoEnviarAvaliacao"><span class="icone">send</span>Enviar avaliação</button>
      <p id="mensagemAvaliacao" class="mensagem-formulario" role="status"></p>
    </form></section>`;

  const seletor = criarSeletorEstrelas(document.getElementById("seletorNota"));
  const anexos = criarGerenciadorImagens({ raiz: document.getElementById("anexosAvaliacao"), max: 4, tamanhoMaxMB: 5, rotuloAdicionar: "Adicionar foto", textoVazio: "Até 4 fotos de até 5 MB." });
  configurarContadorCaracteres("textoAvaliacao", "contadorAvaliacao");

  document.getElementById("formAvaliacao").addEventListener("submit", async function (e) {
    e.preventDefault();
    const erroNota = document.getElementById("erroNota");
    const mensagem = document.getElementById("mensagemAvaliacao");
    erroNota.textContent = "";
    if (!seletor.obter()) { erroNota.textContent = "Escolha uma nota de 1 a 5 estrelas."; return; }
    const botao = document.getElementById("botaoEnviarAvaliacao");
    const comentario = document.getElementById("textoAvaliacao").value.trim();
    definirCarregando(botao, true, "Enviando...");
    const r = await enviarAvaliacaoCliente(item.id, seletor.obter(), comentario, anexos.arquivos());
    if (!r.ok) { definirCarregando(botao, false); mostrarMensagem(mensagem, r.erro, "erro"); return; }

    const previa = normalizarAvaliacao({ nota: seletor.obter(), comentario: comentario, autor: (usuarioNome() || "Você"), data: new Date().toISOString(), imagens: anexos.itens().map(function (i) { return i.url; }), previa: !r.enviada });
    raiz.querySelector("form").hidden = true;
    const topo = r.enviada
      ? '<div class="aviso-info"><span class="icone">check_circle</span><p><strong>Avaliação enviada.</strong> Obrigado por ajudar outros clientes!</p></div>'
      : '<div class="aviso-info alerta"><span class="icone">science</span><p><strong>Pré-visualização local.</strong> Esta avaliação NÃO foi enviada (o servidor ainda não aceita avaliações). Assim ela aparecerá no perfil do profissional.</p></div>';
    raiz.querySelector(".bloco-avaliacao").insertAdjacentHTML("beforeend", topo + htmlAvaliacaoCard(previa));
  });
}

function usuarioNome() {
  try { return (JSON.parse(sessionStorage.getItem("usuario") || "null") || {}).nome || ""; } catch (_) { return ""; }
}
