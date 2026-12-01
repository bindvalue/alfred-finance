-- Etapa 9 · Extrato de aportes e resgates da reserva (pé de meia)

create table public.reserve_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text not null check (type in ('deposit', 'withdraw')),
  amount      numeric(14,2) not null check (amount > 0),
  date        date not null,
  note        text not null default '',
  created_at  timestamptz not null default now()
);

create index reserve_entries_user_date_idx
  on public.reserve_entries(user_id, date desc, created_at desc);

alter table public.reserve_entries enable row level security;

create policy "reserve_entries: dono lê" on public.reserve_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "reserve_entries: dono insere" on public.reserve_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "reserve_entries: dono edita" on public.reserve_entries
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "reserve_entries: dono apaga" on public.reserve_entries
  for delete to authenticated using ((select auth.uid()) = user_id);
