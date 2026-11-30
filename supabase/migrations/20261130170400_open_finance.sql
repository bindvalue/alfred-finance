-- Etapa 5 · Open Finance (consentimento, contas e movimentações)
-- IDs são `text` porque vêm do provedor (Pluggy, Belvo, mock...). PK composta com user_id.

alter table public.profiles add column of_last_sync timestamptz;

create table public.of_consents (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  id          text not null,
  provider    text not null,
  institution text not null,
  scopes      text[] not null default '{}',
  granted_at  timestamptz not null,
  expires_at  timestamptz not null,
  primary key (user_id, id)
);

create table public.of_accounts (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  id          text not null,
  institution text not null,
  type        text not null check (type in ('checking','savings','credit_card')),
  mask        text not null default '',
  balance     numeric(14,2) not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create trigger of_accounts_updated_at before update on public.of_accounts
  for each row execute function public.set_updated_at();

create table public.of_transactions (
  user_id                uuid not null references public.profiles(id) on delete cascade,
  id                     text not null,
  account_id             text not null,
  date                   date not null,
  description            text not null,
  amount                 numeric(14,2) not null,        -- negativo = saída
  suggested_category     public.alfred_category not null default 'other',
  matched_transaction_id uuid references public.transactions(id) on delete set null,
  created_at             timestamptz not null default now(),
  primary key (user_id, id)
);

create index of_transactions_user_date_idx on public.of_transactions(user_id, date desc);
create index of_transactions_matched_idx on public.of_transactions(matched_transaction_id);

-- Tokens do provedor: NUNCA acessíveis pelo cliente.
-- RLS ligado e SEM policies = só o backend (service_role) lê/escreve.
create table public.of_provider_tokens (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  consent_id     text not null,
  access_token   text not null,
  refresh_token  text,
  expires_at     timestamptz,
  primary key (user_id, consent_id)
);

alter table public.of_consents         enable row level security;
alter table public.of_accounts         enable row level security;
alter table public.of_transactions     enable row level security;
alter table public.of_provider_tokens  enable row level security;

create policy "of_consents: dono tudo"     on public.of_consents     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "of_accounts: dono tudo"     on public.of_accounts     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "of_transactions: dono tudo" on public.of_transactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
