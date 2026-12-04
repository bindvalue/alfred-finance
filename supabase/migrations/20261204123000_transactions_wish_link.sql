-- Etapa 19 · Vínculo opcional de lançamentos e movimentações Open Finance a orçamentos (wish_simulations) e sub-itens

alter table public.transactions
  add column if not exists wish_id uuid references public.wish_simulations(id) on delete set null,
  add column if not exists wish_item_id text;

create index if not exists transactions_user_wish_idx
  on public.transactions(user_id, wish_id)
  where wish_id is not null;

alter table public.of_transactions
  add column if not exists wish_id uuid references public.wish_simulations(id) on delete set null,
  add column if not exists wish_item_id text;

create index if not exists of_transactions_wish_idx
  on public.of_transactions(user_id, wish_id)
  where wish_id is not null;
