-- Etapa 7 · Categorias customizadas e agrupamento de parcelas

-- Permite categorias criadas pelo usuário mantendo proteção contra string vazia
alter domain public.alfred_category drop constraint if exists alfred_category_check;
alter domain public.alfred_category add constraint alfred_category_not_empty
  check (char_length(trim(value)) > 0);

-- Tabela de categorias personalizadas do usuário
create table public.categories (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  id          text not null,
  label       text not null check (char_length(trim(label)) > 0),
  color       text not null default '#d4af5a',
  kind        text not null default 'expense' check (kind in ('expense', 'income')),
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index categories_user_idx on public.categories(user_id);

alter table public.categories enable row level security;

create policy "categories: dono lê" on public.categories
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "categories: dono insere" on public.categories
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "categories: dono edita" on public.categories
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "categories: dono apaga" on public.categories
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Agrupamento de parcelas geradas em série
alter table public.transactions add column if not exists installment_group_id uuid;
create index transactions_installment_group_idx
  on public.transactions(user_id, installment_group_id)
  where installment_group_id is not null;
