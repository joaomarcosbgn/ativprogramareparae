// ==========================================================================
// PERFIL.JS — REPARAÊ
// Perfil público do profissional (visão do cliente) e edição do perfil.
// Depende de: config.js, utilitarios.js, dados.js, ui.js, app.js.
//
// Endpoints JÁ existentes e mantidos: GET /profissionais/:id,
// GET /profissionais/:id/servicos, GET/PUT /me/profissional.
// Foto de perfil e portfólio: somente pré-visualização local (sem upload).
// ==========================================================================

/* ---------------------------------------------------------------------- */
/* Perfil público                                                         */
/* ---------------------------------------------------------------------- */

async function configurarPerfilProfissionalPublico() {
  const layout = document.getElementById("perfilLayout");
  const estado = document.getElementById("perfilEstado");
  if (!layout || !estado) return;

  function falhar(texto, comRetentativa) {
    layout.hidden = true;
    estado.hidden = false;
    estado.innerHTML = htmlEstadoErro(texto, comRetentativa);
    const b = estado.querySelector("[data-tentar-novamente]");
    if (b) b.addEventListener("click", function () { location.reload(); });
  }

  const id = Number(new URLSearchParams(location.search).get("id"));
  if (!Number.isInteger(id) || id <= 0) { falhar("Profissional não encontrado.", false); return; }

  layout.hidden = true;
  estado.hidden = false;
  estado.innerHTML = htmlSkeletonLinhas(2, 180);

  let p;
  try {
    const resposta = await fetch(`${API_BASE_URL}/profissionais/${id}`);
    if (!resposta.ok) throw new Error(resposta.status === 404 ? "Profissional não encontrado." : "Falha ao consultar o profissional.");
    p = await resposta.json();
  } catch (erro) {
    falhar(erro.message === "Profissional não encontrado." ? erro.message : "Não foi possível carregar o profissional. Verifique sua conexão.", erro.message !== "Profissional não encontrado.");
    return;
  }
  estado.hidden = true;
  layout.hidden = false;
  document.title = `${p.nome} — Reparaê`;

  const visual = visualCategoria(p.especialidade);
  const capa = document.getElementById("perfilCapa");
  if (visual.id) capa.dataset.categoria = visual.id;
  document.getElementById("perfilIconeCapa").textContent = visual.icone;

  const avatar = document.getElementById("perfilAvatar");
  if (p.foto) { avatar.classList.add("com-foto"); avatar.style.backgroundImage = `url('${encodeURI(String(p.foto)).replace(/'/g, "%27")}')`; avatar.textContent = ""; }
  else avatar.textContent = iniciaisDoNome(p.nome);

  document.getElementById("perfilNome").textContent = p.nome;
  document.getElementById("perfilServico").innerHTML = `<span class="icone">${visual.icone}</span><span>${escaparHtml(p.especialidade || "Profissional")}</span>`;
  const regiao = String(p.regiao || "").trim();
  document.getElementById("perfilRegiaoTopo").textContent = regiao || "Região não informada";
  document.getElementById("perfilStats").textContent = regiao || "Não informada";
  document.getElementById("perfilExperiencia").textContent = String(p.experiencia || "").trim() || "Não informada";

  const disp = document.getElementById("perfilDisponibilidade");
  disp.className = "selo-disp " + (p.disponivel ? "sim" : "nao");
  disp.innerHTML = `<span class="icone">${p.disponivel ? "check_circle" : "do_not_disturb_on"}</span>${p.disponivel ? "Disponível" : "Indisponível"}`;

  /* Sobre mim: descrição + biografia (sem duplicar o texto quando forem iguais) */
  const descricao = String(p.descricao || "").trim();
  const biografia = String(p.biografia || "").trim();
  document.getElementById("perfilDescricao").textContent = descricao;
  document.getElementById("perfilDescricao").hidden = !descricao || descricao === biografia;
  document.getElementById("perfilBiografia").textContent = biografia;
  document.getElementById("perfilBiografia").hidden = !biografia;
  document.getElementById("perfilSobreVazio").hidden = Boolean(descricao || biografia);

  /* Serviços oferecidos (GET /profissionais/:id/servicos — endpoint existente) */
  const listaServicos = document.getElementById("listaServicosPerfil");
  listaServicos.innerHTML = htmlSkeletonLinhas(1, 56);
  chamarApi(`/profissionais/${id}/servicos`).then(function (r) {
    if (!r.ok || !Array.isArray(r.dados)) { listaServicos.innerHTML = '<p class="texto-ajuda">Não foi possível carregar os serviços.</p>'; return; }
    listaServicos.innerHTML = r.dados.length ? r.dados.map(function (s) {
      const v = visualCategoria(s.nome);
      return `<li class="servico-perfil"${v.id ? ` data-categoria="${v.id}"` : ""}><span class="icone">${v.icone}</span><span class="servico-perfil-nome">${escaparHtml(s.nome)}</span>${s.preco !== undefined && s.preco !== null ? `<strong>${formatarMoeda(s.preco)}</strong>` : ""}</li>`;
    }).join("") : '<li class="texto-ajuda">Este profissional ainda não cadastrou serviços.</li>';
  });

  /* Portfólio: usa p.portfolio / p.fotos (lista de URLs) se o backend enviar */
  const fotos = Array.isArray(p.portfolio) ? p.portfolio : (Array.isArray(p.fotos) ? p.fotos : []);
  document.getElementById("portfolioGrade").innerHTML = fotos.length
    ? fotos.map(function (src) { return `<a class="portfolio-foto" href="${escaparHtml(src)}" target="_blank" rel="noopener"><img src="${escaparHtml(src)}" alt="Trabalho realizado por ${escaparHtml(p.nome)}" loading="lazy"></a>`; }).join("")
    : htmlEstadoVazio("photo_library", "Este profissional ainda não adicionou fotos de trabalhos.");

  /* Avaliações — nunca fictícias. Fonte: p.avaliacoes, API (se ligada) ou prévia explícita. */
  await renderizarAvaliacoesDoPerfil(p, id);

  /* Solicitar serviço (lógica original preservada) */
  const solicitar = document.getElementById("botaoSolicitarPerfil");
  solicitar.disabled = !p.disponivel;
  solicitar.title = p.disponivel ? "Solicitar serviço" : "Profissional indisponível";
  document.getElementById("perfilDicaSolicitar").textContent = p.disponivel ? "Escolha o serviço e envie o pedido. Sem compromisso até o profissional aceitar." : "Este profissional não está recebendo pedidos no momento.";
  solicitar.addEventListener("click", async function () {
    if (solicitar.disabled) return;
    try { await escolherServicoSolicitacao(p.id, solicitar); }
    catch (erro) { mostrarToast(erro.message, "erro"); }
  });
}

async function renderizarAvaliacoesDoPerfil(p, id) {
  const alvo = document.getElementById("gradeAvaliacoesPerfil");
  const resumoTopo = document.getElementById("perfilAvaliacao");
  const faixa = document.getElementById("faixaPrevia");
  let lista = null;

  if (Array.isArray(p.avaliacoes)) lista = p.avaliacoes;
  else if (REPARAE_RECURSOS.avaliacoes) {
    const r = await chamarApi(`/profissionais/${id}/avaliacoes`);
    if (r.ok && Array.isArray(r.dados)) lista = r.dados;
  }

  if (!lista && new URLSearchParams(location.search).get("previa") === "avaliacoes") {
    await new Promise(function (ok) { const s = document.createElement("script"); s.src = "scripts/mocks.js"; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
    if (typeof AVALIACOES_PREVIA_LAYOUT !== "undefined") {
      lista = AVALIACOES_PREVIA_LAYOUT;
      faixa.hidden = false;
      faixa.innerHTML = '<span class="icone">science</span><p><strong>Prévia de layout.</strong> Os comentários abaixo são exemplos fictícios para validar o visual. Não são avaliações reais.</p>';
    }
  }

  const normalizadas = (lista || []).map(normalizarAvaliacao);
  const resumo = calcularResumoAvaliacoes(normalizadas);
  const media = normalizadas.length ? resumo.media : Number(p.nota_media) || 0;
  const total = normalizadas.length ? resumo.total : Number(p.total_avaliacoes) || 0;
  resumoTopo.innerHTML = htmlResumoAvaliacao(media, total);
  alvo.innerHTML = htmlBlocoAvaliacoes(normalizadas);
}

/* ---------------------------------------------------------------------- */
/* Edição do perfil (profissional logado)                                 */
/* ---------------------------------------------------------------------- */

async function configurarPerfilProfissionalEditar() {
  const formulario = document.getElementById("formPerfilProfissionalEditar");
  if (!formulario) return;
  const mensagem = document.getElementById("mensagemPerfilProfissionalEditar");
  configurarContadorCaracteres("editarBiografia", "contadorEditarBiografia");
  const campos = { nome: "editarNome", descricao: "editarDescricao", biografia: "editarBiografia", experiencia: "editarExperiencia", regiao: "editarRegiao" };

  let usuario = null;
  try { usuario = JSON.parse(sessionStorage.getItem("usuario") || "null"); } catch (_) {}
  const link = document.getElementById("linkPerfilPublico");
  if (link && usuario && usuario.id) link.href = `perfil-profissional.html?id=${encodeURIComponent(usuario.id)}`;

  const previewAvatar = document.getElementById("editarAvatarPreview");
  const aviso = document.getElementById("avisoFotosLocais");
  if (aviso) aviso.hidden = REPARAE_RECURSOS.fotos;

  /* Completude do perfil (cálculo 100% local) */
  function atualizarCompletude() {
    const valor = function (k) { return document.getElementById(campos[k]).value.trim(); };
    const itens = [
      ["Nome", Boolean(valor("nome"))],
      ["Descrição curta", valor("descricao").length >= 20],
      ["Sobre mim (biografia)", valor("biografia").length >= 50],
      ["Experiência", Boolean(valor("experiencia"))],
      ["Área de atendimento", Boolean(valor("regiao"))],
      ["Foto de perfil", fotoPerfil.quantidade() > 0],
      ["Fotos no portfólio", portfolio.quantidade() > 0],
    ];
    const feitos = itens.filter(function (i) { return i[1]; }).length;
    const pct = Math.round((feitos / itens.length) * 100);
    document.getElementById("completudePct").textContent = pct + "%";
    document.getElementById("completudeBarra").style.width = pct + "%";
    document.getElementById("completudeLista").innerHTML = itens.map(function (i) {
      return `<li class="${i[1] ? "ok" : ""}"><span class="icone">${i[1] ? "check_circle" : "radio_button_unchecked"}</span>${escaparHtml(i[0])}</li>`;
    }).join("");
  }

  const fotoPerfil = criarGerenciadorImagens({
    raiz: document.getElementById("gerenciadorFotoPerfil"), multiplo: false, formato: "redondo", tamanhoMaxMB: 5,
    rotuloAdicionar: "Enviar foto", textoVazio: "Use uma foto nítida, de frente e com boa luz.",
    onChange: function () {
      const url = fotoPerfil.urlDoPrimeiro();
      previewAvatar.style.backgroundImage = url ? `url('${url}')` : "";
      previewAvatar.classList.toggle("com-foto", Boolean(url));
      if (usuario) previewAvatar.textContent = url ? "" : iniciaisDoNome(document.getElementById("editarNome").value || usuario.nome);
      atualizarCompletude();
    },
  });
  const portfolio = criarGerenciadorImagens({
    raiz: document.getElementById("gerenciadorPortfolio"), max: 12, tamanhoMaxMB: 5,
    rotuloAdicionar: "Adicionar fotos", textoVazio: "Nenhuma foto no portfólio ainda. Mostre até 12 trabalhos que você já fez.",
    onChange: atualizarCompletude,
  });

  Object.keys(campos).forEach(function (k) { document.getElementById(campos[k]).addEventListener("input", atualizarCompletude); });

  /* Carregamento do perfil (GET /me/profissional) */
  const botaoSalvar = document.getElementById("botaoSalvarPerfil");
  formulario.classList.add("carregando");
  botaoSalvar.disabled = true;
  try {
    const perfil = await requisicaoAutenticada("/me/profissional");
    Object.keys(campos).forEach(function (k) { document.getElementById(campos[k]).value = perfil[k] || ""; });
    document.getElementById("editarBiografia").dispatchEvent(new Event("input"));
    previewAvatar.textContent = iniciaisDoNome(perfil.nome);
  } catch (e) { mostrarMensagem(mensagem, e.message, "erro"); }
  formulario.classList.remove("carregando");
  botaoSalvar.disabled = false;
  atualizarCompletude();

  formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();
    const dados = Object.fromEntries(Object.entries(campos).map(function (par) { return [par[0], document.getElementById(par[1]).value.trim()]; }));
    definirCarregando(botaoSalvar, true, "Salvando...");
    try {
      await requisicaoAutenticada("/me/profissional", { method: "PUT", body: JSON.stringify(dados) });
      const u = JSON.parse(sessionStorage.getItem("usuario") || "null");
      if (u) { u.nome = dados.nome; sessionStorage.setItem("usuario", JSON.stringify(u)); }
      mostrarMensagem(mensagem, "Perfil salvo no banco de dados!", "sucesso");
      mostrarToast("Perfil salvo.", "sucesso");
    } catch (e) { mostrarMensagem(mensagem, e.message, "erro"); }
    definirCarregando(botaoSalvar, false);
  });
}
