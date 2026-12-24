-- Isolated PostgreSQL, with all migrations, on a working day.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.profiles(id,email,full_name,role) values
 ('00000000-0000-4000-8000-000000000001','one@example.invalid','Owner','owner_admin'),
 ('00000000-0000-4000-8000-000000000002','two@example.invalid','Operator','cash_operator');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare
  d date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  k uuid := gen_random_uuid();
  agent uuid;
begin
  perform public.record_cash_count(k,d,0,0,100.12,80,'Apertura',true);
  assert (select total_balance=180.12 and operating_profit=0 from public.get_cash_summary());
  assert (select status='open' from public.business_days where date=d);
  begin
    perform public.record_cash_count(k,d,100.12,80,1,1,'Repetido',true);
    raise exception 'Duplicate accepted';
  exception when unique_violation then null; end;
  begin
    perform public.record_cash_count(gen_random_uuid(),d,0,0,1,1,'Stale',true);
    raise exception 'Stale accepted';
  exception when serialization_failure then null; end;
  begin
    perform public.record_cash_count(gen_random_uuid(),d,100.12,80,0,0,'Sin confirmar',false);
    raise exception 'Unconfirmed';
  exception when raise_exception then
    if sqlerrm not like 'Confirmá%' then raise; end if;
  end;
  perform public.record_cash_count(gen_random_uuid(),d,100.12,80,0,81,'Diferencia',true);
  assert (select total_available=81 and total_expense=0 and total_income=0 from public.get_daily_report(d));
  assert (select count(*)=0 from public.subagent_account_movements);
  insert into public.subagents(name,machine_code,commission_percentage)
    values('Prueba','643-CAJA',0) returning id into agent;
  perform public.create_daily_settlement(d-7,agent,5,5,10,0,0,10,'atrasada');
  assert (select cash_balance=5 and bank_balance=86 and operating_profit=10 from public.get_cash_summary());
  begin
    perform public.finish_cash_day(d,0,81);
    raise exception 'Closed stale';
  exception when serialization_failure then null; end;
  perform public.finish_cash_day(d,5,86);
  assert (select status='closed' from public.business_days where date=d);
  begin
    perform public.record_cash_count(gen_random_uuid(),d,5,86,5,86,'',false);
    raise exception 'Count while closed';
  exception when sqlstate '55000' then null; end;
  perform public.reopen_business_day(d,'Reapertura de prueba');
  assert (select total_balance=91 from public.get_cash_summary());
end; $$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$
declare d date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  perform public.record_cash_count(gen_random_uuid(),d,5,86,5,86,'',false);
  begin
    perform public.record_cash_count(gen_random_uuid(),d,5,86,10,86,'Operator',true);
    raise exception 'Operator adjusted';
  exception when insufficient_privilege then null; end;
  assert (select count(*)=3 from public.cash_counts);
  assert (select count(*)=4 from public.cash_movements where cash_count_id is not null);
end; $$;
rollback;
