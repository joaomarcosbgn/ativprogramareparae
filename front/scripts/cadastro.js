// ==========================================================================
// CADASTRO.JS — REPARAÊ
// Depende de config.js, utilitarios.js e dados.js (devem ser carregados antes).
// ==========================================================================

const estadoProfissional = {
  nome: "", telefone: "", email: "", senha: "",
  categoriaId: null,        // categoria PRINCIPAL (a 1ª escolhida): é a única enviada ao backend ("especialidade")
  categoriasIds: [],        // todas as categorias do catálogo escolhidas, na ordem de seleção
  categoriasOutras: [],     // áreas digitadas pelo usuário em "Outra área"
  servicos: [],             // [{ grupo: "casa" | "outra:Nome", nome, personalizado }]
  regiao: "",
  biografia: "",
  midias: [], // { id, arquivo, url, tipo: "imagem" | "video", nome }
};

document.addEventListener("DOMContentLoaded", function () {
  configurarEscolhaDeTipo();
  configurarVisibilidadeSenhaGenerica();
  configurarFormularioCliente();
  configurarFormularioAdministrador();
  configurarEtapaProfissional1();
  configurarEtapaProfissional2();
  configurarEtapaProfissional3();
  configurarEtapaProfissional4();
  configurarEtapaProfissionalMidia();
  configurarContadorCaracteres("profBiografia", "contadorBiografia");
  configurarEtapaProfissional5();
});

/* ---------------------------------------------------------------------- */
/* Escolha do tipo de conta                                               */
/* ---------------------------------------------------------------------- */

function mostrarTela(idTela) {
  ["telaEscolha", "telaCliente", "telaProfissional", "telaAdministrador"].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.hidden = id !== idTela;
  });
}

function configurarEscolhaDeTipo() {
  const btnCliente = document.getElementById("escolherCliente");
  const btnProfissional = document.getElementById("escolherProfissional");
  const linkAdministrador = document.getElementById("escolherAdministrador");

  if (btnCliente) btnCliente.addEventListener("click", function () { mostrarTela("telaCliente"); });
  if (btnProfissional) btnProfissional.addEventListener("click", function () {
    mostrarTela("telaProfissional");
    irParaEtapa(1);
  });
  if (linkAdministrador) linkAdministrador.addEventListener("click", function (evento) {
    evento.preventDefault();
    mostrarTela("telaAdministrador");
  });

  document.querySelectorAll("[data-voltar-escolha]").forEach(function (botao) {
    botao.addEventListener("click", function () { mostrarTela("telaEscolha"); });
  });
}

function configurarVisibilidadeSenhaGenerica() {
  document.querySelectorAll("[data-alternar-senha]").forEach(function (botao) {
    botao.addEventListener("click", function () {
      const campo = document.getElementById(botao.dataset.alternarSenha);
      const visivel = campo.type === "text";
      campo.type = visivel ? "password" : "text";
      botao.textContent = visivel ? "visibility" : "visibility_off";
    });
  });
}

/* ---------------------------------------------------------------------- */
/* Cadastro de cliente                                                    */
/* ---------------------------------------------------------------------- */

function configurarFormularioCliente() {
  const formulario = document.getElementById("formCadastroCliente");
  if (!formulario) return;

  formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();
    document.querySelectorAll("#telaCliente .erro-campo").forEach(function (el) { el.textContent = ""; });

    const nome = document.getElementById("clienteNome").value.trim();
    const email = document.getElementById("clienteEmail").value.trim();
    const telefone = document.getElementById("clienteTelefone").value.trim();
    const senha = document.getElementById("clienteSenha").value;
    const confirmarSenha = document.getElementById("clienteConfirmarSenha").value;
    const termos = document.getElementById("clienteTermos").checked;

    let valido = true;
    if (nome.length < 2) { definirErro("clienteNome", "Informe seu nome."); valido = false; }
    if (!validarEmail(email)) { definirErro("clienteEmail", "Informe um e-mail válido."); valido = false; }
    
    const telefoneNumeros = telefone.replace(/\D/g, "");

    if (!/^[1-9]{2}9\d{8}$/.test(telefoneNumeros)) {
  definirErro(
    "clienteTelefone",
    "Informe um celular válido com DDD e 11 números."
  );
  valido = false;

}

    if (senha.length < 8) { definirErro("clienteSenha", "A senha deve ter pelo menos 8 caracteres."); valido = false; }
    if (senha !== confirmarSenha) { definirErro("clienteConfirmarSenha", "As senhas não coincidem."); valido = false; }
    if (!termos) { definirErro("clienteTermos", "É preciso aceitar os termos para continuar."); valido = false; }
    if (!valido) return;

    const mensagem = document.getElementById("mensagemCadastroCliente");
    const botao = document.getElementById("botaoCriarContaCliente");
    botao.disabled = true;
    mostrarMensagem(mensagem, "Criando conta...", "sucesso");

    try {
      const resposta = await fetch(`${API_BASE_URL}/usuarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: nome, email: email, telefone: telefone, senha: senha, tipo: "cliente" }),
      });
      const dados = await resposta.json().catch(function () { return {}; });

      if (resposta.ok) {
        mostrarMensagem(mensagem, "Conta criada com sucesso! Redirecionando para o login...", "sucesso");
        formulario.reset();
        setTimeout(function () { window.location.href = "login.html"; }, 900);
      } else {
        mostrarMensagem(mensagem, dados.detail || "Não foi possível criar a conta.", "erro");
      }
    } catch (erro) {
      mostrarMensagem(mensagem, "Não foi possível conectar com o servidor.", "erro");
      console.error(erro);
    } finally {
      botao.disabled = false;
    }
  });
}

/* ---------------------------------------------------------------------- */
/* Cadastro de administrador                                              */
/* ---------------------------------------------------------------------- */
/*
 * IMPORTANTE SOBRE SEGURANÇA: o campo "código de acesso" aqui só evita
 * cliques por acaso — ele é validado apenas no navegador. A validação
 * que realmente importa (o código é válido? a conta pode mesmo virar
 * administrador?) TEM que acontecer no backend, ao processar
 * tipo: "administrador" no POST /usuarios. Sem isso no servidor,
 * qualquer pessoa que leia o código-fonte pode criar um admin.
 */
function configurarFormularioAdministrador() {
  const formulario = document.getElementById("formCadastroAdministrador");
  if (!formulario) return;

  formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();
    document.querySelectorAll("#telaAdministrador .erro-campo").forEach(function (el) { el.textContent = ""; });

    const nome = document.getElementById("adminNome").value.trim();
    const email = document.getElementById("adminEmail").value.trim();
    const senha = document.getElementById("adminSenha").value;
    const confirmarSenha = document.getElementById("adminConfirmarSenha").value;
    const codigoAcesso = document.getElementById("adminCodigoAcesso").value.trim();

    let valido = true;
    if (nome.length < 2) { definirErro("adminNome", "Informe seu nome."); valido = false; }
    if (!validarEmail(email)) { definirErro("adminEmail", "Informe um e-mail válido."); valido = false; }
    if (senha.length < 8) { definirErro("adminSenha", "A senha deve ter pelo menos 8 caracteres."); valido = false; }
    if (senha !== confirmarSenha) { definirErro("adminConfirmarSenha", "As senhas não coincidem."); valido = false; }
    if (codigoAcesso.length < 6) { definirErro("adminCodigoAcesso", "Informe o código de acesso administrativo."); valido = false; }
    if (!valido) return;

    const mensagem = document.getElementById("mensagemCadastroAdministrador");
    const botao = document.getElementById("botaoCriarContaAdministrador");
    botao.disabled = true;
    mostrarMensagem(mensagem, "Criando conta...", "sucesso");

    try {
      // O backend precisa validar "codigoAcesso" antes de aceitar
      // tipo: "administrador" — ver nota de segurança acima.
      const resposta = await fetch(`${API_BASE_URL}/usuarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: nome, email: email, senha: senha, tipo: "administrador", codigoAcesso: codigoAcesso }),
      });
      const dados = await resposta.json().catch(function () { return {}; });

      if (resposta.ok) {
        mostrarMensagem(mensagem, "Conta criada com sucesso! Redirecionando para o login...", "sucesso");
        formulario.reset();
        setTimeout(function () { window.location.href = "login.html"; }, 900);
      } else {
        mostrarMensagem(mensagem, dados.detail || "Não foi possível criar a conta. Verifique o código de acesso.", "erro");
      }
    } catch (erro) {
      mostrarMensagem(mensagem, "Não foi possível conectar com o servidor.", "erro");
      console.error(erro);
    } finally {
      botao.disabled = false;
    }
  });
}

function definirErro(idCampo, texto) {
  const el = document.querySelector(`[data-erro-de="${idCampo}"]`);
  if (el) el.textContent = texto;
}

/* ---------------------------------------------------------------------- */
/* Fluxo em etapas do profissional                                        */
/* ---------------------------------------------------------------------- */

const TOTAL_ETAPAS_CADASTRO = 6;

function irParaEtapa(numero) {
  document.querySelectorAll("[data-etapa-conteudo]").forEach(function (secao) {
    secao.hidden = Number(secao.dataset.etapaConteudo) !== numero;
  });
  const cartao = document.getElementById("telaProfissional");
  if (cartao) cartao.classList.toggle("concluido", numero > TOTAL_ETAPAS_CADASTRO);
  const barra = document.getElementById("barraProgressoPreenchida");
  if (barra) barra.style.width = Math.min(100, (numero / TOTAL_ETAPAS_CADASTRO) * 100) + "%";
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelectorAll(".stepper-item").forEach(function (item) {
    const etapaItem = Number(item.dataset.etapa);
    item.classList.toggle("ativa", etapaItem === numero);
    item.classList.toggle("concluida", etapaItem < numero);
  });

  document.querySelectorAll("[data-voltar-etapa]").forEach(function (botao) {
    botao.onclick = function () { irParaEtapa(Number(botao.dataset.voltarEtapa)); };
  });
}


function configurarEtapaProfissional1() {
  const formulario = document.getElementById("formEtapa1");
  if (!formulario) return;
  aplicarMascaraTelefone(document.getElementById("profTelefone"));

  formulario.addEventListener("submit", function (evento) {
    evento.preventDefault();

    document.querySelectorAll(
      "#telaProfissional [data-etapa-conteudo='1'] .erro-campo"
    ).forEach(function (el) {
      el.textContent = "";
    });

    const nome = document.getElementById("profNome").value.trim();
    const telefone = document.getElementById("profTelefone").value.trim();
    const email = document.getElementById("profEmail").value.trim();
    const senha = document.getElementById("profSenha").value;

    const telefoneNumeros = telefone.replace(/\D/g, "");
    let valido = true;

    if (nome.length < 2) {
      definirErro("profNome", "Informe seu nome.");
      valido = false;
    }

    if (!/^[1-9]{2}9\d{8}$/.test(telefoneNumeros) ||
        /[A-Za-zÀ-ÿ]/.test(telefone)) {
      definirErro(
        "profTelefone",
        "Informe um celular válido com DDD e 11 números."
      );
      valido = false;
    }

    if (!validarEmail(email)) {
      definirErro("profEmail", "Informe um e-mail válido.");
      valido = false;
    }

    if (senha.length < 8) {
      definirErro(
        "profSenha",
        "A senha deve ter pelo menos 8 caracteres."
      );
      valido = false;
    }

    // Impede o avanço quando algum campo está inválido.
    if (!valido) return;

    Object.assign(estadoProfissional, {
      nome: nome,
      telefone: telefoneNumeros,
      email: email,
      senha: senha
    });

    irParaEtapa(2);
  });
}


/* ---------------------------------------------------------------------- */
/* Etapa 2 — Categorias (seleção múltipla + "Outra área")                 */
/* ---------------------------------------------------------------------- */

const LIMITE_CATEGORIAS_OUTRAS = 5;
const LIMITE_SERVICOS_TOTAL = 40;
// Estado só de interface (qual campo "Outro" está aberto e o texto em edição)
const uiCadastro = { outraCategoriaAberta: false, outroServicoAberto: null, rascunhos: {} };

/** Chave de grupo: id do catálogo ("casa") ou "outra:<nome>" para categorias digitadas. */
function chaveCategoriaOutra(nome) { return "outra:" + nome; }
function grupoEhOutro(chave) { return chave.indexOf("outra:") === 0; }

function dadosDoGrupo(chave) {
  if (grupoEhOutro(chave)) {
    const nome = chave.slice(6);
    return { chave: chave, nome: nome, icone: visualCategoria(nome).icone, catalogo: [], catId: visualCategoria(nome).id, personalizada: true };
  }
  const cat = CATEGORIAS.find(function (c) { return c.id === chave; });
  return { chave: chave, nome: cat.nome, icone: cat.icone, catalogo: cat.servicos, catId: cat.id, personalizada: false };
}

/** Grupos escolhidos, na ordem em que o usuário os selecionou (catálogo primeiro, depois "outras"). */
function gruposSelecionados() {
  return estadoProfissional.categoriasIds.concat(estadoProfissional.categoriasOutras.map(chaveCategoriaOutra)).map(dadosDoGrupo);
}

/** Só a PRIMEIRA categoria é enviada ao backend (campo "especialidade" do POST /usuarios). */
function nomeCategoriaPrincipal() {
  const primeiro = gruposSelecionados()[0];
  return primeiro ? primeiro.nome : "";
}

function atualizarCategoriaPrincipal() {
  estadoProfissional.categoriaId = estadoProfissional.categoriasIds[0] || null;
}

function totalCategoriasEscolhidas() {
  return estadoProfissional.categoriasIds.length + estadoProfissional.categoriasOutras.length;
}

function servicosDoGrupo(chave) {
  return estadoProfissional.servicos.filter(function (s) { return s.grupo === chave; });
}

function configurarEtapaProfissional2() {
  const grade = document.getElementById("gradeCategorias");
  const botaoContinuar = document.getElementById("btnContinuarEtapa2");
  if (!grade) return;

  const bloco = document.getElementById("blocoCategoriaOutra");
  const campoOutra = document.getElementById("inputCategoriaOutra");

  grade.addEventListener("click", async function (evento) {
    const botao = evento.target.closest("button");
    if (!botao) return;

    if (botao.hasAttribute("data-outra")) {
      if (estadoProfissional.categoriasOutras.length === 0) uiCadastro.outraCategoriaAberta = !uiCadastro.outraCategoriaAberta;
      else uiCadastro.outraCategoriaAberta = true;
      renderizarEtapaCategorias();
      if (uiCadastro.outraCategoriaAberta) campoOutra.focus();
      return;
    }

    const id = botao.dataset.categoria;
    const indice = estadoProfissional.categoriasIds.indexOf(id);
    if (indice === -1) {
      estadoProfissional.categoriasIds.push(id);
    } else {
      const qtd = servicosDoGrupo(id).length;
      if (qtd > 0) {
        const confirmou = await confirmarAcao({
          titulo: "Remover categoria?",
          mensagem: `Os ${qtd} serviço${qtd > 1 ? "s" : ""} já selecionado${qtd > 1 ? "s" : ""} nessa categoria também serão removidos.`,
          confirmar: "Remover", perigo: true,
        });
        if (!confirmou) return;
      }
      removerGrupo(id);
    }
    atualizarCategoriaPrincipal();
    renderizarEtapaCategorias();
  });

  function adicionarCategoriaOutra() {
    const erro = document.getElementById("erroCategorias");
    const nome = campoOutra.value.trim().replace(/\s+/g, " ");
    erro.textContent = "";
    if (nome.length < 2) { erro.textContent = "Digite o nome da sua área (mínimo 2 letras)."; return; }
    if (estadoProfissional.categoriasOutras.length >= LIMITE_CATEGORIAS_OUTRAS) { erro.textContent = `Você pode adicionar até ${LIMITE_CATEGORIAS_OUTRAS} áreas personalizadas.`; return; }
    const normal = normalizarTexto(nome);
    if (CATEGORIAS.some(function (c) { return normalizarTexto(c.nome) === normal; })) { erro.textContent = "Essa categoria já existe na lista acima — basta selecioná-la."; return; }
    if (estadoProfissional.categoriasOutras.some(function (n) { return normalizarTexto(n) === normal; })) { erro.textContent = "Você já adicionou essa área."; return; }
    estadoProfissional.categoriasOutras.push(nome);
    campoOutra.value = "";
    renderizarEtapaCategorias();
    campoOutra.focus();
  }
  document.getElementById("btnAdicionarCategoriaOutra").addEventListener("click", adicionarCategoriaOutra);
  campoOutra.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); adicionarCategoriaOutra(); } });

  document.getElementById("listaCategoriasOutras").addEventListener("click", function (evento) {
    const botao = evento.target.closest("[data-remover-outra]");
    if (!botao) return;
    removerGrupo(chaveCategoriaOutra(botao.dataset.removerOutra));
    if (estadoProfissional.categoriasOutras.length === 0) uiCadastro.outraCategoriaAberta = false;
    renderizarEtapaCategorias();
  });

  botaoContinuar.addEventListener("click", function () {
    const erro = document.getElementById("erroCategorias");
    if (totalCategoriasEscolhidas() === 0) { erro.textContent = "Selecione pelo menos uma categoria."; return; }
    erro.textContent = "";
    atualizarCategoriaPrincipal();
    renderizarGruposServicos();
    irParaEtapa(3);
  });

  renderizarEtapaCategorias();
}

/** Remove a categoria (catálogo ou digitada) e todos os serviços dela. */
function removerGrupo(chave) {
  if (grupoEhOutro(chave)) {
    const nome = chave.slice(6);
    estadoProfissional.categoriasOutras = estadoProfissional.categoriasOutras.filter(function (n) { return n !== nome; });
  } else {
    estadoProfissional.categoriasIds = estadoProfissional.categoriasIds.filter(function (id) { return id !== chave; });
  }
  estadoProfissional.servicos = estadoProfissional.servicos.filter(function (s) { return s.grupo !== chave; });
  atualizarCategoriaPrincipal();
}

function renderizarEtapaCategorias() {
  const grade = document.getElementById("gradeCategorias");
  const temOutras = estadoProfissional.categoriasOutras.length > 0;
  const outraAtiva = uiCadastro.outraCategoriaAberta || temOutras;

  grade.innerHTML = CATEGORIAS.map(function (cat) {
    const ativa = estadoProfissional.categoriasIds.includes(cat.id);
    return `<button type="button" class="categoria-selecionavel${ativa ? " selecionada" : ""}" data-categoria="${cat.id}" aria-pressed="${ativa}">
      <span class="categoria-marca" aria-hidden="true">check</span>
      <span class="icone">${cat.icone}</span>
      <span>${escaparHtml(cat.nome)}</span>
    </button>`;
  }).join("") + `<button type="button" class="categoria-selecionavel categoria-outra${outraAtiva ? " selecionada" : ""}" data-outra aria-pressed="${outraAtiva}">
      <span class="categoria-marca" aria-hidden="true">check</span>
      <span class="icone">add_circle</span>
      <span>Outra área</span>
    </button>`;

  document.getElementById("blocoCategoriaOutra").hidden = !outraAtiva;
  document.getElementById("listaCategoriasOutras").innerHTML = estadoProfissional.categoriasOutras.map(function (nome) {
    return `<span class="chip-removivel">${escaparHtml(nome)} <button type="button" data-remover-outra="${escaparHtml(nome)}" aria-label="Remover ${escaparHtml(nome)}">✕</button></span>`;
  }).join("");

  const total = totalCategoriasEscolhidas();
  document.getElementById("contadorCategorias").textContent = total === 0
    ? "Nenhuma categoria selecionada."
    : `${total} categoria${total > 1 ? "s" : ""} selecionada${total > 1 ? "s" : ""}${total > 1 ? " · a primeira escolhida é a principal" : ""}.`;
  document.getElementById("btnContinuarEtapa2").disabled = total === 0;
  if (total > 0) document.getElementById("erroCategorias").textContent = "";
}

/* ---------------------------------------------------------------------- */
/* Etapa 3 — Serviços por categoria (+ "Outro serviço")                   */
/* ---------------------------------------------------------------------- */

function alternarServicoCatalogo(chave, nome) {
  const lista = estadoProfissional.servicos;
  const i = lista.findIndex(function (s) { return s.grupo === chave && s.nome === nome && !s.personalizado; });
  if (i === -1) {
    if (lista.length >= LIMITE_SERVICOS_TOTAL) { document.getElementById("erroServicos").textContent = `Limite de ${LIMITE_SERVICOS_TOTAL} serviços atingido.`; return; }
    lista.push({ grupo: chave, nome: nome, personalizado: false });
  } else {
    lista.splice(i, 1);
  }
  document.getElementById("erroServicos").textContent = "";
}

function adicionarServicoPersonalizado(chave, textoBruto) {
  const erro = document.getElementById("erroServicos");
  const nome = String(textoBruto || "").trim().replace(/\s+/g, " ");
  erro.textContent = "";
  if (nome.length < 2) { erro.textContent = "Digite o nome do serviço (mínimo 2 letras)."; return false; }
  if (nome.length > 60) { erro.textContent = "O nome do serviço pode ter no máximo 60 caracteres."; return false; }
  if (estadoProfissional.servicos.length >= LIMITE_SERVICOS_TOTAL) { erro.textContent = `Limite de ${LIMITE_SERVICOS_TOTAL} serviços atingido.`; return false; }
  const normal = normalizarTexto(nome);
  const grupo = dadosDoGrupo(chave);
  const doCatalogo = grupo.catalogo.find(function (s) { return normalizarTexto(s) === normal; });
  if (doCatalogo) {
    if (!servicosDoGrupo(chave).some(function (s) { return s.nome === doCatalogo; })) estadoProfissional.servicos.push({ grupo: chave, nome: doCatalogo, personalizado: false });
    erro.textContent = `"${doCatalogo}" já está na lista — marcamos para você.`;
    return true;
  }
  if (servicosDoGrupo(chave).some(function (s) { return normalizarTexto(s.nome) === normal; })) { erro.textContent = "Você já adicionou esse serviço."; return false; }
  estadoProfissional.servicos.push({ grupo: chave, nome: nome, personalizado: true });
  return true;
}

function renderizarGruposServicos() {
  const container = document.getElementById("listaServicos");
  if (!container) return;
  const grupos = gruposSelecionados();

  container.innerHTML = grupos.map(function (g) {
    const doGrupo = servicosDoGrupo(g.chave);
    const botoesCatalogo = g.catalogo.map(function (nome, i) {
      const marcado = doGrupo.some(function (s) { return !s.personalizado && s.nome === nome; });
      return `<button type="button" class="servico-checkbox${marcado ? " selecionado" : ""}" data-grupo="${escaparHtml(g.chave)}" data-idx="${i}" aria-pressed="${marcado}">${marcado ? '<span class="servico-marca" aria-hidden="true">check</span>' : ""}${escaparHtml(nome)}</button>`;
    }).join("");
    const personalizados = doGrupo.filter(function (s) { return s.personalizado; }).map(function (s) {
      return `<span class="chip-removivel chip-personalizado" title="Serviço personalizado">${escaparHtml(s.nome)} <button type="button" data-remover-personalizado="${escaparHtml(g.chave)}" data-nome="${escaparHtml(s.nome)}" aria-label="Remover ${escaparHtml(s.nome)}">✕</button></span>`;
    }).join("");
    const aberto = uiCadastro.outroServicoAberto === g.chave;
    return `<section class="grupo-servicos" ${g.catId ? `data-categoria="${g.catId}"` : ""}>
      <header class="grupo-servicos-topo">
        <span class="icone grupo-icone">${g.icone}</span>
        <h3>${escaparHtml(g.nome)}</h3>
        <span class="grupo-contagem${doGrupo.length ? "" : " vazio"}">${doGrupo.length ? doGrupo.length + " selecionado" + (doGrupo.length > 1 ? "s" : "") : "nenhum ainda"}</span>
        <button type="button" class="grupo-remover" data-remover-grupo="${escaparHtml(g.chave)}" aria-label="Remover categoria ${escaparHtml(g.nome)}" title="Remover categoria"><span class="icone">close</span></button>
      </header>
      <div class="lista-servicos-selecao">
        ${botoesCatalogo}${personalizados}
        <button type="button" class="servico-checkbox servico-outro${aberto ? " selecionado" : ""}" data-abrir-outro="${escaparHtml(g.chave)}" aria-expanded="${aberto}"><span class="icone">add</span>Outro serviço</button>
      </div>
      <div class="linha-adicionar linha-outro" ${aberto ? "" : "hidden"}>
        <div class="campo">
          <span class="icone">edit</span>
          <label class="rotulo-oculto" for="outroServico-${escaparHtml(g.chave)}">Nome do serviço em ${escaparHtml(g.nome)}</label>
          <input type="text" id="outroServico-${escaparHtml(g.chave)}" maxlength="60" placeholder="Digite o serviço e pressione Enter" autocomplete="off" data-input-outro="${escaparHtml(g.chave)}" value="${escaparHtml(uiCadastro.rascunhos[g.chave] || "")}">
        </div>
        <button type="button" class="btn btn-secundario" data-adicionar-outro="${escaparHtml(g.chave)}"><span class="icone">add</span>Adicionar</button>
      </div>
    </section>`;
  }).join("");

  const aberto = uiCadastro.outroServicoAberto;
  if (aberto) {
    const campo = container.querySelector(`[data-input-outro="${CSS.escape(aberto)}"]`);
    if (campo && uiCadastro.focarOutro) { campo.focus(); uiCadastro.focarOutro = false; }
  }
  atualizarResumoServicos();
}

function atualizarResumoServicos() {
  const resumo = document.getElementById("resumoServicos");
  const total = estadoProfissional.servicos.length;
  document.getElementById("contadorServicos").textContent = total;

  if (total === 0) {
    resumo.innerHTML = '<p class="resumo-vazio">Nenhum serviço selecionado ainda. Toque nos serviços acima para adicioná-los.</p>';
    return;
  }
  resumo.innerHTML = gruposSelecionados().map(function (g) {
    const itens = servicosDoGrupo(g.chave);
    if (!itens.length) return "";
    return `<div class="resumo-grupo">
      <strong><span class="icone">${g.icone}</span>${escaparHtml(g.nome)}</strong>
      <div class="servicos-selecionados-resumo">${itens.map(function (s) {
        return `<span class="chip-removivel${s.personalizado ? " chip-personalizado" : ""}">${escaparHtml(s.nome)} <button type="button" data-remover-resumo="${escaparHtml(g.chave)}" data-nome="${escaparHtml(s.nome)}" aria-label="Remover ${escaparHtml(s.nome)}">✕</button></span>`;
      }).join("")}</div>
    </div>`;
  }).join("");
}

function configurarEtapaProfissional3() {
  const botaoContinuar = document.getElementById("btnContinuarEtapa3");
  const container = document.getElementById("listaServicos");
  const resumo = document.getElementById("resumoServicos");
  if (!botaoContinuar || !container) return;

  container.addEventListener("click", async function (evento) {
    const alvo = evento.target.closest("button");
    if (!alvo) return;

    if (alvo.dataset.grupo !== undefined && alvo.dataset.idx !== undefined) {
      const grupo = dadosDoGrupo(alvo.dataset.grupo);
      alternarServicoCatalogo(grupo.chave, grupo.catalogo[Number(alvo.dataset.idx)]);
      renderizarGruposServicos();
    } else if (alvo.dataset.abrirOutro !== undefined) {
      uiCadastro.outroServicoAberto = uiCadastro.outroServicoAberto === alvo.dataset.abrirOutro ? null : alvo.dataset.abrirOutro;
      uiCadastro.focarOutro = true;
      renderizarGruposServicos();
    } else if (alvo.dataset.adicionarOutro !== undefined) {
      const chave = alvo.dataset.adicionarOutro;
      const campo = container.querySelector(`[data-input-outro="${CSS.escape(chave)}"]`);
      if (adicionarServicoPersonalizado(chave, campo.value)) uiCadastro.rascunhos[chave] = "";
      uiCadastro.focarOutro = true;
      renderizarGruposServicos();
    } else if (alvo.dataset.removerPersonalizado !== undefined) {
      removerServico(alvo.dataset.removerPersonalizado, alvo.dataset.nome);
    } else if (alvo.dataset.removerGrupo !== undefined) {
      const chave = alvo.dataset.removerGrupo;
      const qtd = servicosDoGrupo(chave).length;
      const nome = dadosDoGrupo(chave).nome;
      const ok = await confirmarAcao({
        titulo: `Remover "${nome}"?`,
        mensagem: qtd ? `Os ${qtd} serviço${qtd > 1 ? "s" : ""} dessa categoria também serão removidos.` : "A categoria será removida da sua lista.",
        confirmar: "Remover", perigo: true,
      });
      if (!ok) return;
      removerGrupo(chave);
      if (totalCategoriasEscolhidas() === 0) { renderizarEtapaCategorias(); irParaEtapa(2); return; }
      renderizarGruposServicos();
    }
  });

  container.addEventListener("input", function (evento) {
    const chave = evento.target.dataset && evento.target.dataset.inputOutro;
    if (chave) uiCadastro.rascunhos[chave] = evento.target.value;
  });
  container.addEventListener("keydown", function (evento) {
    const chave = evento.target.dataset && evento.target.dataset.inputOutro;
    if (chave && evento.key === "Enter") {
      evento.preventDefault();
      if (adicionarServicoPersonalizado(chave, evento.target.value)) uiCadastro.rascunhos[chave] = "";
      uiCadastro.focarOutro = true;
      renderizarGruposServicos();
    }
  });

  resumo.addEventListener("click", function (evento) {
    const alvo = evento.target.closest("[data-remover-resumo]");
    if (alvo) removerServico(alvo.dataset.removerResumo, alvo.dataset.nome);
  });

  botaoContinuar.addEventListener("click", function () {
    const erro = document.getElementById("erroServicos");
    if (estadoProfissional.servicos.length === 0) { erro.textContent = "Selecione pelo menos um serviço."; return; }
    const semServico = gruposSelecionados().filter(function (g) { return servicosDoGrupo(g.chave).length === 0; });
    if (semServico.length) {
      erro.textContent = `Escolha ao menos um serviço em: ${semServico.map(function (g) { return g.nome; }).join(", ")} — ou remova a categoria (✕).`;
      return;
    }
    erro.textContent = "";
    irParaEtapa(4);
  });
}

function removerServico(chave, nome) {
  estadoProfissional.servicos = estadoProfissional.servicos.filter(function (s) { return !(s.grupo === chave && s.nome === nome); });
  renderizarGruposServicos();
}

function configurarEtapaProfissional4() {
  const formulario = document.getElementById("formEtapa4");
  if (!formulario) return;

  formulario.addEventListener("submit", function (evento) {
    evento.preventDefault();
    const regiao = document.getElementById("profRegiao").value.trim();
    if (regiao.length < 3) {
      definirErro("profRegiao", "Informe pelo menos uma região.");
      return;
    }
    definirErro("profRegiao", "");
    estadoProfissional.regiao = regiao;
    estadoProfissional.biografia = document.getElementById("profBiografia").value.trim();
    irParaEtapa(5);
  });
}

/* ---------------------------------------------------------------------- */
/* Etapa 5 — Fotos e vídeos do trabalho                                   */
/* ---------------------------------------------------------------------- */

const TIPOS_MIDIA_ACEITOS = ["image/", "video/"];
const TAMANHO_MAXIMO_MIDIA = 100 * 1024 * 1024; // 100 MB, checagem só de UX
let proximoIdMidia = 1;

function configurarEtapaProfissionalMidia() {
  const zona = document.getElementById("zonaUpload");
  const input = document.getElementById("inputMidias");
  const botaoContinuar = document.getElementById("btnContinuarEtapa5");
  const botaoPular = document.getElementById("btnPularEtapa5");
  if (!zona || !input) return;

  input.addEventListener("change", function () {
    adicionarMidias(input.files);
    input.value = ""; // permite escolher o mesmo arquivo de novo depois de remover
  });

  // Também é possível ativar pelo teclado (a zona é um <label> focável)
  zona.addEventListener("keydown", function (evento) {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      input.click();
    }
  });

  ["dragenter", "dragover"].forEach(function (evt) {
    zona.addEventListener(evt, function (evento) {
      evento.preventDefault();
      zona.classList.add("arrastando");
    });
  });
  ["dragleave", "drop"].forEach(function (evt) {
    zona.addEventListener(evt, function (evento) {
      evento.preventDefault();
      zona.classList.remove("arrastando");
    });
  });
  zona.addEventListener("drop", function (evento) {
    if (evento.dataTransfer && evento.dataTransfer.files) {
      adicionarMidias(evento.dataTransfer.files);
    }
  });

  function irParaRevisao() {
    renderizarRevisao();
    irParaEtapa(6);
  }

  botaoContinuar.addEventListener("click", irParaRevisao);
  botaoPular.addEventListener("click", irParaRevisao);
}

function adicionarMidias(arquivos) {
  const erro = document.getElementById("erroMidias");
  erro.textContent = "";

  Array.from(arquivos).forEach(function (arquivo) {
    const tipoAceito = TIPOS_MIDIA_ACEITOS.some(function (prefixo) { return arquivo.type.startsWith(prefixo); });
    if (!tipoAceito) {
      erro.textContent = "Só é possível enviar fotos ou vídeos.";
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_MIDIA) {
      erro.textContent = `"${arquivo.name}" é maior que 100 MB.`;
      return;
    }

    estadoProfissional.midias.push({
      id: proximoIdMidia++,
      arquivo: arquivo,
      url: URL.createObjectURL(arquivo),
      tipo: arquivo.type.startsWith("video/") ? "video" : "imagem",
      nome: arquivo.name,
    });
  });

  renderizarGradeMidias();
}

function removerMidia(id) {
  const indice = estadoProfissional.midias.findIndex(function (m) { return m.id === id; });
  if (indice === -1) return;
  URL.revokeObjectURL(estadoProfissional.midias[indice].url);
  estadoProfissional.midias.splice(indice, 1);
  renderizarGradeMidias();
}

function renderizarGradeMidias() {
  const grade = document.getElementById("gradeMidias");
  if (!grade) return;

  grade.innerHTML = estadoProfissional.midias.map(function (midia) {
    const miolo = midia.tipo === "video"
      ? `<video src="${midia.url}" muted></video><span class="selo-midia"><span class="icone">videocam</span>Vídeo</span>`
      : `<img src="${midia.url}" alt="${escaparHtml(midia.nome)}">`;
    return `
      <div class="midia-item">
        ${miolo}
        <button type="button" class="remover-midia" data-remover-midia="${midia.id}" aria-label="Remover ${escaparHtml(midia.nome)}">
          <span class="icone">close</span>
        </button>
      </div>
    `;
  }).join("");

  grade.querySelectorAll("[data-remover-midia]").forEach(function (botao) {
    botao.addEventListener("click", function () {
      removerMidia(Number(botao.dataset.removerMidia));
    });
  });
}

/*
 * Biografia ("Sobre mim") — o POST /usuarios atual só aceita a conta
 * básica, então a biografia vai em uma chamada separada, que o backend
 * ainda NÃO possui (PATCH /profissionais/:id, ver INTEGRACAO-BACKEND.md).
 * Falha em silêncio por enquanto; o aviso na etapa de revisão já informa
 * ao usuário que esses dados ainda não são gravados.
 */
async function enviarBiografiaParaServidor(idUsuario) {
  if (!idUsuario || !estadoProfissional.biografia) return;
  await chamarApi(`/profissionais/${encodeURIComponent(idUsuario)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ biografia: estadoProfissional.biografia }),
  });
}

/*
 * Envio ao backend — ainda não existe um endpoint de upload na API do
 * Reparaê (ex: POST /profissionais/:id/midias, multipart/form-data).
 * Por enquanto os arquivos ficam só no navegador, como pré-visualização.
 * Quando o endpoint existir, chame esta função logo após criar a conta
 * (ela já está encaixada em configurarEtapaProfissional5, abaixo) — ela
 * falha em silêncio se o endpoint ainda não responder.
 */
async function enviarMidiasParaServidor(idUsuario) {
  if (estadoProfissional.midias.length === 0) return;

  try {
    const formulario = new FormData();
    estadoProfissional.midias.forEach(function (midia) {
      formulario.append("arquivos", midia.arquivo, midia.nome);
    });

    await fetch(`${API_BASE_URL}/profissionais/${idUsuario}/midias`, {
      method: "POST",
      body: formulario,
    });
  } catch (erro) {
    // Endpoint ainda não existe no backend — sem efeito colateral no cadastro.
  }
}

function renderizarRevisao() {
  const container = document.getElementById("listaRevisao");
  if (!container) return;

  const grupos = gruposSelecionados();
  const servicosTexto = grupos.map(function (g) {
    const nomes = servicosDoGrupo(g.chave).map(function (s) { return s.nome; });
    return nomes.length ? `${g.nome}: ${nomes.join(", ")}` : "";
  }).filter(Boolean).join(" • ");

  const itens = [
    ["Nome", estadoProfissional.nome],
    ["Telefone", estadoProfissional.telefone],
    ["E-mail", estadoProfissional.email],
    ["Categoria principal", nomeCategoriaPrincipal() || "—"],
    ["Todas as categorias", grupos.map(function (g) { return g.nome; }).join(", ") || "—"],
    ["Serviços", servicosTexto || "—"],
    ["Área de atendimento", estadoProfissional.regiao],
    ["Sobre mim", estadoProfissional.biografia
      ? (estadoProfissional.biografia.length > 90 ? estadoProfissional.biografia.slice(0, 90) + "…" : estadoProfissional.biografia)
      : "Não informado"],
    ["Fotos e vídeos", estadoProfissional.midias.length > 0
      ? `${estadoProfissional.midias.length} arquivo${estadoProfissional.midias.length > 1 ? "s" : ""}`
      : "Nenhum arquivo adicionado"],
  ];

  container.innerHTML = itens.map(function (item) {
    return `<div class="revisao-item"><span class="rotulo">${escaparHtml(item[0])}</span><strong>${escaparHtml(item[1])}</strong></div>`;
  }).join("");
}

function configurarEtapaProfissional5() {
  const botao = document.getElementById("botaoConcluirCadastro");
  if (!botao) return;

  botao.addEventListener("click", async function () {
    const mensagem = document.getElementById("mensagemCadastroProfissional");
    botao.disabled = true;
    mostrarMensagem(mensagem, "Enviando cadastro...", "sucesso");

    try {
      // A API atual só cria a conta básica (nome, e-mail, senha, tipo).
      // Categoria, serviços e área de atendimento ainda não têm endpoint
      // próprio — ficam guardados aqui e prontos para serem enviados
      // assim que existir algo como POST /profissionais/:id/servicos.
      const resposta = await fetch(`${API_BASE_URL}/usuarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        
        body: JSON.stringify({
        nome: estadoProfissional.nome,
        email: estadoProfissional.email,
        telefone: estadoProfissional.telefone.replace(/\D/g, ""),
        senha: estadoProfissional.senha,
        tipo: "profissional",
        especialidade: nomeCategoriaPrincipal(),
        }),

      });
      const dados = await resposta.json().catch(function () { return {}; });

      if (resposta.ok) {
  preencherTelaSucesso();
  irParaEtapa(7);
  const titulo = document.getElementById("tituloSucesso");
  if (titulo) titulo.focus({ preventScroll: true });
} else {
  mostrarMensagem(
    mensagem,
    dados.detail || "Não foi possível concluir o cadastro.",
    "erro"
  );
}
    } catch (erro) {
      mostrarMensagem(mensagem, "Não foi possível conectar com o servidor.", "erro");
      console.error(erro);
    } finally {
      botao.disabled = false;
    }
  });
}

/* ---------------------------------------------------------------------- */
/* Etapa 7 — Tela de sucesso                                              */
/* ---------------------------------------------------------------------- */

function preencherTelaSucesso() {
  const primeiroNome = estadoProfissional.nome.split(" ")[0] || "";
  const titulo = document.getElementById("tituloSucesso");
  if (titulo) titulo.textContent = primeiroNome ? `Tudo certo, ${primeiroNome}!` : "Conta criada com sucesso!";
  const subtitulo = document.getElementById("subtituloSucesso");
  if (subtitulo) subtitulo.textContent = "Sua conta profissional foi criada. Falta pouco para você aparecer nas buscas.";

  const resumo = document.getElementById("resumoSucesso");
  if (!resumo) return;
  const totalServicos = estadoProfissional.servicos.length;
  const itens = [
    ["mail", "E-mail de acesso", estadoProfissional.email],
    ["category", "Categoria principal", nomeCategoriaPrincipal() || "—"],
    ["handyman", "Serviços escolhidos", totalServicos ? `${totalServicos} serviço${totalServicos > 1 ? "s" : ""}` : "—"],
  ];
  resumo.innerHTML = itens.map(function (i) {
    return `<div class="sucesso-resumo-item"><span class="icone">${i[0]}</span><div><span>${escaparHtml(i[1])}</span><strong>${escaparHtml(i[2])}</strong></div></div>`;
  }).join("");
}
