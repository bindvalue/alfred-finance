-- Etapa 15 · Carteira de investimentos (ativos e movimentações de aporte/resgate/rendimento)

create table if not exists public.investments (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles(id) on delete cascade,
  name               text not null,
  ticker             text not null default '',
  asset_class        text not null
                     check (asset_class in ('fixed_income','stocks','fiis','crypto','etf','international','other')),
  institution        text not null default '',
  invested_amount    numeric(14,2) not null default 0 check (invested_amount >= 0),
  current_value      numeric(14,2) not null default 0 check (current_value >= 0),
  expected_yield_pct numeric(6,3)  not null default 0.85 check (expected_yield_pct >= 0 and expected_yield_pct <= 50),
  notes              text not null default '',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists investments_user_class_idx
  on public.investments(user_id, asset_class);

create trigger investments_updated_at before update on public.investments
  for each row execute function public.set_updated_at();

create table if not exists public.investment_movements (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  investment_id uuid not null references public.investments(id) on delete cascade,
  type          text not null check (type in ('deposit','withdraw','yield')),
  amount        numeric(14,2) not null check (amount > 0),
  date          date not null,
  note          text not null default '',
  created_at    timestamptz not null default now()
);

create index if not exists investment_movements_user_date_idx
  on public.investment_movements(user_id, date desc, created_at desc);

create index if not exists investment_movements_asset_idx
  on public.investment_movements(user_id, investment_id);

alter table public.investments          enable row level security;
alter table public.investment_movements enable row level security;

create policy "investments: dono lê"     on public.investments for select to authenticated using ((select auth.uid()) = user_id);
create policy "investments: dono insere" on public.investments for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "investments: dono edita"  on public.investments for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "investments: dono apaga"  on public.investments for delete to authenticated using ((select auth.uid()) = user_id);

create policy "inv_movements: dono lê"     on public.investment_movements for select to authenticated using ((select auth.uid()) = user_id);
create policy "inv_movements: dono insere" on public.investment_movements for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "inv_movements: dono edita"  on public.investment_movements for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "inv_movements: dono apaga"  on public.investment_movements for delete to authenticated using ((select auth.uid()) = user_id);
