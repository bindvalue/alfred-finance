-- Etapa 3 · Lançamentos mensais

create table public.transactions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles(id) on delete cascade,
  type                text not null check (type in ('income','expense')),
  description         text not null,
  amount              numeric(14,2) not null check (amount > 0),   -- sempre positivo; sinal vem de `type`
  category            public.alfred_category not null,
  date                date not null,
  recurrence          text not null default 'none' check (recurrence in ('none','monthly','installment')),
  installment_current int,
  installment_total   int,
  payment_method      text not null default 'pix'
                      check (payment_method in ('pix','credit','debit','cash','transfer','boleto')),
  status              text not null default 'pending' check (status in ('paid','pending')),
  source              text not null default 'manual' check (source in ('manual','open-finance')),
  external_id         text,                                        -- id da movimentação no provedor Open Finance
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint installment_consistency check (
    (recurrence = 'installment' and installment_current is not null and installment_total is not null
       and installment_current >= 1 and installment_current <= installment_total)
    or (recurrence <> 'installment' and installment_current is null and installment_total is null)
  )
);

create index transactions_user_date_idx     on public.transactions(user_id, date desc);
create index transactions_user_category_idx on public.transactions(user_id, category);
create unique index transactions_external_uniq on public.transactions(user_id, external_id)
  where external_id is not null;

create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

alter table public.transactions enable row level security;

create policy "transactions: dono lê"     on public.transactions for select using (auth.uid() = user_id);
create policy "transactions: dono insere" on public.transactions for insert with check (auth.uid() = user_id);
create policy "transactions: dono edita"  on public.transactions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "transactions: dono apaga"  on public.transactions for delete using (auth.uid() = user_id);
