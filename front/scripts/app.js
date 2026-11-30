// ==========================================================================
// APP.JS — REPARAÊ
// Comportamento das páginas internas logadas. Cada função só executa se
// os elementos da respectiva página existirem no HTML atual — por isso um
// único arquivo pode ser incluído em todas as páginas internas sem
// conflito. Depende de: config.js, utilitarios.js, dados.js, navegacao.js.
// ==========================================================================

document.addEventListener("DOMContentLoaded", function () {
    const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.replace("login.html");
    return;
  }
  let usuarioSessao = null;
  try { usuarioSessao = JSON.parse(sessionStorage.getItem("usuario") || "null"); } catch (_) {}
  const tipoDeclarado = document.body.dataset.tipoUsuario;
  // "auto" = página compartilhada por cliente e profissional (detalhe da solicitação,
  // perfil público, suporte): vale o tipo da sessão. Administradores seguem em admin.html.
  const tipoUsuario = tipoDeclarado === "auto"
    ? (usuarioSessao && ["cliente", "profissional"].includes(usuarioSessao.tipo) ? usuarioSessao.tipo : null)
    : tipoDeclarado;
  if (!usuarioSessao || (tipoDeclarado === "auto" && !tipoUsuario) || (tipoUsuario && usuarioSessao.tipo !== tipoUsuario)) {
    window.location.replace("login.html");
    return;
  }
  const paginaAtiva = document.body.dataset.pagina;
  if (tipoUsuario && paginaAtiva && typeof renderizarNavegacao === "function") {
    renderizarNavegacao(tipoUsuario, paginaAtiva);
  }

  configurarHomeCliente();
  configurarBusca();
  configurarContaCliente();
  configurarDashboardProfissional();
  configurarServicosProfissional();
  // Módulos por página (carregados só onde existem): perfil.js e solicitacoes.js
  ["configurarPerfilProfissionalPublico", "configurarPerfilProfissionalEditar",
   "configurarSolicitacoesCliente", "configurarSolicitacoesProfissional", "configurarSolicitacaoDetalhe"
  ].forEach(function (nome) { if (typeof window[nome] === "function") window[nome](); });

  // Identifica o usuário logado no widget do Chatbase (ver utilitarios.js
  // para a explicação completa e o que falta no backend).
  identificarUsuarioNoChatbase();
});

/* ---------------------------------------------------------------------- */
/* Helpers de renderização reaproveitados entre páginas                   */
/* ---------------------------------------------------------------------- */

function iniciaisDoNome(nome) {
  return String(nome || "").trim().split(/\s+/).map(function (p) { return p[0]; }).join("").slice(0, 2).toUpperCase() || "?";
}

function renderizarEstrelas(nota) {
  return htmlEstrelas(nota); // ui.js — estrelas cheias, meia estrela e vazias
}

/** Aceita o id do catálogo ("casa") OU o nome/especialidade vindo da API ("Casa e manutenção"). */
function iconeDaCategoria(categoriaOuNome) {
  return visualCategoria(categoriaOuNome).icone;
}

/**
 * Card de profissional no formato REAL da API (id, nome, especialidade, regiao, ...).
 * Campos opcionais (foto, descricao, nota_media, total_avaliacoes, disponivel) são
 * exibidos quando o backend passar a enviá-los; sem eles, o card mostra estados honestos.
 */
function htmlCardProfissionalApi(p) {
  const visual = visualCategoria(p.especialidade);
  const regiao = String(p.regiao || "").trim();
  const total = Number(p.total_avaliacoes !== undefined ? p.total_avaliacoes : p.numAvaliacoes) || 0;
  const media = Number(p.nota_media !== undefined ? p.nota_media : p.nota) || 0;
  const descricao = String(p.descricao || "").trim();
  const foto = p.foto ? ` style="background-image:url('${escaparHtml(encodeURI(String(p.foto)).replace(/'/g, "%27"))}')"` : "";
  return `
    <article class="cartao card-prof"${visual.id ? ` data-categoria="${visual.id}"` : ""}>
      <div class="card-prof-topo">
        <span class="avatar avatar-prof${p.foto ? " com-foto" : ""}"${foto}>${p.foto ? "" : escaparHtml(iniciaisDoNome(p.nome))}</span>
        <div class="card-prof-id">
          <strong>${escaparHtml(p.nome)}</strong>
          <span class="tag-categoria"><span class="icone">${visual.icone}</span><span>${escaparHtml(p.especialidade || "Profissional")}</span></span>
        </div>
      </div>
      <p class="card-prof-regiao"><span class="icone">location_on</span><span>${escaparHtml(regiao || "Região não informada")}</span></p>
      <div class="card-prof-nota">${htmlResumoAvaliacao(media, total)}</div>
      ${descricao ? `<p class="card-prof-descricao">${escaparHtml(descricao.length > 110 ? descricao.slice(0, 110) + "…" : descricao)}</p>` : ""}
      <div class="card-prof-acoes">
        <a class="btn btn-primario btn-pequeno" href="perfil-profissional.html?id=${encodeURIComponent(p.id)}">Ver perfil</a>
        ${p.disponivel === false ? '<span class="selo-indisponivel">Indisponível</span>' : ""}
      </div>
    </article>`;
}

/** Ordenação estável e "humana" (sem diferenciar maiúsculas/acentos) de uma página de resultados. */
const COLETOR_PT_BR = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
function ordenarItensBusca(itens, criterio) {
  const partes = String(criterio || "nome_asc").split("_");
  const chave = partes[0] === "especialidade" ? "especialidade" : "nome";
  const fator = partes[1] === "desc" ? -1 : 1;
  return itens.map(function (item, i) { return { item: item, i: i }; }).sort(function (a, b) {
    return fator * COLETOR_PT_BR.compare(String(a.item[chave] || ""), String(b.item[chave] || ""))
      || COLETOR_PT_BR.compare(String(a.item.nome || ""), String(b.item.nome || ""))
      || a.i - b.i;
  }).map(function (x) { return x.item; });
}

function htmlCardProfissional(p) {
  return `
    <article class="cartao-midia card-profissional" data-categoria="${p.categoria}">
      <div class="midia-banner${p.foto ? " com-foto" : ""}"${p.foto ? ` style="background-image:url('${p.foto}')"` : ""}>
        <span class="selo">${p.servico}</span>
        <button type="button" class="favorito" aria-label="Favoritar ${p.nome}"><span class="icone">favorite</span></button>
        <span class="icone">${iconeDaCategoria(p.categoria)}</span>
      </div>
      <div class="midia-corpo">
        <div class="card-profissional-topo">
          <span class="avatar">${iniciaisDoNome(p.nome)}</span>
          <div class="card-profissional-nome">
            <strong>${p.nome}</strong>
            <span><span class="icone" style="font-size:14px;vertical-align:-2px;">location_on</span> ${p.regiao}</span>
          </div>
        </div>
        <div class="badge-avaliacao">${renderizarEstrelas(p.nota)} ${p.nota.toFixed(1)} <span class="contagem">(${p.numAvaliacoes})</span></div>
        <p class="descricao">${p.descricaoCurta}</p>
        <div class="card-profissional-acoes">
          <a class="btn btn-secundario" href="perfil-profissional.html?id=${p.id}">Ver perfil</a>
          <button type="button" class="btn btn-primario" data-solicitar="${p.id}">Solicitar</button>
        </div>
      </div>
    </article>
  `;
}

function configurarBotoesSolicitar(container) {
  container.querySelectorAll("[data-solicitar]").forEach(function (botao) {
    botao.addEventListener("click", function () {
      window.location.href = `perfil-profissional.html?id=${encodeURIComponent(botao.dataset.solicitar)}`;
    });
  });
  container.querySelectorAll(".favorito").forEach(function (botao) {
    botao.addEventListener("click", function () { botao.classList.toggle("ativo"); });
  });
}

async function requisicaoAutenticada(caminho, opcoes = {}) {
  const token = sessionStorage.getItem("token");
  if (!token) throw new Error("Sua sessão expirou. Faça login novamente.");
  const resposta = await fetch(`${API_BASE_URL}${caminho}`, {
    ...opcoes,
    headers: { "Authorization": `Bearer ${token}`, ...(opcoes.body ? { "Content-Type": "application/json" } : {}), ...opcoes.headers }
  });
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const detalhe = dados?.detail;
    throw new Error(typeof detalhe === "string" ? detalhe : `Falha na operação (${resposta.status}).`);
  }
  return dados;
}

function escaparSolicitacao(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

async function escolherServicoSolicitacao(profissionalId, botao) {
  let usuario = null;
  try { usuario = JSON.parse(sessionStorage.getItem("usuario") || "null"); } catch (_) {}
  if (usuario?.tipo !== "cliente") { mostrarToast("Entre com uma conta de cliente para solicitar serviços.", "info"); return; }
  const servicos = await fetch(`${API_BASE_URL}/profissionais/${encodeURIComponent(profissionalId)}/servicos`).then(async r => {
    if (!r.ok) throw new Error("Não foi possível carregar os serviços disponíveis.");
    return r.json();
  });
  if (!servicos.length) throw new Error("Este profissional ainda não oferece serviços.");
  const painel = document.createElement("div");
  painel.className = "painel-solicitar";
  painel.innerHTML = `<label for="servicoSolicitacao" class="rotulo-campo">Escolha o serviço desejado</label><div class="campo"><span class="icone">handyman</span><select id="servicoSolicitacao"><option value="">Selecione...</option>${servicos.map(s => `<option value="${s.id}">${escaparSolicitacao(s.nome)} — R$ ${Number(s.preco).toFixed(2)}</option>`).join("")}</select></div><button type="button" class="btn btn-primario btn-bloco" id="confirmarSolicitacao">Confirmar solicitação</button><p id="erroSolicitacao" role="alert" class="erro-campo"></p>`;
  botao.insertAdjacentElement("afterend", painel);
  botao.disabled = true;
  painel.querySelector("#confirmarSolicitacao").addEventListener("click", async () => {
    const servico_id = Number(painel.querySelector("#servicoSolicitacao").value);
    if (!servico_id) { painel.querySelector("#erroSolicitacao").textContent = "Escolha um serviço."; return; }
    const confirmar = painel.querySelector("#confirmarSolicitacao");
    definirCarregando(confirmar, true, "Enviando...");
    try {
      const item = await requisicaoAutenticada("/solicitacoes", { method: "POST", body: JSON.stringify({ profissional_id: profissionalId, servico_id }) });
      window.location.href = `solicitacao-detalhe.html?id=${item.id}`;
    } catch (erro) { painel.querySelector("#erroSolicitacao").textContent = erro.message; definirCarregando(confirmar, false); }
  });
}

function htmlEstadoVazio(icone, texto) {
  return `<div class="estado-vazio"><span class="icone">${icone}</span><p>${texto}</p></div>`;
}

/**
 * "Avaliações recentes" da home. Ainda não existe endpoint de avaliações, e este
 * frontend NÃO exibe depoimentos fictícios como se fossem reais: mostra o estado vazio.
 * Quando houver API, passe a lista em `avaliacoes` (formato em INTEGRACAO-BACKEND.md).
 */
function renderizarAvaliacoesEm(idContainer, avaliacoes) {
  const container = document.getElementById(idContainer);
  if (!container) return;
  if (!avaliacoes || !avaliacoes.length) {
    container.innerHTML = htmlEstadoVazio("reviews", "As avaliações de clientes aparecerão aqui depois dos primeiros serviços concluídos.");
    return;
  }
  container.innerHTML = avaliacoes.map(htmlAvaliacaoCard).map(function (cartao) { return `<div class="cartao">${cartao}</div>`; }).join("");
}

/* ---------------------------------------------------------------------- */
/* HOME DO CLIENTE                                                        */
/* ---------------------------------------------------------------------- */

function configurarHomeCliente() {
  const saudacao = document.getElementById("saudacaoNome");
  if (!saudacao) return;

  
const usuarioSalvo = sessionStorage.getItem("usuario");
let usuarioLogado = null;

try {
  usuarioLogado = usuarioSalvo ? JSON.parse(usuarioSalvo) : null;
} catch (erro) {
  console.error("Erro ao ler os dados do usuário:", erro);
}

saudacao.textContent = usuarioLogado?.nome || "Cliente";


  const formBusca = document.getElementById("formBuscaApp");
  if (formBusca) {
    formBusca.addEventListener("submit", function (evento) {
      evento.preventDefault();
      const termo = document.getElementById("campoBuscaApp").value.trim();
      window.location.href = "busca.html" + (termo ? `?q=${encodeURIComponent(termo)}` : "");
    });
  }

  const gradeCategorias = document.getElementById("gradeCategoriasApp");
  if (gradeCategorias) {
    gradeCategorias.innerHTML = Array.from({ length: 6 }).map(function () { return '<div class="skeleton" style="min-height:104px" aria-hidden="true"></div>'; }).join("");
    fetch(`${API_BASE_URL}/profissionais?limit=100`)
      .then(r => { if (!r.ok) throw new Error("Falha ao consultar especialidades"); return r.json(); })
      .then(lista => {
        const nomes = [...new Set(lista.map(p => String(p.especialidade || "").trim()).filter(Boolean))].sort();
        // Cada categoria resolve o PRÓPRIO ícone e gradiente (antes todas usavam "handyman").
        gradeCategorias.innerHTML = nomes.length ? nomes.map(nome => {
          const visual = visualCategoria(nome);
          return `<a class="categoria-card"${visual.id ? ` data-categoria="${visual.id}"` : ""} href="busca.html?categoria=${encodeURIComponent(nome)}"><span class="categoria-icone icone">${visual.icone}</span><span class="nome">${escaparHtml(nome)}</span></a>`;
        }).join("") : htmlEstadoVazio("category", "Ainda não há especialidades cadastradas.");
      }).catch(() => { gradeCategorias.innerHTML = htmlEstadoErro("Não foi possível carregar as especialidades."); });
  }

  const gradeRecomendados = document.getElementById("gradeProfissionaisRecomendados");
  if (gradeRecomendados) {
    gradeRecomendados.innerHTML = htmlSkeletonLinhas(3, 220);
    fetch(`${API_BASE_URL}/profissionais?limit=3`)
      .then(resposta => { if (!resposta.ok) throw new Error("Falha na consulta"); return resposta.json(); })
      .then(profissionais => {
        gradeRecomendados.innerHTML = profissionais.length
          ? profissionais.map(htmlCardProfissionalApi).join("")
          : htmlEstadoVazio("search_off", "Ainda não há profissionais cadastrados.");
      })
      .catch(() => { gradeRecomendados.innerHTML = htmlEstadoErro("Não foi possível carregar os profissionais."); });
  }

  const listaHome = document.getElementById("listaSolicitacoesHome");
  if (listaHome) requisicaoAutenticada("/solicitacoes").then(itens => {
    listaHome.innerHTML = itens.length ? itens.slice(0, 3).map(i => cartaoSolicitacao(i, { perfil: "cliente", compacto: true })).join("") : htmlEstadoVazio("inbox", "Você ainda não fez nenhuma solicitação. Busque um profissional para começar.");
    if (typeof enriquecerNomes === "function") enriquecerNomes(listaHome);
  }).catch(e => { listaHome.innerHTML = htmlEstadoErro(e.message); });

  renderizarAvaliacoesEm("gradeAvaliacoesApp");
}

/* ---------------------------------------------------------------------- */
/* BUSCA E RESULTADOS                                                     */
/* ---------------------------------------------------------------------- */

function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function configurarBusca() {
  const formulario = document.getElementById("formBuscaResultados");
  if (!formulario) return;
  const campo = document.getElementById("campoBuscaResultados");
  const filtro = document.getElementById("filtroCategoria");
  const regiao = document.getElementById("filtroRegiao");
  const ordenar = document.getElementById("ordenarProfissionais");
  const limpar = document.getElementById("limparFiltros");
  const resultados = document.getElementById("resultadosBusca");
  const resumo = document.getElementById("resumoBusca");
  const chips = document.getElementById("chipsCategorias");
  const paginacao = document.getElementById("paginacaoBusca");
  const porPagina = 6;
  const parametros = new URLSearchParams(location.search);
  campo.value = parametros.get("q") || "";
  regiao.value = parametros.get("regiao") || "";
  const ordensValidas = [...ordenar.options].map(o => o.value);
  ordenar.value = ordensValidas.includes(parametros.get("ordenar")) ? parametros.get("ordenar") : "nome_asc";
  const categoriaURL = parametros.get("categoria") || "";
  let especialidades = [];
  let requisicao = 0;
  const paginaURL = Number(parametros.get("pagina"));
  let paginaAtual = Number.isSafeInteger(paginaURL) && paginaURL > 0 ? paginaURL : 1;

  function renderizarChips() {
    if (!chips) return;
    chips.replaceChildren();
    for (const nome of ["", ...especialidades]) {
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "chip" + (filtro.value === nome ? " ativo" : "");
      botao.dataset.cat = nome;
      botao.setAttribute("aria-pressed", String(filtro.value === nome));
      const icone = document.createElement("span");
      icone.className = "icone";
      icone.textContent = nome ? visualCategoria(nome).icone : "apps";
      const rotulo = document.createElement("span");
      rotulo.textContent = nome || "Todos";
      botao.append(icone, rotulo);
      chips.append(botao);
    }
  }
  function atualizarURL() {
    const url = new URL(location.href);
    for (const [chave, valor] of Object.entries({q: campo.value.trim(), categoria: filtro.value, regiao: regiao.value.trim(), ordenar: ordenar.value})) {
      if (valor && !(chave === "ordenar" && valor === "nome_asc")) url.searchParams.set(chave, valor);
      else url.searchParams.delete(chave);
    }
    if (paginaAtual > 1) url.searchParams.set("pagina", String(paginaAtual));
    else url.searchParams.delete("pagina");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
  function renderizarPaginacao(totalPaginas) {
    if (!paginacao) return;
    paginacao.replaceChildren();
    paginacao.hidden = totalPaginas <= 1;
    if (totalPaginas <= 1) return;

    function botao(rotulo, pagina, desabilitado = false, atual = false) {
      const elemento = document.createElement("button");
      elemento.type = "button";
      elemento.className = "btn btn-secundario" + (atual ? " pagina-ativa" : "");
      elemento.textContent = rotulo;
      elemento.disabled = desabilitado;
      if (atual) elemento.setAttribute("aria-current", "page");
      elemento.addEventListener("click", () => {
        paginaAtual = pagina;
        executarBusca();
      });
      paginacao.append(elemento);
    }
    botao("Anterior", paginaAtual - 1, paginaAtual <= 1);
    const inicio = Math.max(1, Math.min(paginaAtual - 2, totalPaginas - 4));
    const fim = Math.min(totalPaginas, inicio + 4);
    for (let numero = inicio; numero <= fim; numero++) {
      botao(String(numero), numero, numero === paginaAtual, numero === paginaAtual);
    }
    botao("Próxima", paginaAtual + 1, paginaAtual >= totalPaginas);
  }

  async function executarBusca() {
    const atual = ++requisicao;
    atualizarURL();
    const params = new URLSearchParams({
      q: campo.value.trim(), categoria: filtro.value, regiao: regiao.value.trim(),
      ordenar: ordenar.value, pagina: String(paginaAtual), por_pagina: String(porPagina)
    });
    resultados.innerHTML = htmlSkeletonLinhas(3, 220);
    resumo.textContent = "Consultando profissionais...";
    if (paginacao) paginacao.hidden = true;
    try {
      const resposta = await fetch(`${API_BASE_URL}/profissionais/paginados?${params}`);
      if (!resposta.ok) throw new Error("Falha ao consultar profissionais.");
      const dados = await resposta.json();
      if (!dados || !Array.isArray(dados.itens) || !Number.isInteger(dados.total) || !Number.isInteger(dados.total_paginas)) {
        throw new Error("Resposta inesperada da API.");
      }
      if (atual !== requisicao) return;
      // Uma URL antiga pode apontar para uma página que deixou de existir.
      if (dados.total_paginas > 0 && paginaAtual > dados.total_paginas) {
        paginaAtual = dados.total_paginas;
        return executarBusca();
      }
      if (dados.total_paginas === 0 && paginaAtual !== 1) {
        paginaAtual = 1;
        atualizarURL();
      }
      // Ordenação visual estável por página (ignora acentos/maiúsculas). A ordem ENTRE páginas é do backend.
      const profissionais = ordenarItensBusca(dados.itens, ordenar.value);
      resumo.textContent = dados.total === 0 ? "0 profissionais encontrados" :
        `${dados.total} ${dados.total === 1 ? "profissional encontrado" : "profissionais encontrados"} — Página ${paginaAtual} de ${dados.total_paginas}`;
      resultados.innerHTML = profissionais.length
        ? profissionais.map(htmlCardProfissionalApi).join("")
        : htmlEstadoVazio("search_off", "Nenhum profissional encontrado para os filtros escolhidos. Tente remover algum filtro.");
      renderizarPaginacao(dados.total_paginas);
    } catch (_) {
      if (atual === requisicao) {
        resumo.textContent = "Não foi possível consultar os profissionais.";
        resultados.innerHTML = htmlEstadoErro("Verifique sua conexão e se a API está funcionando.", true);
        if (paginacao) paginacao.hidden = true;
      }
    }
  }
  async function carregarEspecialidades() {
    try {
      const resposta = await fetch(`${API_BASE_URL}/profissionais?limit=100`);
      if (!resposta.ok) throw new Error("Falha ao carregar especialidades");
      const profissionais = await resposta.json();
      especialidades = [...new Set(profissionais.map(p => String(p.especialidade || "").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
      filtro.replaceChildren();
      const todos = document.createElement("option"); todos.value = ""; todos.textContent = "Todas as especialidades"; filtro.append(todos);
      especialidades.forEach(nome => {const option = document.createElement("option"); option.value = nome; option.textContent = nome; filtro.append(option);});
      const antiga = typeof CATEGORIAS !== "undefined" ? CATEGORIAS.find(c => String(c.id) === categoriaURL) : null;
      const selecionada = antiga?.nome || categoriaURL;
      if (especialidades.includes(selecionada)) filtro.value = selecionada;
    } catch (_) {
      filtro.innerHTML = '<option value="">Todas as especialidades</option>';
    }
    renderizarChips();
    executarBusca();
  }
  function reiniciarBusca() { paginaAtual = 1; executarBusca(); }
  chips?.addEventListener("click", e => {
    const botao = e.target.closest("[data-cat]");
    if (!botao) return;
    filtro.value = botao.dataset.cat;
    renderizarChips();
    reiniciarBusca();
  });
  resultados.addEventListener("click", e => { if (e.target.closest("[data-tentar-novamente]")) executarBusca(); });
  formulario.addEventListener("submit", e => { e.preventDefault(); reiniciarBusca(); });
  filtro.addEventListener("change", () => {renderizarChips(); reiniciarBusca();});
  ordenar.addEventListener("change", reiniciarBusca);
  regiao.addEventListener("change", reiniciarBusca);
  limpar.addEventListener("click", () => {
    campo.value = ""; filtro.value = ""; regiao.value = ""; ordenar.value = "nome_asc";
    renderizarChips(); reiniciarBusca();
  });
  carregarEspecialidades();
}

/* ---------------------------------------------------------------------- */
/* PERFIL PÚBLICO, PERFIL EDITÁVEL e SOLICITAÇÕES                         */
/* Movidos para scripts/perfil.js e scripts/solicitacoes.js.              */
/* ---------------------------------------------------------------------- */

/* ---------------------------------------------------------------------- */
/* CONTA DO CLIENTE                                                       */
/* ---------------------------------------------------------------------- */

async function configurarContaCliente() {
  const formulario = document.getElementById("formContaCliente");
  if (!formulario) return;
  const mensagem = document.getElementById("mensagemContaCliente");
  const token = sessionStorage.getItem("token");
  let usuario;
  try { usuario = JSON.parse(sessionStorage.getItem("usuario") || "null"); } catch (_) {}
  if (!token || !usuario?.id) {
    mostrarMensagem(mensagem, "Faça login para acessar sua conta.", "erro");
    formulario.querySelector('button[type="submit"]').disabled = true;
    return;
  }

  const avatar = document.getElementById("contaAvatar");
  const fotoInput = document.getElementById("contaFotoArquivo");
  const mensagemFoto = document.getElementById("mensagemFotoConta");
  function aplicarFoto(url) {
    avatar.style.backgroundImage = url ? `url("${String(url).replace(/["\\]/g, "")}")` : "";
    avatar.classList.toggle("com-foto", Boolean(url));
    avatar.textContent = url ? "" : iniciaisDoNome(usuario.nome);
  }
  function preencher(dados) {
    document.getElementById("contaClienteNome").value = dados.nome || "";
    document.getElementById("contaClienteEmail").value = dados.email || "";
    document.getElementById("contaNomeExibido").textContent = dados.nome || "";
    aplicarFoto(dados.foto || dados.foto_perfil || null);
  }

  try {
    const r = await fetch(`${API_BASE_URL}/usuarios/${usuario.id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error("Não foi possível consultar sua conta.");
    usuario = await r.json();
    sessionStorage.setItem("usuario", JSON.stringify(usuario));
    preencher(usuario);
  } catch (erro) {
    mostrarMensagem(mensagem, "Erro ao carregar a conta. Verifique o login e a API.", "erro");
    return;
  }

  const sairConta = document.getElementById("botaoSairConta");
  if (sairConta) sairConta.addEventListener("click", function () { sessionStorage.removeItem("token"); sessionStorage.removeItem("usuario"); });

  if (fotoInput) fotoInput.addEventListener("change", async function () {
    const arquivo = fotoInput.files && fotoInput.files[0];
    if (!arquivo) return;
    if (!/^image\/(jpeg|png|webp)$/.test(arquivo.type) || arquivo.size > 5 * 1024 * 1024) {
      mostrarMensagem(mensagemFoto, "Escolha uma imagem JPG, PNG ou WebP de até 5 MB.", "erro");
      fotoInput.value = "";
      return;
    }
    const label = document.querySelector('label[for="contaFotoArquivo"]');
    if (label) label.textContent = "Enviando...";
    try {
      const formData = new FormData();
      formData.append("foto", arquivo);
      const resposta = await fetch(`${API_BASE_URL}/usuarios/${usuario.id}/foto`, {
        method: "POST", headers: { Authorization: `Bearer ${token}` }, body: formData
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(typeof dados.detail === "string" ? dados.detail : "Não foi possível enviar a foto.");
      const foto = dados.foto || dados.foto_perfil || dados.url;
      if (!foto) throw new Error("O servidor não retornou a URL da foto enviada.");
      usuario.foto = foto;
      sessionStorage.setItem("usuario", JSON.stringify(usuario));
      aplicarFoto(foto);
      mostrarMensagem(mensagemFoto, "Foto de perfil atualizada!", "sucesso");
    } catch (erro) { mostrarMensagem(mensagemFoto, erro.message, "erro"); }
    finally { if (label) label.textContent = "Alterar foto"; fotoInput.value = ""; }
  });

  const modal = document.getElementById("modalExcluirConta");
  const abrirExclusao = document.getElementById("botaoExcluirConta");
  const cancelarExclusao = document.getElementById("cancelarExcluirConta");
  const confirmarExclusao = document.getElementById("confirmarExcluirConta");
  const erroExclusao = document.getElementById("erroExcluirConta");
  function fecharModal() { if (modal) { modal.hidden = true; modal.style.display = "none"; } }
  if (abrirExclusao && modal) abrirExclusao.addEventListener("click", function () {
    erroExclusao.textContent = ""; modal.hidden = false; modal.style.display = "flex"; cancelarExclusao.focus();
  });
  if (cancelarExclusao) cancelarExclusao.addEventListener("click", fecharModal);
  if (modal) modal.addEventListener("click", function (e) { if (e.target === modal) fecharModal(); });
  if (confirmarExclusao) confirmarExclusao.addEventListener("click", async function () {
    confirmarExclusao.disabled = true;
    try {
      const r = await fetch(`${API_BASE_URL}/usuarios/${usuario.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) {
        const dados = await r.json().catch(() => ({}));
        throw new Error(typeof dados.detail === "string" ? dados.detail : "Não foi possível excluir a conta.");
      }
      sessionStorage.removeItem("usuario"); sessionStorage.removeItem("token");
      location.href = "index.html";
    } catch (erro) { erroExclusao.textContent = erro.message; }
    finally { confirmarExclusao.disabled = false; }
  });

  const telefone = document.getElementById("contaClienteTelefone");
  if (telefone) { telefone.disabled = true; telefone.placeholder = "Telefone ainda não disponível no cadastro de clientes"; }
  formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();
    const dados = { nome: document.getElementById("contaClienteNome").value.trim(), email: document.getElementById("contaClienteEmail").value.trim() };
    const senha = document.getElementById("contaClienteNovaSenha").value;
    if (senha) dados.senha = senha;
    try {
      const r = await fetch(`${API_BASE_URL}/usuarios/${usuario.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(dados)
      });
      const resultado = await r.json();
      if (!r.ok) throw new Error(typeof resultado.detail === "string" ? resultado.detail : "Dados inválidos.");
      usuario = { ...usuario, ...resultado };
      sessionStorage.setItem("usuario", JSON.stringify(usuario));
      preencher(usuario);
      document.getElementById("contaClienteNovaSenha").value = "";
      mostrarMensagem(mensagem, "Alterações salvas no banco de dados!", "sucesso");
    } catch (erro) { mostrarMensagem(mensagem, erro.message, "erro"); }
  });
}

/* ---------------------------------------------------------------------- */
/* DASHBOARD DO PROFISSIONAL                                              */
/* ---------------------------------------------------------------------- */

async function configurarDashboardProfissional() {
  const saudacao = document.getElementById("saudacaoProfissional");
  if (!saudacao) return;
  const usuario = JSON.parse(sessionStorage.getItem("usuario") || "null");
  saudacao.textContent = usuario?.nome?.split(" ")[0] || "Profissional";
  const linkPerfil = document.getElementById("linkMeuPerfilPublico");
  if (linkPerfil && usuario?.id) linkPerfil.href = `perfil-profissional.html?id=${encodeURIComponent(usuario.id)}`;
  const recentes = document.getElementById("listaSolicitacoesRecentes");
  const servicos = document.getElementById("listaMeusServicosResumo");
  try {
    const [solicitacoes, meusServicos] = await Promise.all([
      requisicaoAutenticada("/solicitacoes"), requisicaoAutenticada("/me/servicos")
    ]);
    const contagens = {
      resumoNovas: s => s.status === "Pendente",
      resumoAceitas: s => ["Aceita", "Concluída"].includes(s.status),
      resumoAndamento: s => s.status === "Aceita",
      resumoConcluidas: s => s.status === "Concluída"
    };
    Object.entries(contagens).forEach(([id, criterio]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = solicitacoes.filter(criterio).length;
    });
    if (recentes) recentes.innerHTML = solicitacoes.length
      ? solicitacoes.slice(0, 3).map(s => cartaoSolicitacao(s, { perfil: "profissional", compacto: true })).join("")
      : htmlEstadoVazio("inbox", "Nenhuma solicitação recebida ainda.");
    if (recentes && typeof enriquecerNomes === "function") enriquecerNomes(recentes);
    if (servicos) servicos.innerHTML = meusServicos.length
      ? meusServicos.map(s => { const v = visualCategoria(s.nome); return `<span class="tag-categoria"${v.id ? ` data-categoria="${v.id}"` : ""}><span class="icone">${v.icone}</span><span>${escaparHtml(s.nome)}</span></span>`; }).join("")
      : htmlEstadoVazio("handyman", "Nenhum serviço cadastrado. Adicione os serviços que você oferece.");
    document.querySelectorAll(".aviso-mock").forEach(el => el.remove());
  } catch (erro) {
    if (recentes) recentes.innerHTML = htmlEstadoErro(`Não foi possível carregar o painel: ${erro.message}`);
    if (servicos) servicos.innerHTML = htmlEstadoErro("Não foi possível carregar os serviços.");
  }
}

/* ---------------------------------------------------------------------- */
/* GERENCIAMENTO DE SERVIÇOS DO PROFISSIONAL                              */
/* ---------------------------------------------------------------------- */

async function configurarServicosProfissional() {
  const listaAtuais = document.getElementById("listaServicosAtuais");
  if (!listaAtuais) return;
  const seletor = document.getElementById("seletorCategoriaServico");
  const disponiveis = document.getElementById("listaServicosDisponiveis");
  let atuais = [], catalogo = [];
  async function carregar() {
    [atuais, catalogo] = await Promise.all([
      requisicaoAutenticada("/me/servicos"), fetch(`${API_BASE_URL}/servicos`).then(r => { if (!r.ok) throw Error("Falha ao carregar serviços"); return r.json(); })
    ]);
    const categorias = await fetch(`${API_BASE_URL}/categorias`).then(r => { if (!r.ok) throw Error("Falha ao carregar categorias"); return r.json(); });
    const categoriaAnterior = seletor.value;
    seletor.innerHTML = '<option value="">Escolha uma categoria...</option>' + categorias.map(c => `<option value="${c.id}">${escaparSolicitacao(c.nome)}</option>`).join("");
    seletor.value = categoriaAnterior;
    if (seletor.selectedIndex < 0) seletor.selectedIndex = 0;
    renderizar();
  }
  function renderizar() {
    listaAtuais.innerHTML = atuais.length ? atuais.map(s => `<span class="chip-removivel">${escaparSolicitacao(s.nome)} <button type="button" data-remover="${s.id}" aria-label="Remover ${escaparSolicitacao(s.nome)}">✕</button></span>`).join("") : htmlEstadoVazio("handyman", "Você ainda não adicionou nenhum serviço.");
    listaAtuais.querySelectorAll("[data-remover]").forEach(b => b.addEventListener("click", async () => {
      try { await requisicaoAutenticada(`/me/servicos/${b.dataset.remover}`, {method:"DELETE"}); await carregar(); mostrarToast("Serviço removido.", "info"); }
      catch(e) { mostrarToast(e.message, "erro"); }
    }));
    const disponiveisCategoria = catalogo.filter(s => String(s.categoria_id) === seletor.value && !atuais.some(a => a.id === s.id));
    disponiveis.innerHTML = !seletor.value ? '<p class="texto-ajuda">Escolha uma categoria para ver os serviços disponíveis.</p>' : !disponiveisCategoria.length ? '<p class="texto-ajuda">Você já adicionou todos os serviços desta categoria.</p>' : "";
    disponiveis.innerHTML += disponiveisCategoria.map(s => `<button type="button" class="servico-checkbox" data-adicionar="${s.id}">${escaparSolicitacao(s.nome)}</button>`).join("");
    disponiveis.querySelectorAll("[data-adicionar]").forEach(b => b.addEventListener("click", async () => {
      try { await requisicaoAutenticada(`/me/servicos/${b.dataset.adicionar}`, {method:"POST"}); await carregar(); mostrarToast("Serviço adicionado.", "sucesso"); }
      catch(e) { mostrarToast(e.message, "erro"); }
    }));
  }
  seletor.addEventListener("change", renderizar);
  listaAtuais.innerHTML = htmlSkeletonLinhas(1, 56);
  try { await carregar(); } catch(e) { listaAtuais.innerHTML = htmlEstadoErro(`Erro ao carregar serviços: ${e.message}`); }
}
