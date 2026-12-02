-- Etapa 17 · Prontidão Open Finance em perfil (saldos/reserva), extrato da reserva e carteira de investimentos

-- 1. Metadados de origem e sincronização no perfil financeiro
alter table public.profiles
  add column if not exists reserve_source text not null default 'manual'
    check (reserve_source in ('manual', 'open-finance')),
  add column if not exists reserve_account_id text,
  add column if not exists reserve_synced_at timestamptz,
  add column if not exists balance_source text not null default 'manual'
    check (balance_source in ('manual', 'open-finance')),
  add column if not exists balance_synced_at timestamptz;

-- 2. Origem e chave externa de conciliação no extrato da reserva (pé de meia)
alter table public.reserve_entries
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'open-finance')),
  add column if not exists external_id text,
  add column if not exists account_id text;

create unique index if not exists reserve_entries_external_uniq
  on public.reserve_entries(user_id, external_id)
  where external_id is not null;

-- 3. Origem e chave externa de conciliação na carteira de investimentos
alter table public.investments
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'open-finance')),
  add column if not exists external_id text,
  add column if not exists account_id text,
  add column if not exists synced_at timestamptz;

create unique index if not exists investments_external_uniq
  on public.investments(user_id, external_id)
  where external_id is not null;

alter table public.investment_movements
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'open-finance')),
  add column if not exists external_id text;

create unique index if not exists investment_movements_external_uniq
  on public.investment_movements(user_id, external_id)
  where external_id is not null;
