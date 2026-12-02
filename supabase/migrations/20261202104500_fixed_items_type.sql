-- Etapa 13 · Suporte a entradas fixas previstas (type = 'expense' | 'income') em fixed_expenses

alter table public.fixed_expenses
  add column if not exists type text not null default 'expense'
  check (type in ('expense', 'income'));
