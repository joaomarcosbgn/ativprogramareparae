// ==========================================================================
// NAVEGACAO.JS — REPARAÊ
// Renderiza a barra de navegação do topo (desktop) e a navegação inferior
// (mobile) das páginas internas logadas, a partir de dois placeholders
// que cada página deve declarar no HTML:
//   <div id="navTopo"></div>
//   <div id="navInferior"></div>
// Depende de: nenhum outro script.
// ==========================================================================

const LINKS_NAV_CLIENTE = [
  { href: "home-cliente.html", label: "Início", icone: "home", chave: "inicio" },
  { href: "busca.html", label: "Buscar", icone: "search", chave: "buscar" },
  { href: "solicitacoes-cliente.html", label: "Solicitações", icone: "assignment", chave: "solicitacoes" },
  { href: "mensagens-cliente.html", label: "Mensagens", icone: "chat", chave: "mensagens" },
  { href: "pagamentos-cliente.html", label: "Pagamentos", icone: "payments", chave: "pagamentos" },
  { href: "conta-cliente.html", label: "Perfil", icone: "person", chave: "perfil" },
];

const LINKS_NAV_PROFISSIONAL = [
  { href: "dashboard-profissional.html", label: "Início", icone: "home", chave: "inicio" },
  { href: "solicitacoes-profissional.html", label: "Solicitações", icone: "assignment", chave: "solicitacoes" },
  { href: "servicos-profissional.html", label: "Serviços", icone: "handyman", chave: "servicos" },
  { href: "mensagens-profissional.html", label: "Mensagens", icone: "chat", chave: "mensagens" },
  { href: "pagamentos-profissional.html", label: "Pagamentos", icone: "payments", chave: "pagamentos" },
  { href: "perfil-profissional-editar.html", label: "Perfil", icone: "person", chave: "perfil" },
];

/**
 * @param {"cliente"|"profissional"} tipoUsuario
 * @param {string} paginaAtiva - chave da página atual (ex: "inicio")
 */
function renderizarNavegacao(tipoUsuario, paginaAtiva) {
  const links = tipoUsuario === "profissional" ? LINKS_NAV_PROFISSIONAL : LINKS_NAV_CLIENTE;
  const topo = document.getElementById("navTopo");
  const inferior = document.getElementById("navInferior");

  if (topo) {
    topo.innerHTML = `
      <div class="container topo-app-conteudo">
        <a href="${links[0].href}" class="marca">Repara<span>ê</span></a>
        <nav class="topo-app-links">
          ${links.map(function (link) {
            const ativo = link.chave === paginaAtiva ? " ativo" : "";
            return `<a href="${link.href}" class="topo-app-link${ativo}"><span class="icone">${link.icone}</span>${link.label}</a>`;
          }).join("")}
        </nav>
        <div class="topo-app-acoes">
          <a href="suporte.html" class="btn btn-secundario topo-app-sair topo-app-ajuda${paginaAtiva === "suporte" ? " ativo" : ""}" aria-label="Ajuda e suporte"><span class="icone">support_agent</span><span>Ajuda</span></a>
          <a href="login.html" class="btn btn-secundario topo-app-sair" id="botaoSair"><span class="icone">logout</span><span>Sair</span></a>
        </div>
      </div>
    `;
  }

  const sair = document.getElementById("botaoSair");
  if (sair) sair.addEventListener("click", function () {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("usuario");
  });

  if (inferior) {
    inferior.innerHTML = links.map(function (link) {
      const ativo = link.chave === paginaAtiva ? " ativo" : "";
      return `
        <a href="${link.href}" class="nav-inferior-item${ativo}">
          <span class="icone">${link.icone}</span>
          <span>${link.label}</span>
        </a>
      `;
    }).join("");
  }
}
