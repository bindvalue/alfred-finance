-- Etapa 8 · Edição, status e notas nos orçamentos salvos (wish_simulations)

alter table public.wish_simulations
  add column if not exists status text not null default 'planning'
    check (status in ('planning', 'approved', 'acquired', 'archived')),
  add column if not exists notes text not null default '',
  add column if not exists updated_at timestamptz not null default now();

create trigger wish_simulations_updated_at
  before update on public.wish_simulations
  for each row execute function public.set_updated_at();

create policy "wish: dono edita" on public.wish_simulations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
