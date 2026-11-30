-- Etapa 1 · Base: extensões, domínio de categorias e helper de updated_at
create extension if not exists "pgcrypto";

-- Categorias válidas. Para adicionar uma nova no futuro:
--   alter domain public.alfred_category drop constraint alfred_category_check;
--   alter domain public.alfred_category add constraint alfred_category_check check (value in (...));
create domain public.alfred_category as text
  constraint alfred_category_check check (value in (
    'salary','extra','housing','food','pets','transport',
    'leisure','health','education','subscriptions','shopping','other'
  ));

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
