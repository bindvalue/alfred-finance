# Alfred — Banco de dados (Supabase)

Cada etapa da construção do banco é uma **migration SQL numerada** em
[`migrations/`](./migrations). Elas são **incrementais e imutáveis**: nunca edite uma
migration já aplicada; para mudar algo, crie uma nova.

## Índice das etapas

| # | Arquivo | O que faz |
|---|---------|-----------|
| 1 | `20261130170000_base_helpers.sql` | Extensões, domínio `alfred_category`, função `set_updated_at()` |
| 2 | `20261130170100_profiles_and_fixed_expenses.sql` | Perfil financeiro, despesas fixas, trigger de criação no signup, RLS |
| 3 | `20261130170200_transactions.sql` | Lançamentos mensais (entradas/saídas), índices, RLS |
| 4 | `20261130170300_wish_simulations.sql` | Simulações salvas do "novo brinquedo", RLS |
| 5 | `20261130170400_open_finance.sql` | Consentimentos, contas, movimentações importadas, tokens (só service role), RLS |
| 6 | `20261130170500_monthly_summary_view.sql` | View `monthly_summary` (receita/despesa por mês e categoria) |
| 7 | `20261130180000_custom_categories_and_installments.sql` | Categorias customizadas (`categories`), liberação do domínio e `installment_group_id` |
| 8 | `20261201105500_wish_simulations_edit_and_status.sql` | Status, notas, `updated_at` e policy de `UPDATE` em `wish_simulations` |
| 9 | `20261201122000_reserve_entries.sql` | Extrato de aportes e resgates da reserva (`reserve_entries`), índice e RLS |
| 10 | `20261201133000_wish_kind_home.sql` | Adiciona categoria `'home'` (Casa / Reforma) em `wish_simulations` |
| 11 | `20261201160000_transactions_paid_at.sql` | Data efetiva `paid_at` e índice de status em `transactions` |
| 12 | `20261202092500_fixed_expenses_sync.sql` | Dia de vencimento `due_day` e vínculo `fixed_expense_id` em `transactions` |
| 13 | `20261202104500_fixed_items_type.sql` | Tipo `'expense'` ou `'income'` em `fixed_expenses` para entradas fixas previstas |
| 14 | `20261202125500_reserve_investment_plan.sql` | Aporte mensal planejado, modalidade e taxa % a.m. em `profiles` |
| 15 | `20261202131500_investments_portfolio.sql` | Carteira de investimentos (`investments`) e movimentações (`investment_movements`), RLS |
| 16 | `20261202134500_investments_units_and_price.sql` | Quantidade de cotas (`quantity`) e preço unitário (`unit_price`) em `investments` |
| 17 | `20261202141000_open_finance_ready_reserves_and_investments.sql` | Prontidão Open Finance em `profiles`, `reserve_entries`, `investments` e `investment_movements` |
| 18 | `20261202143000_reserve_entries_liquidity_modality.sql` | Modalidade de liquidez diária nos lançamentos do Pé de Meia (`reserve_entries.modality`) |
| 19 | `20261204123000_transactions_wish_link.sql` | Vínculo opcional de `transactions` e `of_transactions` a orçamentos (`wish_id`) e sub-itens (`wish_item_id`) |

Outros arquivos:
- [`seed.sql`](./seed.sql) — dados de demonstração **opcionais** para um usuário existente.
- [`migrations/_TEMPLATE.sql`](./migrations/_TEMPLATE.sql) — modelo para novas funcionalidades.

## Status de aplicação

| Projeto | Ref | Etapas aplicadas |
|---|---|---|
| Alfred (sa-east-1) | `wzakzwivroezbiwmgjnx` | 1–19 (04/12/2026, via MCP) |

> As etapas foram aplicadas via MCP, que registra as migrations com timestamp próprio no histórico
> do Supabase. Se for usar `supabase db push` depois, rode `supabase migration repair` ou
> `supabase db pull` antes para alinhar o histórico e evitar reaplicar.

## Como aplicar

### Opção A — SQL Editor (mais simples)
1. Crie o projeto em https://supabase.com/dashboard.
2. Abra **SQL Editor → New query**.
3. Cole e execute cada arquivo de `migrations/` **na ordem do índice**.

### Opção B — Supabase CLI (recomendado, versionado)
```powershell
npm i -g supabase            # ou: npx supabase ...
supabase login
supabase link --project-ref <SEU_PROJECT_REF>
supabase db push             # aplica as migrations pendentes
```

## Configurar o frontend
1. No painel: **Project Settings → API**. Copie `Project URL` e a chave `anon public`.
2. Copie `alfred-finance/.env.example` para `alfred-finance/.env.local` e preencha.
3. **Authentication → Providers → Email**: habilitado. Para testar rápido, desative
   "Confirm email" (ou confirme pelo e-mail recebido).
4. `npm run dev`. Sem as variáveis, o app roda em **modo local** (localStorage).

> A chave `anon` é pública por design; a segurança vem do **RLS**, ativo em todas as tabelas.
> **Nunca** coloque a `service_role` no frontend.

## Adicionando uma nova funcionalidade
1. Copie `migrations/_TEMPLATE.sql` para `migrations/<AAAAMMDDHHMMSS>_<nome>.sql`.
2. Escreva a mudança (tabela/coluna + RLS + índices).
3. Adicione uma linha na tabela de índice acima.
4. Aplique (SQL Editor ou `supabase db push`).
5. Atualize o repositório do frontend: `src/services/repositories/supabaseRepository.ts`.

## Modelo de dados (resumo)
```
auth.users 1─1 profiles 1─* fixed_expenses
                   │
                   ├─* categories
                   ├─* transactions ◄── of_transactions.matched_transaction_id
                   ├─* wish_simulations
                   ├─* reserve_entries
                   ├─* investments 1─* investment_movements
                   ├─* of_consents
                   ├─* of_accounts
                   ├─* of_transactions
                   └─* of_provider_tokens   (somente service role / backend)
```
Toda tabela tem `user_id` e policies `auth.uid() = user_id`.
