-- Etapa 14 · Plano de aporte mensal, modalidade de investimento e rendimento do Pé de Meia

alter table public.profiles
  add column if not exists reserve_monthly_contribution numeric(14,2) not null default 0
    check (reserve_monthly_contribution >= 0),
  add column if not exists reserve_modality text not null default 'cdb'
    check (reserve_modality in ('cdb','tesouro_selic','tesouro_ipca','lci_lca','fii','stocks','savings','other')),
  add column if not exists reserve_yield_pct numeric(6,3) not null default 0.88
    check (reserve_yield_pct >= 0 and reserve_yield_pct <= 50);
