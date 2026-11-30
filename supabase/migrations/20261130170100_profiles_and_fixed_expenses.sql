-- Etapa 2 · Perfil financeiro e despesas fixas

create table public.profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  name             text           not null default '',
  monthly_income   numeric(14,2)  not null default 0 check (monthly_income  >= 0),
  current_balance  numeric(14,2)  not null default 0,
  reserve_goal     numeric(14,2)  not null default 0 check (reserve_goal    >= 0),
  reserve_current  numeric(14,2)  not null default 0 check (reserve_current >= 0),
  -- estimativas mensais variáveis: { "food": 1200, "pets": 350, ... }
  estimates        jsonb          not null default '{}'::jsonb,
  created_at       timestamptz    not null default now(),
  updated_at       timestamptz    not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.fixed_expenses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  name        text not null,
  amount      numeric(14,2) not null check (amount >= 0),
  category    public.alfred_category not null default 'other',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index fixed_expenses_user_idx on public.fixed_expenses(user_id);
create trigger fixed_expenses_updated_at before update on public.fixed_expenses
  for each row execute function public.set_updated_at();

-- Cria o perfil automaticamente quando o usuário se cadastra
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: usuários que já existiam antes desta migration
insert into public.profiles (id, name)
select id, split_part(email, '@', 1) from auth.users
on conflict (id) do nothing;

-- RLS
alter table public.profiles       enable row level security;
alter table public.fixed_expenses enable row level security;

create policy "profiles: dono lê"      on public.profiles for select using (auth.uid() = id);
create policy "profiles: dono insere"  on public.profiles for insert with check (auth.uid() = id);
create policy "profiles: dono edita"   on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

create policy "fixed_expenses: dono lê"     on public.fixed_expenses for select using (auth.uid() = user_id);
create policy "fixed_expenses: dono insere" on public.fixed_expenses for insert with check (auth.uid() = user_id);
create policy "fixed_expenses: dono edita"  on public.fixed_expenses for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "fixed_expenses: dono apaga"  on public.fixed_expenses for delete using (auth.uid() = user_id);
