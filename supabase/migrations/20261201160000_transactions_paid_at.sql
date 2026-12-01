-- Etapa 11 · Data efetiva de pagamento/recebimento (paid_at) em transactions

alter table public.transactions
  add column if not exists paid_at date;

-- Retrocompatibilidade: lançamentos já marcados como pagos assumem a própria data
update public.transactions
   set paid_at = date
 where status = 'paid' and paid_at is null;

create index if not exists transactions_user_status_idx
  on public.transactions(user_id, status, date desc);
