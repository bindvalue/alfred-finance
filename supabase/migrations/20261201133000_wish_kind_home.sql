-- Etapa 10 · Adiciona categoria 'home' (Casa / Reforma) em wish_simulations

alter table public.wish_simulations
  drop constraint if exists wish_simulations_kind_check;

alter table public.wish_simulations
  add constraint wish_simulations_kind_check
  check (kind in ('car', 'moto', 'equipment', 'home', 'other'));
