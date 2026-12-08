# CLAUDE.md — Diretrizes de Engenharia e Convenções do Projeto

## Contexto do Projeto

Marketplace de Serviços Locais PWA para Moçambique.

- **Frontend / PWA:** React + Vite + TypeScript + Tailwind CSS + Framer Motion (Vercel) — **este repositório**
- **Backend API:** Node.js + Express + TypeScript (Fly.io — região `fra`, Frankfurt; ver Adendo v1.3 do TRD do backend) — repositório separado, na pasta irmã `../PiquePro24_Backend` (sem «te»; remote `Nexel002/PiquePro24_Backend`)
- **Database:** Supabase PostgreSQL + PostGIS (via backend; o frontend só fala com Supabase para Auth)

Documentos de referência, nesta ordem de precedência:

1. [`docs/TRD_v1.1_Marketplace_Servicos_Locais_PWA.md`](./docs/TRD_v1.1_Marketplace_Servicos_Locais_PWA.md) — requisitos técnicos, **incluindo todos os Adendos (v1.2 a v1.78), que têm precedência sobre o corpo original do TRD**. A Secção 0 do TRD («Leitura rápida — regras em vigor») aponta, por área, para o adendo que manda hoje.
2. [`docs/PLANO_IMPLEMENTACAO_FRONTEND.md`](./docs/PLANO_IMPLEMENTACAO_FRONTEND.md) — fases, escopo e critérios de entrega; no fim, o backlog por aprovar

> **Estado atual (08/12/2026):** Fases 0–46 e 48–50 em `main` e em produção (versão 0.6.0), incluindo o painel de admin completo com menu lateral, empresas e equipas, pedido directo, offline com fila, actualização automática da app, as ideias N1/N3–N6, a política de privacidade e a base de SEO, as correcções OWASP, a página 404, o favicon e o fluxo de ecrãs consolidado em centrais com separadores (Fases 49–50; tipografia passou a Google Sans via Google Fonts, Adendo v1.75). A Fase 47 (landing page, Adendo v1.73) foi revertida de `main` e está na branch `feat/landing-page`. Falta sobretudo **validar no browser e no telemóvel**, e a Fase 7 depende de um staging que não existe. Backlog por aprovar no fim do plano (TRD Adendo v1.65). Domínio oficial em produção: `https://www.piquetepro24.co.mz` (a raiz faz 308 para o `www`; o `https://piquete-pro24-front-end-beta.vercel.app` continua a servir até ao corte — TRD Adendos v1.69 e v1.70). O estado fino — critérios por marcar, como o Lighthouse PWA e a validação da CSP no deploy — está em `docs/PLANO_IMPLEMENTACAO_FRONTEND.md`, que é a fonte de verdade; esta linha é só o resumo.

---

## 0. O contexto de uso manda no design

O público-alvo usa maioritariamente telemóveis de gama baixa em rede 3G/4G instável. Isto não é um caso de borda a tratar no fim — condiciona escolhas desde o início:

- **Mobile-first, sempre.** O desktop é o caso secundário.
- **Peso do bundle é uma decisão de produto**, não um detalhe técnico. Antes de acrescentar uma dependência, perguntar se compensa o custo de download numa rede lenta.
- **Offline e rede instável são o caminho normal**, não a exceção (ver Secção 4).
- **Animações não podem custar fluidez.** Framer Motion serve para dar feedback e continuidade, não para enfeitar. Respeitar `prefers-reduced-motion`.

## 1. Stack e decisões fixadas

Estas escolhas estavam em aberto no plano de implementação e ficam decididas aqui. Não reabrir sem motivo explícito:

| Área | Escolha | Porquê |
|---|---|---|
| Linguagem | TypeScript (`strict: true`) | Contratos de API tipados; apanha erros antes do runtime |
| Estado de servidor | **TanStack Query** | Cache, refetch e `isLoading`/`isError` de raiz; scroll infinito na Fase 2 |
| Estado global (sessão, role) | **Context API** | Objeto pequeno que muda raramente; evita uma dependência |
| Cliente HTTP | **axios** | Interceptors para injetar JWT e desempacotar o envelope num só sítio |
| PWA | `vite-plugin-pwa` | Service Worker e manifest, conforme Secção 6 do TRD; actualização automática (`skipWaiting`, Adendo v1.63) |
| Avisos (toasts) | `sonner` | Já em uso em toda a app; não acrescentar outra biblioteca de toasts |
| Animação | `framer-motion` (instalado) | **Hoje nenhum ficheiro de `src/` o importa** (21/10/2026): decidir se fica (TRD Adendo v1.65, parte E) |

Regra de fronteira: **estado de servidor vive no TanStack Query, não em Context.** Copiar dados da API para Context duplica a fonte de verdade e gera ecrãs dessincronizados.

## 2. Estrutura e componentes

- Estrutura: `src/pages`, `src/components`, `src/hooks`, `src/services`, `src/lib`, `src/store`.
- Componentes funcionais tipados. Preferir tipar as props diretamente a usar `React.FC` (que dificulta genéricos e impõe `children` implícito).
- `src/services/` — chamadas à API e mapeamento das respostas. Um componente não chama `axios` diretamente.
- Tailwind para estilo. Evitar CSS solto paralelo ao Tailwind; quando um padrão se repete, extrair um componente, não uma classe global.

## 3. Consumo da API

- **Envelope do backend:** endpoints de negócio respondem `{ success: boolean, data?: T, error?: string }`. O wrapper axios desempacota isto num sítio só, para os componentes receberem `T` e não o envelope.
  - **Exceção:** `GET /health` responde `{ status, database }` sem envelope (é consumido pelo health-check do Fly.io). O frontend normalmente não o chama.
- **Toda a chamada de API trata três estados visuais:**
  1. `isLoading` — skeleton loader, não um spinner em ecrã vazio
  2. `isError` — mensagem compreensível para o utilizador, nunca o erro técnico cru
  3. `data` — o componente com dados
  E, onde se aplique, um quarto: **lista vazia** ("nenhum profissional encontrado nesta área") é diferente de erro e diferente de carregar.
- **Erros de negócio precisam de mensagem própria.** Um `409` ao aceitar um pedido já atribuído diz "Este pedido já foi aceite por outro profissional", não "Erro 409". A concorrência é esperada pelo desenho do backend (update condicional atómico), não é uma falha.
- **Nunca usar a `service_role` key do Supabase no frontend.** O frontend só usa a chave pública (`anon`/`publishable`), que respeita RLS. A `service_role` ignora RLS e vive apenas no backend.

## 4. Geolocalização, offline e resiliência

- **Fallback manual não é opcional.** Quando `navigator.geolocation` falha, é recusada ou demora, a seleção Província → Distrito → Bairro tem de estar disponível. Para boa parte dos utilizadores este é o caminho normal, não a exceção.
- Guardar a última localização conhecida (`localStorage`/IndexedDB) e usá-la enquanto o GPS não responde.
- Distâncias vêm do backend em **metros** (`distance_m`); a formatação para leitura ("1,2 km") é responsabilidade do frontend.
- **Ações críticas offline** (ex. criar um pedido) vão para fila local e sincronizam ao reconectar, com chave de idempotência para não duplicar se o retry coincidir com um sucesso anterior.
- Indicador visível de estado de conectividade.
- Estratégias de cache do Service Worker (Secção 6 do TRD): Stale-While-Revalidate para o shell, **Network-First para chamadas à API** — dados de proximidade e estado de pedidos não podem vir de cache desatualizada.

## 5. Acessibilidade

- WCAG AA como mínimo: contraste, labels em todos os campos de formulário, navegação por teclado, foco visível.
- Alvos de toque adequados a uso móvel.
- Estados comunicados por texto ou ícone, nunca só por cor.

## 6. Segredos e configuração

- **Tudo o que tem prefixo `VITE_` acaba no bundle e é público.** Nunca pôr aí um segredo.
- No frontend só entram: `VITE_API_URL`, `VITE_SUPABASE_URL`, a chave pública do Supabase (`VITE_SUPABASE_ANON_KEY`) e a opção `VITE_MONTRA_DE_DEMONSTRACAO` (Adendo v1.34; nunca ligada em produção aberta ao público).
- São lidas **no build**: mudar uma na Vercel exige novo deploy. Depois de cada deploy, confirmar o `baseURL` no JS publicado (Adendo v1.28: já esteve gravado `localhost`).
- `.env` não vai para controlo de versão; `.env.example` documenta as variáveis necessárias.

## 7. Comandos Úteis do Repositório

- `npm run dev` — servidor de desenvolvimento (Vite, porta 5173 por omissão)
- `npm run build` — compilação TypeScript + build de produção
- `npm run preview` — servir o build localmente (necessário para testar o Service Worker, que não corre igual em `dev`)
- `npm run lint` — ESLint + Prettier
- `npm test` — Vitest (Testing Library + jsdom, `vitest.config.ts`); corre no CI entre lint e build (TRD Adendo v1.14)
- `npm run test:e2e` — Playwright (`e2e/`), com a API simulada no browser (`page.route`). Nesta máquina o Playwright não tem o Chromium dele: usar `E2E_BROWSER=msedge` (ou `chrome`) para correr com o browser já instalado; o CI (`ci.yml`) instala o Chromium.
- **Cada versão nova** precisa de uma entrada em `src/data/novidadesPorVersao.json`; sem ela, o `vite build` falha (ver Convenções de Git).

**Nota sobre portas:** o backend local corre em `PORT=3000` (ou `3050`, se 3000 estiver ocupada por outro projeto nesta máquina; o `.env.example` aponta `VITE_API_URL` para `3050`). O `CORS_ORIGIN` do backend tem de corresponder à porta do Vite (`5173`).

## 8. Coordenação com o Backend

- O contrato de referência é a documentação OpenAPI publicada pelo backend. Enquanto um endpoint não existir, trabalhar contra um mock que siga esse schema — não inventar formatos.
- As fases deste repositório dependem das do backend: Fase 1 ↔ Backend Fase 2, Fases 2-3 ↔ Backend Fase 3, Fase 4 ↔ Backend Fases 4-5, Fase 7 ↔ Backend Fase 7. A tabela completa (até às Fases 50/37) está no fim de `../PiquePro24_Backend/Doc's/PLANO_IMPLEMENTACAO_BACKEND.md`.
- Regras de negócio com impacto visível no frontend (ver TRD Secção 5): o contacto e endereço exato de um cliente só são visíveis a profissionais com subscrição `ACTIVE` **e** KYC `APPROVED`. Quando faltar uma das condições, a UI explica **o que falta**, em vez de um botão desativado sem contexto.

## 9. "Qual é o próximo passo?" — ler a documentação antes de responder

- **Sempre que o utilizador perguntar qual é o próximo passo** (ou equivalente: "o que falta", "o que fazemos a seguir", "por onde continuamos"), é **obrigatório** ler primeiro a documentação existente, **antes** de dar qualquer resposta:
  1. `docs/TRD_v1.1_Marketplace_Servicos_Locais_PWA.md` — incluindo todos os Adendos, que têm precedência sobre o corpo original.
  2. `docs/PLANO_IMPLEMENTACAO_FRONTEND.md` — fase em curso, critérios de entrega por marcar (`- [ ]`) e itens pendentes (⚠️).
  3. `../PiquePro24_Backend/Doc's/PLANO_IMPLEMENTACAO_BACKEND.md` — as fases deste repositório dependem das do backend (Secção 8). Um próximo passo que exija um endpoint ainda não entregue tem de o dizer, em vez de o assumir.
- Depois da leitura, confirmar o estado real com o grafo de conhecimento (`graphify query`) e com o código — o documento diz o que foi planeado, o código diz o que existe. Uma divergência entre os dois é, ela própria, um próximo passo a reportar.
- A resposta indica **de onde vem** cada passo proposto (documento e secção/fase), para o utilizador poder verificar. Não responder de memória, a partir do histórico da conversa, nem a partir da linha **Estado atual** no topo deste ficheiro — é só um resumo e desactualiza-se; os planos são a fonte de verdade.

## 10. Início de fase — responder a quatro perguntas antes de implementar

- **Sempre que o utilizador pedir para avançar com uma fase do plano de implementação**, antes de tocar em qualquer ficheiro responder primeiro, **obrigatoriamente e por esta ordem**, a estas quatro perguntas:
  1. **Qual é a próxima fase?** — o nome e o repositório, e porquê essa (ordem do plano, dependências do backend — Secção 8).
  2. **Qual é o objetivo da fase?** — tal como está no plano.
  3. **O que será feito?** — o escopo e os critérios de entrega do plano, separando o que já está feito (adiantado noutras fases) do que falta.
  4. **Como será feito?** — a abordagem técnica: ficheiros/componentes a tocar, decisões a tomar (e quais precisam do utilizador), e como cada critério vai ser verificado.
- A fonte é `docs/PLANO_IMPLEMENTACAO_FRONTEND.md` (e, se a fase depender dele, o plano do backend), lido na hora (Secção 9), não de memória. Não é preciso o utilizador pedir isto explicitamente em cada vez.
- Só depois de responder a isto avançar para a implementação (o que inclui criar a branch — ver Convenções de Git).

---

## Convenções de Git

- Mensagens de commit em português, no imperativo ("Adiciona", "Corrige", "Implementa").
- Não commitar `.env`.
- **Cada entrega que o utilizador final deva notar sobe a versão do `package.json` (minor) e acrescenta uma entrada em `src/data/novidadesPorVersao.json`** — `versao`, `data` (o dia da publicação, `date +%F`) e 1 a 4 frases simples, sem termos técnicos, até 140 caracteres cada. É o texto do aviso «Nova versão disponível», e o `vite build` **falha** se a versão do `package.json` não tiver entrada. O aviso mostra a cada utilizador só as entradas posteriores à versão que ele tem instalada. Não editar o `novidades.json`: é gerado no build.
- **Sempre que for implementado algo que não está no TRD nem no Plano de Implementação** (pedido do utilizador fora do escopo já documentado, ideia surgida a meio da implementação, correção que introduz comportamento novo) **tem de ser escrito nos dois documentos antes de a funcionalidade ser dada como concluída**: um novo item/Adendo no TRD (`docs/TRD_v1.1_Marketplace_Servicos_Locais_PWA.md`) descrevendo contexto e decisão, e um critério de entrega correspondente no `docs/PLANO_IMPLEMENTACAO_FRONTEND.md`, marcado quando validado. Aplica-se em espelho ao repositório `PiquetePro24_Backend` sempre que a funcionalidade tiver componente de backend (`Doc's/TRD_v1.1_Marketplace_Servicos_Locais_PWA.md` e `Doc's/PLANO_IMPLEMENTACAO_BACKEND.md`) — os dois TRDs são cópias sincronizadas, nunca deixar um repositório com a versão desatualizada.
