-- Etapa 16 · Quantidade de cotas e preço unitário em investments

alter table public.investments
  add column if not exists quantity   numeric(18,6) not null default 0 check (quantity >= 0),
  add column if not exists unit_price numeric(14,4) not null default 0 check (unit_price >= 0);
