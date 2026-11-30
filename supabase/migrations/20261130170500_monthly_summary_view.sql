-- Etapa 6 · View de resumo mensal (receita/despesa por mês e categoria)
-- security_invoker = true => a view respeita o RLS de quem consulta.

create view public.monthly_summary
with (security_invoker = true) as
select
  user_id,
  to_char(date, 'YYYY-MM') as month,
  category,
  type,
  sum(amount)                                          as total,
  sum(amount) filter (where status = 'pending')        as pending,
  count(*)                                             as entries
from public.transactions
group by user_id, to_char(date, 'YYYY-MM'), category, type;
