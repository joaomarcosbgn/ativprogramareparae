// ==========================================================================
// UI.JS — REPARAÊ
// Biblioteca de componentes de interface reutilizáveis (somente frontend).
// Depende de: utilitarios.js (escaparHtml) e, opcionalmente, dados.js
// (CATEGORIAS). Deve ser carregado ANTES de app.js / cadastro.js.
//
// Conteúdo:
//   1. REPARAE_RECURSOS  — chaves que ligam recursos que dependem do backend
//   2. Ícones/categorias — mapeamento único categoria -> ícone/gradiente
//   3. Estrelas          — exibição (inclui meia estrela) e seletor 1–5
//   4. Imagens           — gerenciador com pré-visualização local
//   5. Avaliações        — normalização e cartões (sem dados fictícios)
//   6. Status            — mapa único dos status de solicitação
//   7. Feedback          — diálogo de confirmação, toast, estados, botão
// ==========================================================================

/* ---------------------------------------------------------------------- */
/* 1. Recursos que dependem do backend                                    */
/* Mantenha em false até o endpoint existir (ver INTEGRACAO-BACKEND.md).  */
/* Com false, a tela funciona só no navegador e AVISA que nada é enviado. */
/* ---------------------------------------------------------------------- */

const REPARAE_RECURSOS = {
  avaliacoes: false, // GET /profissionais/:id/avaliacoes · POST /solicitacoes/:id/avaliacao
  suporte: false,    // GET/POST /suporte/chamados
  fotos: false,      // POST /me/profissional/foto · /me/profissional/portfolio
};

/* ---------------------------------------------------------------------- */
/* 2. Categorias, ícones e gradientes                                     */
/* A API devolve a categoria como TEXTO livre (campo "especialidade").    */
/* Este mapa resolve o texto -> categoria do catálogo -> ícone próprio.   */
/* ---------------------------------------------------------------------- */

function normalizarTexto(valor) {
  return String(valor === null || valor === undefined ? "" : valor)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// Palavras-chave por categoria (ordem = prioridade; casos específicos primeiro).
const PALAVRAS_CATEGORIA = [
  ["automotivo", /automot|mecanic|funilar|veicul|carro|moto\b|lava.?jato/],
  ["tecnologia", /tecnolog|inform|computad|software|wi-?fi|redes|suporte tecnico|celular|\bti\b/],
  ["foto", /foto|video|filmag|ensaio/],
  ["eventos", /evento|festa|buffet|cerimon|\bdj\b/],
  ["pets", /\bpets?\b|cachorr|\bcaes?\b|veterin|tosa|adestr/],
  ["beleza", /belez|cabele|manicur|pedicur|maquiag|barbeir|estetic|sobrancel/],
  ["esporte", /esport|personal|yoga|nutri|massag|bem-?estar|fitness|academia/],
  ["educacao", /educ|aula|professor|escolar|idioma|ingles|reforco|musica|prova/],
  ["transporte", /transport|mudanc|frete|carreto|motorista|carga/],
  ["empresas", /contab|jurid|advog|consultor|marketing|traduc|profissionais/],
  ["design", /design|ilustr|identidade|logo|interiores/],
  ["casa", /casa|manutenc|encana|eletric|pintur|jardin|limpez|pedreir|marcen|diarista|chaveiro|montagem|reforma/],
];

/** Resolve um texto (nome de categoria/serviço/especialidade) para uma categoria do catálogo. */
function categoriaPorNome(nome) {
  const alvo = normalizarTexto(nome);
  if (!alvo || typeof CATEGORIAS === "undefined") return null;
  const exata = CATEGORIAS.find(function (c) { return c.id === alvo || normalizarTexto(c.nome) === alvo; });
  if (exata) return exata;
  const porServico = CATEGORIAS.find(function (c) {
    return c.servicos.some(function (s) { return normalizarTexto(s) === alvo; });
  });
  if (porServico) return porServico;
  for (const par of PALAVRAS_CATEGORIA) {
    if (par[1].test(alvo)) return CATEGORIAS.find(function (c) { return c.id === par[0]; }) || null;
  }
  return null;
}

/** { id, icone, nome } — sempre devolve algo utilizável (ícone genérico se não houver correspondência). */
function visualCategoria(nome) {
  const cat = categoriaPorNome(nome);
  return cat
    ? { id: cat.id, icone: cat.icone, nome: cat.nome }
    : { id: "", icone: "handyman", nome: String(nome || "").trim() };
}

/* ---------------------------------------------------------------------- */
/* 3. Estrelas                                                            */
/* ---------------------------------------------------------------------- */

const SVG_ESTRELA = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9z"/></svg>';

function formatarNota(nota) {
  return Number(nota).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Estrelas somente leitura, com meia estrela (arredonda a 0,5). */
function htmlEstrelas(nota, classeExtra) {
  const valor = Math.max(0, Math.min(5, Number(nota) || 0));
  const arredondada = Math.round(valor * 2) / 2;
  let miolo = "";
  for (let i = 1; i <= 5; i++) {
    const parte = Math.max(0, Math.min(1, arredondada - (i - 1)));
    miolo += `<span class="estrela">${SVG_ESTRELA}<span class="estrela-cheia" style="width:${parte * 100}%">${SVG_ESTRELA}</span></span>`;
  }
  return `<span class="estrelas ${classeExtra || ""}" role="img" aria-label="Nota ${formatarNota(valor)} de 5">${miolo}</span>`;
}

/** "4,8 ★★★★★ (132 avaliações)" ou "Ainda sem avaliações". */
function htmlResumoAvaliacao(media, total) {
  if (!total) return '<span class="resumo-avaliacao sem-nota">Ainda sem avaliações</span>';
  return `<span class="resumo-avaliacao"><strong>${formatarNota(media)}</strong>${htmlEstrelas(media)}<span class="contagem">(${total} ${total === 1 ? "avaliação" : "avaliações"})</span></span>`;
}

const ROTULOS_NOTA = ["", "Ruim", "Regular", "Bom", "Muito bom", "Excelente"];

/**
 * Seletor interativo de 1 a 5 estrelas (radiogroup acessível, com teclado).
 * @returns {{obter:function():number, definir:function(number), limpar:function()}}
 */
function criarSeletorEstrelas(raiz, opcoes) {
  const config = opcoes || {};
  let valor = Number(config.valor) || 0;
  let previa = 0;
  raiz.classList.add("seletor-estrelas");
  raiz.setAttribute("role", "radiogroup");
  raiz.setAttribute("aria-label", config.rotulo || "Sua nota de 1 a 5 estrelas");
  raiz.innerHTML = [1, 2, 3, 4, 5].map(function (n) {
    return `<button type="button" class="seletor-estrela" role="radio" data-nota="${n}" aria-checked="false" aria-label="${n} ${n === 1 ? "estrela" : "estrelas"} — ${ROTULOS_NOTA[n]}">${SVG_ESTRELA}</button>`;
  }).join("") + '<span class="seletor-estrelas-rotulo" aria-live="polite"></span>';
  const botoes = Array.from(raiz.querySelectorAll(".seletor-estrela"));
  const rotulo = raiz.querySelector(".seletor-estrelas-rotulo");

  function pintar() {
    const mostrado = previa || valor;
    botoes.forEach(function (b) {
      const n = Number(b.dataset.nota);
      b.classList.toggle("ativa", n <= mostrado);
      b.setAttribute("aria-checked", String(n === valor));
      b.tabIndex = (valor ? n === valor : n === 1) ? 0 : -1;
    });
    rotulo.textContent = mostrado ? `${mostrado}/5 · ${ROTULOS_NOTA[mostrado]}` : "Toque para avaliar";
  }
  function definir(n) {
    valor = Math.max(0, Math.min(5, Number(n) || 0));
    previa = 0;
    pintar();
    if (typeof config.onChange === "function") config.onChange(valor);
  }
  botoes.forEach(function (b) {
    const n = Number(b.dataset.nota);
    b.addEventListener("click", function () { definir(n); });
    b.addEventListener("mouseenter", function () { previa = n; pintar(); });
    b.addEventListener("mouseleave", function () { previa = 0; pintar(); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); definir(Math.min(5, (valor || 0) + 1)); botoes[Math.max(0, valor - 1)].focus(); }
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); definir(Math.max(1, (valor || 2) - 1)); botoes[Math.max(0, valor - 1)].focus(); }
    });
  });
  pintar();
  return { obter: function () { return valor; }, definir: definir, limpar: function () { definir(0); } };
}

/* ---------------------------------------------------------------------- */
/* 4. Gerenciador de imagens (pré-visualização local, sem upload)         */
/* Usado no portfólio, na foto de perfil e nos anexos da avaliação.       */
/* ---------------------------------------------------------------------- */

const TIPOS_IMAGEM_ACEITOS = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Validação de UX (o servidor precisa validar de novo). Devolve texto de erro ou "". */
function validarArquivoImagem(arquivo, tamanhoMaxMB) {
  if (!TIPOS_IMAGEM_ACEITOS.includes(arquivo.type)) return `"${arquivo.name}" não é uma imagem aceita (use JPG, PNG, WebP ou GIF).`;
  if (arquivo.size > tamanhoMaxMB * 1024 * 1024) return `"${arquivo.name}" passa de ${tamanhoMaxMB} MB.`;
  return "";
}

/**
 * @param {{raiz:HTMLElement, multiplo?:boolean, max?:number, tamanhoMaxMB?:number,
 *          rotuloAdicionar?:string, textoVazio?:string, formato?:"quadrado"|"redondo",
 *          onChange?:function(Array)}} cfg
 */
function criarGerenciadorImagens(cfg) {
  const multiplo = cfg.multiplo !== false;
  const max = multiplo ? (cfg.max || 8) : 1;
  const tamanhoMaxMB = cfg.tamanhoMaxMB || 5;
  const itens = [];
  let sequencia = 1;

  const raiz = cfg.raiz;
  raiz.classList.add("gi");
  if (cfg.formato === "redondo") raiz.classList.add("gi-redondo");
  raiz.innerHTML = '<div class="gi-grade"></div><p class="gi-vazio"></p><p class="gi-erro" role="alert"></p>';
  const grade = raiz.querySelector(".gi-grade");
  const vazio = raiz.querySelector(".gi-vazio");
  const erro = raiz.querySelector(".gi-erro");
  vazio.textContent = cfg.textoVazio || "Nenhuma imagem adicionada ainda.";

  const entrada = document.createElement("input");
  entrada.type = "file";
  entrada.accept = TIPOS_IMAGEM_ACEITOS.join(",");
  entrada.multiple = multiplo;
  entrada.hidden = true;
  raiz.appendChild(entrada);

  const botaoAdicionar = document.createElement("button");
  botaoAdicionar.type = "button";
  botaoAdicionar.className = "gi-adicionar";
  botaoAdicionar.innerHTML = `<span class="icone">add_a_photo</span><span>${escaparHtml(cfg.rotuloAdicionar || (multiplo ? "Adicionar fotos" : "Escolher foto"))}</span>`;
  botaoAdicionar.addEventListener("click", function () { entrada.click(); });
  grade.appendChild(botaoAdicionar);

  function avisar() { if (typeof cfg.onChange === "function") cfg.onChange(itens.slice()); }

  function atualizarEstado() {
    botaoAdicionar.hidden = multiplo && itens.length >= max;
    // Modo "uma só imagem": o botão vira "Trocar".
    if (!multiplo) botaoAdicionar.querySelector("span:last-child").textContent = itens.length ? "Trocar foto" : (cfg.rotuloAdicionar || "Escolher foto");
    vazio.hidden = itens.length > 0;
    raiz.classList.toggle("gi-com-itens", itens.length > 0);
  }

  function removerPorId(id) {
    const i = itens.findIndex(function (item) { return item.id === id; });
    if (i === -1) return;
    URL.revokeObjectURL(itens[i].url);
    itens[i].elemento.remove();
    itens.splice(i, 1);
    erro.textContent = "";
    atualizarEstado();
    avisar();
  }

  function criarTile(item) {
    const tile = document.createElement("div");
    tile.className = "gi-item carregando";
    tile.innerHTML = `<span class="gi-spinner" aria-hidden="true"></span>
      <img alt="Pré-visualização: ${escaparHtml(item.nome)}" hidden>
      <span class="gi-falha">Não foi possível exibir esta imagem</span>
      <button type="button" class="gi-remover" aria-label="Remover ${escaparHtml(item.nome)}"><span class="icone">close</span></button>`;
    const img = tile.querySelector("img");
    img.addEventListener("load", function () { tile.classList.remove("carregando"); img.hidden = false; });
    img.addEventListener("error", function () { tile.classList.remove("carregando"); tile.classList.add("falhou"); });
    img.src = item.url;
    tile.querySelector(".gi-remover").addEventListener("click", function () { removerPorId(item.id); });
    return tile;
  }

  function adicionar(arquivos) {
    const mensagens = [];
    Array.from(arquivos).forEach(function (arquivo) {
      const problema = validarArquivoImagem(arquivo, tamanhoMaxMB);
      if (problema) { mensagens.push(problema); return; }
      if (!multiplo) { while (itens.length) removerPorId(itens[0].id); }
      else if (itens.length >= max) { if (!mensagens.some(function (m) { return m.indexOf("Limite") === 0; })) mensagens.push(`Limite de ${max} imagens atingido.`); return; }
      const item = { id: sequencia++, arquivo: arquivo, url: URL.createObjectURL(arquivo), nome: arquivo.name };
      item.elemento = criarTile(item);
      grade.insertBefore(item.elemento, botaoAdicionar);
      itens.push(item);
    });
    erro.textContent = mensagens.join(" ");
    atualizarEstado();
    avisar();
  }

  entrada.addEventListener("change", function () { adicionar(entrada.files); entrada.value = ""; });
  ["dragenter", "dragover"].forEach(function (nome) {
    raiz.addEventListener(nome, function (e) { e.preventDefault(); raiz.classList.add("gi-arrastando"); });
  });
  ["dragleave", "drop"].forEach(function (nome) {
    raiz.addEventListener(nome, function (e) { e.preventDefault(); raiz.classList.remove("gi-arrastando"); });
  });
  raiz.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files) adicionar(e.dataTransfer.files); });

  atualizarEstado();
  return {
    itens: function () { return itens.slice(); },
    arquivos: function () { return itens.map(function (i) { return i.arquivo; }); },
    quantidade: function () { return itens.length; },
    limpar: function () { while (itens.length) removerPorId(itens[0].id); },
    urlDoPrimeiro: function () { return itens.length ? itens[0].url : ""; },
  };
}

/* ---------------------------------------------------------------------- */
/* 5. Avaliações — nenhum dado fictício é gerado aqui                     */
/* ---------------------------------------------------------------------- */

/** Aceita variações de nomes de campo do backend e devolve um formato único. */
function normalizarAvaliacao(bruto) {
  const b = bruto || {};
  return {
    id: b.id,
    nota: Number(b.nota !== undefined ? b.nota : b.estrelas) || 0,
    comentario: String(b.comentario || b.texto || b.depoimento || "").trim(),
    autor: String(b.cliente_nome || b.autor || b.nome || "Cliente").trim(),
    data: b.criada_em || b.data || b.created_at || "",
    servico: String(b.servico_nome || b.servico || "").trim(),
    imagens: Array.isArray(b.imagens) ? b.imagens : (Array.isArray(b.fotos) ? b.fotos : []),
    previa: Boolean(b.previa),
  };
}

function calcularResumoAvaliacoes(lista) {
  const total = lista.length;
  const distribuicao = [0, 0, 0, 0, 0, 0];
  let soma = 0;
  lista.forEach(function (a) { const n = Math.max(1, Math.min(5, Math.round(a.nota))); distribuicao[n]++; soma += a.nota; });
  return { total: total, media: total ? soma / total : 0, distribuicao: distribuicao };
}

function htmlAvaliacaoCard(avaliacao) {
  const a = normalizarAvaliacao(avaliacao);
  const data = a.data && !isNaN(new Date(a.data)) ? new Date(a.data).toLocaleDateString("pt-BR") : "";
  const fotos = a.imagens.length
    ? `<div class="avaliacao-fotos">${a.imagens.map(function (src) { return `<a href="${escaparHtml(src)}" target="_blank" rel="noopener"><img src="${escaparHtml(src)}" alt="Foto enviada pelo cliente" loading="lazy"></a>`; }).join("")}</div>` : "";
  return `<article class="avaliacao-item${a.previa ? " previa" : ""}">
    <header>
      <span class="avatar avaliacao-avatar">${escaparHtml(a.autor.split(" ").map(function (p) { return p[0]; }).join("").slice(0, 2).toUpperCase() || "C")}</span>
      <div class="avaliacao-autor-info">
        <strong>${escaparHtml(a.autor)}</strong>
        <span><span class="icone">verified</span> Serviço concluído${a.servico ? " · " + escaparHtml(a.servico) : ""}${data ? " · " + data : ""}</span>
      </div>
      ${htmlEstrelas(a.nota)}
    </header>
    ${a.comentario ? `<p class="avaliacao-texto">${escaparHtml(a.comentario)}</p>` : ""}
    ${fotos}
  </article>`;
}

/** Resumo (média + barras por nota) seguido da lista. `lista` já normalizada ou bruta. */
function htmlBlocoAvaliacoes(listaBruta) {
  const lista = (listaBruta || []).map(normalizarAvaliacao);
  if (!lista.length) {
    return `<div class="estado-vazio estado-vazio-compacto"><span class="icone">reviews</span>
      <p><strong>Ainda sem avaliações.</strong><br>Somente clientes que contrataram e concluíram um serviço podem avaliar.</p></div>`;
  }
  const r = calcularResumoAvaliacoes(lista);
  const barras = [5, 4, 3, 2, 1].map(function (n) {
    const pct = r.total ? Math.round((r.distribuicao[n] / r.total) * 100) : 0;
    return `<div class="nota-barra"><span>${n}</span><span class="nota-barra-trilho"><span style="width:${pct}%"></span></span><span class="nota-barra-qtd">${r.distribuicao[n]}</span></div>`;
  }).join("");
  return `<div class="avaliacoes-resumo">
      <div class="avaliacoes-media"><strong>${formatarNota(r.media)}</strong>${htmlEstrelas(r.media, "estrelas-grandes")}<span>${r.total} ${r.total === 1 ? "avaliação" : "avaliações"}</span></div>
      <div class="avaliacoes-barras">${barras}</div>
    </div>
    <div class="avaliacoes-lista">${lista.map(htmlAvaliacaoCard).join("")}</div>`;
}

/* ---------------------------------------------------------------------- */
/* 6. Status das solicitações — única fonte de verdade                    */
/* Valores reais usados pelo backend: Pendente, Aceita, Recusada,         */
/* Concluída, Cancelada (ver PATCH /solicitacoes/:id/status).             */
/* ---------------------------------------------------------------------- */

const STATUS_SOLICITACAO = {
  pendente:  { chave: "pendente",  rotulo: "Pendente",  plural: "Pendentes",  icone: "hourglass_top", valorApi: "Pendente" },
  aceita:    { chave: "aceita",    rotulo: "Aceita",    plural: "Aceitas",    icone: "thumb_up",      valorApi: "Aceita" },
  recusada:  { chave: "recusada",  rotulo: "Recusada",  plural: "Recusadas",  icone: "block",         valorApi: "Recusada" },
  concluida: { chave: "concluida", rotulo: "Concluída", plural: "Concluídas", icone: "task_alt",      valorApi: "Concluída" },
  cancelada: { chave: "cancelada", rotulo: "Cancelada", plural: "Canceladas", icone: "cancel",        valorApi: "Cancelada" },
};

function infoStatusSolicitacao(status) {
  return STATUS_SOLICITACAO[normalizarTexto(status)] ||
    { chave: "desconhecido", rotulo: String(status || "Sem status"), plural: "Outras", icone: "help", valorApi: status };
}

function htmlStatusSolicitacao(status) {
  const info = infoStatusSolicitacao(status);
  return `<span class="status-pill s-${info.chave}"><span class="icone">${info.icone}</span>${escaparHtml(info.rotulo)}</span>`;
}

/** Aceita ISO, "dd/mm/aaaa" ou texto; devolve data legível ou o próprio texto. */
function formatarDataSolicitacao(valor) {
  if (!valor) return "";
  const texto = String(valor);
  if (/^\d{2}\/\d{2}\/\d{4}/.test(texto)) return texto.slice(0, 10);
  const d = new Date(texto);
  return isNaN(d) ? texto : d.toLocaleDateString("pt-BR");
}

/* ---------------------------------------------------------------------- */
/* 7. Feedback: diálogo, toast, estados, botão em carregamento            */
/* ---------------------------------------------------------------------- */

/** Diálogo de confirmação. Resolve true/false. Usa <dialog>, com fallback para confirm(). */
function confirmarAcao(opcoes) {
  const o = Object.assign({ titulo: "Confirmar ação", mensagem: "", confirmar: "Confirmar", cancelar: "Voltar", perigo: false }, opcoes || {});
  return new Promise(function (resolver) {
    const teste = document.createElement("dialog");
    if (typeof teste.showModal !== "function") { resolver(window.confirm(o.mensagem || o.titulo)); return; }
    const dialogo = document.createElement("dialog");
    dialogo.className = "dialogo";
    dialogo.innerHTML = `<form method="dialog">
      <h2>${escaparHtml(o.titulo)}</h2>
      ${o.mensagem ? `<p>${escaparHtml(o.mensagem)}</p>` : ""}
      <div class="dialogo-acoes">
        <button type="submit" value="cancelar" class="btn btn-secundario">${escaparHtml(o.cancelar)}</button>
        <button type="submit" value="ok" class="btn ${o.perigo ? "btn-perigo" : "btn-primario"}">${escaparHtml(o.confirmar)}</button>
      </div></form>`;
    dialogo.addEventListener("close", function () { resolver(dialogo.returnValue === "ok"); dialogo.remove(); });
    document.body.appendChild(dialogo);
    dialogo.showModal();
  });
}

function mostrarToast(texto, tipo) {
  let area = document.getElementById("areaToasts");
  if (!area) {
    area = document.createElement("div");
    area.id = "areaToasts";
    area.className = "area-toasts";
    area.setAttribute("aria-live", "polite");
    document.body.appendChild(area);
  }
  const t = document.createElement("div");
  t.className = "toast " + (tipo || "sucesso");
  t.innerHTML = `<span class="icone">${tipo === "erro" ? "error" : tipo === "info" ? "info" : "check_circle"}</span><span>${escaparHtml(texto)}</span>`;
  area.appendChild(t);
  setTimeout(function () { t.classList.add("saindo"); setTimeout(function () { t.remove(); }, 250); }, 4200);
}

/** Estado de erro com botão "Tentar novamente" (data-tentar-novamente). */
function htmlEstadoErro(texto, comTentarNovamente) {
  return `<div class="estado-vazio estado-erro" role="alert"><span class="icone">cloud_off</span><p>${escaparHtml(texto)}</p>${comTentarNovamente ? '<button type="button" class="btn btn-secundario" data-tentar-novamente><span class="icone">refresh</span>Tentar novamente</button>' : ""}</div>`;
}

/** Linhas "esqueleto" enquanto uma lista carrega. */
function htmlSkeletonLinhas(qtd, altura) {
  return Array.from({ length: qtd || 3 }).map(function () {
    return `<div class="skeleton skeleton-linha" style="min-height:${altura || 96}px" aria-hidden="true"></div>`;
  }).join("");
}

/** Liga/desliga o estado "carregando" de um botão (evita duplo clique). */
function definirCarregando(botao, carregando, textoCarregando) {
  if (!botao) return;
  if (carregando) {
    botao.dataset.textoOriginal = botao.innerHTML;
    botao.disabled = true;
    botao.setAttribute("aria-busy", "true");
    botao.innerHTML = `<span class="spinner-btn" aria-hidden="true"></span>${escaparHtml(textoCarregando || "Aguarde...")}`;
  } else {
    if (botao.dataset.textoOriginal !== undefined) botao.innerHTML = botao.dataset.textoOriginal;
    botao.disabled = false;
    botao.removeAttribute("aria-busy");
  }
}

/** Máscara de celular brasileiro "(85) 91234-5678" (apenas exibição; use só dígitos ao enviar). */
function aplicarMascaraTelefone(input) {
  if (!input) return;
  input.addEventListener("input", function () {
    const d = input.value.replace(/\D/g, "").slice(0, 11);
    let r = d;
    if (d.length > 6) r = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
    else if (d.length > 2) r = `(${d.slice(0, 2)}) ${d.slice(2)}`;
    else if (d.length) r = `(${d}`;
    input.value = r;
  });
}
