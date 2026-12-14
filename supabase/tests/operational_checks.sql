

-- Disposable local PostgreSQL only, after migrations. Run on an operating day.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001');
insert into public.profiles(id,email,full_name,role) values ('00000000-0000-4000-8000-000000000001','test@example.invalid','Test','owner_admin');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare
  unit uuid; agent uuid; original uuid; replacement uuid; t record;
  d date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  insert into public.subagents(name,machine_code,commission_percentage)
    values('Prueba','643-T',14) returning id into agent;
  original:=public.create_daily_settlement(d-7,agent,45,30,100,14,10,76,'original');
  update public.subagents set commission_percentage=12 where id=agent;
  replacement:=public.replace_daily_settlement(original,d-7,agent,45,30,100,14,10,76,'nota');
  assert replacement=original;
  replacement:=public.replace_daily_settlement(original,d-7,agent,50,30,100,14,10,76,'corregida');
  assert (select commission_percentage=14 and overpayment_credit_amount=4 from public.daily_settlements where id=replacement);
  select * into t from public.operational_totals('machine',d-7,d,'all',array[agent]);
  assert t.received=80 and t.debt=0 and t.active_count=1 and t.void_count=1;
  select * into t from public.operational_totals('cash',d,d);
  assert t.received=80;
  perform public.create_daily_settlement(d,agent,0,0,100,12,110,0,'premios');
  assert (select credit_balance_amount=22 from public.daily_settlements where settlement_date=d and subagent_id=agent);
  insert into public.maquinolas(number,subagent_id) values ('Test',agent) returning id into unit;
  perform public.create_maquinola_settlement(d-7*n,unit,10,0,10,0,null) from generate_series(0,300)n;
  select * into t from public.operational_totals('unit',d-2100,d,'active',array[unit]);
  assert t.received=3010 and t.active_count=301;
  insert into public.expense_obligations(description,category_id,amount,due_date)
  select 'Test '||n,(select id from public.cash_categories where type='expense' limit 1),10,d-n from generate_series(0,300)n;
  select * into t from public.operational_totals('expenses',d,d);
  assert t.received=3010 and t.debt=3000 and t.active_count=301;
end; $$;
reset role;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000002');
insert into public.profiles(id,email,full_name,role) values ('00000000-0000-4000-8000-000000000002','limited@example.invalid','Limited','subagent');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$
declare
  kind text;
begin
  foreach kind in array array['machine','unit','cash','expenses'] loop
    assert (select received=0 and debt=0 and active_count=0 and void_count=0
      from public.operational_totals(kind, current_date-2200, current_date+1, 'all')), kind;
  end loop;
end; $$;
rollback;
