-- Etapa 12 · Vínculo automático entre despesas fixas do perfil e lançamentos mensais

alter table public.fixed_expenses
  add column if not exists due_day smallint not null default 10
  check (due_day between 1 and 31);

alter table public.transactions
  add column if not exists fixed_expense_id uuid
  references public.fixed_expenses(id) on delete set null;

create index if not exists transactions_fixed_expense_idx
  on public.transactions(user_id, fixed_expense_id)
  where fixed_expense_id is not null;
