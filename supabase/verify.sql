-- Verificação pós-migrations. Rode no SQL Editor. Resultado esperado descrito em cada bloco.

-- 1) Todas as tabelas devem aparecer com rls_enabled = true (9 tabelas; total 10 com a view se incluir)
select c.relname as tabela, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;

-- 2) Contagem de policies por tabela (of_provider_tokens deve ter 0 — é proposital)
select t.tablename, count(p.policyname) as policies
from pg_tables t left join pg_policies p on p.schemaname = t.schemaname and p.tablename = t.tablename
where t.schemaname = 'public'
group by 1 order by 1;

-- 3) Trigger de signup deve existir (1 linha)
select tgname from pg_trigger where tgname = 'on_auth_user_created';

-- 4) View de resumo deve existir (1 linha)
select viewname from pg_views where schemaname = 'public' and viewname = 'monthly_summary';
