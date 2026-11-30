# Alfred · Agente Financeiro Pessoal

Organizador financeiro pessoal construído em **React + TypeScript + Vite + Tailwind CSS**, com identidade visual inspirada nas diretrizes da Apple (HIG) e persistência em **Supabase** (ou modo local via `localStorage`).

## Estrutura do repositório
- `alfred-finance/` — Aplicação frontend (Overview, Planilha de Lançamentos, Categorias Customizadas, Perfil Financeiro, Agente Alfred, Simulador "Novo Brinquedo" e Open Finance Sandbox).
- `supabase/` — Migrations SQL numeradas (etapas 1–7), `verify.sql` e guia de aplicação em [`supabase/README.md`](./supabase/README.md).
- `wrangler.jsonc` — Configuração do **Cloudflare Workers** com Static Assets (`./alfred-finance/dist`) e fallback SPA.

## Rodar localmente
```bash
npm install --prefix alfred-finance
npm run dev
```
Para conectar ao Supabase localmente, copie `alfred-finance/.env.example` para `alfred-finance/.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Sem essas variáveis, o app inicia em modo demo local.

## Deploy no Cloudflare Workers (via GitHub)
1. No painel da Cloudflare, acesse **Workers & Pages → Create → Import a repository**.
2. Selecione o repositório `bindvalue/alfred-finance` (branch `main`).
3. Configure os comandos de build/deploy na raiz (`/`):
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
4. Em **Settings → Build → Variables and secrets** (Build variables), adicione:
   - `VITE_SUPABASE_URL`: URL do projeto Supabase
   - `VITE_SUPABASE_ANON_KEY`: chave `publishable` / `anon` (nunca use a `service_role`)
5. Após publicar, copie a URL gerada (`https://alfred-finance.<seu-subdominio>.workers.dev`) e adicione em **Supabase → Authentication → URL Configuration** (`Site URL` e `Redirect URLs`).
