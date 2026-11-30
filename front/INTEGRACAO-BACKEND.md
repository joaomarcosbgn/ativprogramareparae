# Integração com o backend — Chat, Pagamentos e Biografia

Estado em que o frontend foi entregue. Hoje a API só tem `POST /usuarios` e
`POST /login`. Tudo abaixo **ainda não existe no backend**; o frontend já
está preparado e, enquanto os endpoints não existirem, as telas de Chat e
Pagamentos entram em **modo demonstração** (aviso laranja fixo na tela,
dados fictícios, nada é enviado a ninguém).

Todas as chamadas passam por `chamarApi()` em `scripts/utilitarios.js`
(`credentials: "include"`, nunca lança erro). Quando o backend responder
conforme os contratos abaixo, o modo "api" liga sozinho.

## 0. Autenticação (pré-requisito de tudo)
O `/login` atual não devolve token nem cria sessão, então o backend não tem
como saber **quem** está pedindo `/conversas` ou `/pagamentos`. É preciso
definir: cookie de sessão (CORS com `Access-Control-Allow-Credentials: true`
e origem explícita, não `*`) **ou** JWT no header `Authorization` (ajustar
só `chamarApi`). Cada usuário só pode ver as próprias conversas/pagamentos.

## 1. Biografia ("Sobre mim")
- Banco: `profissionais.biografia` (texto, máx. 500 caracteres).
- `PATCH /profissionais/{id}` body `{ "biografia": "..." }` (chamado após
  `POST /usuarios`, usando o `id` devolvido; **o POST /usuarios continua
  com o mesmo payload de antes**).
- `GET /profissionais/{id}` deve devolver `biografia` (o perfil público já
  exibe a seção "Sobre mim" quando o campo existe).
- Edição: `PUT/PATCH /profissionais/{id}` com `biografia` (tela de editar perfil).
- Validar tamanho no servidor e tratar o texto como não confiável.

## 2. Chat
Tabelas sugeridas:
- `conversas(id, cliente_id, profissional_id, solicitacao_id NULL, criada_em)` — único por (cliente, profissional).
- `mensagens(id, conversa_id, remetente_id, texto, enviada_em, lida_em NULL)`.

Endpoints (datas em ISO 8601; mensagens em ordem crescente):
- `GET /conversas` → `[{ id, participante:{id,nome,foto|null,papel:"cliente"|"profissional",servico?}, ultima_mensagem:{texto,enviada_em,minha}, nao_lidas }]`
- `GET /conversas/{id}/mensagens` → `[{ id, texto, enviada_em, minha:boolean }]` (`minha` calculado pelo servidor)
- `POST /conversas/{id}/mensagens` body `{ texto }` (≤ 1000 chars) → `{ id, texto, enviada_em }`
- `POST /conversas/{id}/lida` → 204
- Ainda a criar: `POST /conversas` (iniciar conversa a partir do perfil/solicitação — hoje **não existe botão para iniciar conversa nova** no frontend).
- Tempo real: o frontend usa polling de 10 s na conversa aberta; WebSocket/SSE seria o ideal.

## 3. Pagamentos
Tabela sugerida: `pagamentos(id, solicitacao_id, cliente_id, profissional_id, valor NUMERIC(10,2), status, criado_em, pago_em NULL, metodo, id_gateway)`.
- `GET /pagamentos` → `[{ id, servico, contraparte:{nome}, valor, status:"pendente"|"pago"|"cancelado", data }]`.
  O servidor decide pelo usuário logado se é cliente ou profissional; `contraparte` é a outra pessoa.
- A tela é **somente consulta**. Não há botão "Pagar" porque não existe gateway
  (Pix/cartão: Mercado Pago, Stripe etc.). Cobrança, repasse ao profissional,
  estorno e webhooks são trabalho de backend.

## 4. Pendências já existentes (fora deste pedido)
- `categoria`, `serviços`, `área` e fotos/vídeos do cadastro de profissional também não são gravados (`POST /profissionais/{id}/midias` não existe).
- Botões "Solicitar" mostram "Solicitado ✓" sem chamar API (dados mock).

---

# ADENDO — Melhorias de frontend (pendências para o backend)

Chaves de ativação: `scripts/ui.js` → `REPARAE_RECURSOS` (`avaliacoes`, `suporte`, `fotos`).
Enquanto `false`, a interface funciona só no navegador e **avisa na tela** que nada é enviado.

## Avaliações (cliente → profissional)
- `POST /solicitacoes/:id/avaliacao` — `multipart/form-data`: `nota` (1–5), `comentario`, `imagens[]` (até 4, 5 MB).
  O servidor DEVE validar: solicitação do próprio cliente, status `Concluída`, uma avaliação por solicitação, tipo/tamanho das imagens.
- `GET /profissionais/:id/avaliacoes` — lista de `{ id, nota, comentario, cliente_nome, criada_em, servico_nome, imagens: [url] }`.
- Ideal: `GET /profissionais/:id` e `/profissionais/paginados` passarem a trazer `nota_media` e `total_avaliacoes` (os cards já os exibem se existirem).
- Teste de layout sem backend: `perfil-profissional.html?id=1&previa=avaliacoes` (exemplos fictícios, com faixa de aviso).

## Suporte
- `POST /suporte/chamados` `{ categoria, assunto, descricao }` e `GET /suporte/chamados` (histórico do usuário: `{ id, categoria, assunto, status, criado_em }`).
- Categorias usadas: conta, solicitacao, profissional, pagamento, bug, sugestao, outro.

## Fotos
- Upload da foto de perfil e do portfólio (`/me/profissional/foto`, `/me/profissional/portfolio`) + devolver `foto` e `portfolio: [url]` em `GET /profissionais/:id`.
  O perfil público e os cards já usam `foto`/`portfolio` quando existirem.

## Cadastro do profissional
- O POST `/usuarios` **não mudou** (continua enviando só `especialidade` = categoria principal = a 1ª escolhida).
- O frontend já coleta: várias categorias, categorias digitadas ("Outra área"), serviços do catálogo e serviços personalizados
  (`estadoProfissional` em `cadastro.js`). Falta o backend aceitar e gravar esses dados.
- Após o cadastro o usuário não tem sessão; a tela de sucesso leva ao login com `?proximo=perfil-profissional-editar.html` (lista de páginas permitida em `login.js`).

## Solicitações
- Nomes são resolvidos com `GET /profissionais/:id` e `GET /servicos` (já existentes). Se `/solicitacoes` passar a devolver
  `profissional_nome`, `cliente_nome`, `servico_nome`, o frontend usa direto (e poupa as chamadas extras).
- Status tratados: Pendente, Aceita, Recusada, Concluída, Cancelada (valores exatos usados no PATCH).

## Perfil
- A mudança do link "Ver meu perfil" assume que o id do profissional = `usuario.id` retornado no login.

## Busca / ordenação
- O frontend reordena **cada página** de resultados com `Intl.Collator('pt-BR')` (ignora acentos/maiúsculas).
  A ordem **entre páginas** é do backend: se o `ORDER BY nome` for sensível a maiúsculas/acentos, ajuste a collation no banco.

## Administração
- `admin-login.html` usa o mesmo `POST /login` e só aceita `usuario.tipo === "admin"` (UX). A proteção real das rotas `/admin/*` é do backend.

## Mocks
- Todo dado fictício está em `scripts/mocks.js` (só carregado por Chat e Pagamentos). `dados.js` guarda apenas a taxonomia de categorias.


## 5. Conta do cliente — requisitos para login e foto de perfil

O pacote recebido contém somente o frontend. Para as alterações da conta funcionarem integralmente, o backend precisa implementar e manter estes contratos:

- `POST /login` deve retornar JSON `{ "access_token": "...", "usuario": { "id": 1, "tipo": "cliente|profissional|admin", "nome": "...", "email": "..." } }` (ou usar `token` no lugar de `access_token`). O token deve ser um JWT/sessão real e as rotas protegidas devem validar `Authorization: Bearer <token>`. Não é seguro criar sessão apenas no navegador.
- `GET /usuarios/{id}` deve exigir autenticação e autorização para que o usuário só consulte a própria conta (ou admin autorizado), e pode retornar `foto` como URL pública/servida pela API.
- `POST /usuarios/{id}/foto` recebe `multipart/form-data` com campo `foto` (JPG/PNG/WebP, máximo 5 MB), valida tipo/tamanho no servidor, armazena o arquivo de forma persistente, associa a foto ao usuário e retorna `{ "foto": "https://..." }`. O backend deve validar que o usuário autenticado é o dono do ID.
- `DELETE /usuarios/{id}` já é chamado pelo frontend; deve exigir autenticação/autorização e remover/anonomizar os dados relacionados conforme a política de retenção do projeto.

**Importante:** o arquivo de integração fornecido anteriormente registra que o `POST /login` ainda não cria token/sessão. O código do backend e o esquema do banco não vieram no upload, então não foi possível implementar nem testar essas rotas no servidor. A interface não simula um login quando o token está ausente.
