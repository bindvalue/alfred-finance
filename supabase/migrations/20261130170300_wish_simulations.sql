-- Etapa 4 · Simulações salvas do "Quero adquirir um novo brinquedo"

create table public.wish_simulations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  label       text not null,
  kind        text not null check (kind in ('car','moto','equipment','other')),
  input       jsonb not null,   -- WishInput (src/types)
  result      jsonb not null,   -- WishResult (snapshot do veredito na época)
  verdict     text  not null check (verdict in ('go','caution','no')),
  created_at  timestamptz not null default now()
);

create index wish_simulations_user_idx on public.wish_simulations(user_id, created_at desc);

alter table public.wish_simulations enable row level security;

create policy "wish: dono lê"     on public.wish_simulations for select using (auth.uid() = user_id);
create policy "wish: dono insere" on public.wish_simulations for insert with check (auth.uid() = user_id);
create policy "wish: dono apaga"  on public.wish_simulations for delete using (auth.uid() = user_id);
