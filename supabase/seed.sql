-- Dados de demonstração OPCIONAIS.
-- Use no SQL Editor depois de criar sua conta pelo app. Troque o e-mail abaixo.

do $$
declare
  uid uuid := (select id from auth.users where email = 'seu@email.com');
  m   text := to_char(now(), 'YYYY-MM');
begin
  if uid is null then raise exception 'Usuário não encontrado'; end if;

  update public.profiles
     set name = 'Bruce', monthly_income = 9500, current_balance = 7200,
         reserve_goal = 57000, reserve_current = 18000,
         estimates = '{"food":1200,"pets":350,"transport":500,"leisure":600,"shopping":300}'
   where id = uid;

  delete from public.fixed_expenses where user_id = uid;
  insert into public.fixed_expenses (user_id, name, amount, category) values
    (uid, 'Aluguel', 2400, 'housing'),
    (uid, 'Condomínio + contas', 650, 'housing'),
    (uid, 'Plano de saúde', 520, 'health'),
    (uid, 'Internet + celular', 190, 'subscriptions');

  insert into public.transactions (user_id, type, description, amount, category, date, recurrence, payment_method, status) values
    (uid, 'income',  'Salário',      9500, 'salary',  (m || '-05')::date, 'monthly', 'transfer', 'paid'),
    (uid, 'expense', 'Aluguel',      2400, 'housing', (m || '-10')::date, 'monthly', 'boleto',   'pending'),
    (uid, 'expense', 'Supermercado',  780, 'food',    (m || '-07')::date, 'none',    'credit',   'paid');
end $$;
