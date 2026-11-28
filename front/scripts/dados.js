// ==========================================================================
// DADOS — REPARAÊ
// Taxonomia de categorias/serviços (fonte única, usada no cadastro de
// profissional, no mapeamento de ícones e na busca).
//
// Este arquivo NÃO contém mais dados fictícios. Todo conteúdo de
// demonstração foi movido para scripts/mocks.js, que só é carregado pelas
// telas de Chat e Pagamentos (as únicas que ainda dependem de mock).
// ==========================================================================

/* ---------------------------------------------------------------------- */
/* Taxonomia de categorias e serviços                                     */
/* ---------------------------------------------------------------------- */

const CATEGORIAS = [
  { id: "casa", nome: "Casa e manutenção", icone: "plumbing",
    servicos: ["Encanamento", "Elétrica residencial", "Pintura", "Montagem de móveis", "Limpeza residencial", "Jardinagem"] },
  { id: "automotivo", nome: "Automotivo", icone: "directions_car",
    servicos: ["Mecânica geral", "Elétrica automotiva", "Funilaria", "Pintura automotiva", "Estética automotiva"] },
  { id: "tecnologia", nome: "Tecnologia", icone: "computer",
    servicos: ["Manutenção de computador", "Instalação de software", "Suporte técnico", "Desenvolvimento de sites", "Redes e Wi-Fi"] },
  { id: "educacao", nome: "Educação", icone: "school",
    servicos: ["Aulas particulares", "Reforço escolar", "Idiomas", "Aulas de música", "Preparação para provas"] },
  { id: "foto", nome: "Fotografia e vídeo", icone: "photo_camera",
    servicos: ["Fotografia de eventos", "Fotografia de produtos", "Filmagem", "Edição de vídeo", "Ensaios fotográficos"] },
  { id: "design", nome: "Design e criação", icone: "palette",
    servicos: ["Design gráfico", "Identidade visual", "Design de interiores", "Ilustração", "Edição de imagem"] },
  { id: "beleza", nome: "Beleza e estética", icone: "content_cut",
    servicos: ["Cabeleireiro(a)", "Manicure e pedicure", "Maquiagem", "Barbeiro", "Estética facial"] },
  { id: "eventos", nome: "Eventos", icone: "celebration",
    servicos: ["Decoração de festas", "DJ", "Buffet", "Cerimonial", "Aluguel de equipamentos"] },
  { id: "pets", nome: "Pets", icone: "pets",
    servicos: ["Banho e tosa", "Passeador de cães", "Adestramento", "Pet sitter", "Veterinário a domicílio"] },
  { id: "transporte", nome: "Transporte e mudanças", icone: "local_shipping",
    servicos: ["Mudanças residenciais", "Frete e carreto", "Motorista particular", "Transporte de cargas"] },
  { id: "esporte", nome: "Esporte e bem-estar", icone: "fitness_center",
    servicos: ["Personal trainer", "Aulas de yoga", "Massagem terapêutica", "Nutrição esportiva"] },
  { id: "empresas", nome: "Serviços profissionais", icone: "business_center",
    servicos: ["Contabilidade", "Assessoria jurídica", "Consultoria de negócios", "Marketing digital", "Tradução"] },
];
