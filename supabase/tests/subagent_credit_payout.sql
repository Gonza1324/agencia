-- Run against an isolated database with all migrations. No money is persisted.
begin;
-- New CLI databases omit the original project's default table grants.
-- Match the legacy privileges needed by these invoker RPCs; RLS still applies.
grant select, insert, update on public.subagents, public.business_days,
  public.subagent_account_movements, public.cash_movements to authenticated;
grant select, update on public.cash_accounts to authenticated;
grant select on public.profiles, public.daily_settlements, public.settlement_payments,
  public.cash_closures to authenticated;
grant select, insert on public.audit_logs to authenticated;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.profiles(id,email,full_name,role) values
 ('00000000-0000-4000-8000-000000000001','one@example.invalid','Owner','owner_admin'),
 ('00000000-0000-4000-8000-000000000002','two@example.invalid','Operator','cash_operator');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare
  d date := date '2026-07-30';
  agent uuid;
  day_id uuid;
  cash uuid;
  bank uuid;
  k uuid := gen_random_uuid();
  full_id uuid := gen_random_uuid();
begin
  select id into strict cash from public.cash_accounts where type='cash';
  select id into strict bank from public.cash_accounts where type='bank';
  insert into public.business_days(date,is_working_day) values(d,true) returning id into day_id;
  insert into public.subagents(name,machine_code,commission_percentage)
    values('Prueba','643-TEST',0) returning id into agent;
  insert into public.subagent_account_movements(subagent_id,business_day_id,type,direction,amount)
    values(agent,day_id,'prize_credit','credit',100.25);
  insert into public.cash_movements(business_day_id,cash_account_id,type,direction,amount,note)
    values(day_id,cash,'adjustment','in',50,'Saldo inicial'),(day_id,bank,'adjustment','in',90,'Saldo inicial');

  begin
    perform public.pay_subagent_credit(k,d,agent,50.01,cash);
    raise exception 'Insufficient funds accepted';
  exception when sqlstate 'P1002' then null; end;
  begin
    perform public.pay_subagent_credit(k,d,agent,0.001,cash);
    raise exception 'Fractional cents accepted';
  exception when invalid_parameter_value then null; end;
  perform public.pay_subagent_credit(k,d,agent,30.11,cash,'Parcial');
  set constraints all immediate;
  set constraints all deferred;
  assert (select balance=-70.14 from public.get_subagent_account_summary(agent));
  assert (select cash_balance=19.89 and bank_balance=90 and operating_profit=0 from public.get_cash_summary());
  begin
    perform public.pay_subagent_credit(k,d,agent,10,cash);
    raise exception 'Duplicate accepted';
  exception when unique_violation then null; end;
  begin
    perform public.pay_subagent_credit(full_id,d,agent,70.15,bank);
    raise exception 'Excess payout accepted';
  exception when sqlstate 'P1001' then null; end;
  begin
    perform public.void_manual_cash_movement(
      (select related_cash_movement_id from public.subagent_account_movements where id=k),'Prueba');
    set constraints all immediate;
    raise exception 'Unpaired reversal accepted';
  exception when check_violation then null; end;

  update public.business_days set status='closed' where id=day_id;
  begin
    perform public.pay_subagent_credit(full_id,d,agent,10,bank);
    raise exception 'Closed day accepted';
  exception when sqlstate '55000' then null; end;
  update public.business_days set status='open' where id=day_id;

  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  perform public.pay_subagent_credit(full_id,d,agent,70.14,bank);
  set constraints all immediate;
  set constraints all deferred;
  assert (select balance=0 from public.get_subagent_account_summary(agent));
  assert (select total_available=39.75 and total_expense=0 and total_income=0 from public.get_daily_report(d));
  assert (select cash_balance=19.89 and bank_balance=19.86 and operating_expense=0 from public.get_cash_summary());
  begin
    perform public.pay_subagent_credit(gen_random_uuid(),d,agent,0.01,bank);
    raise exception 'Payout without credit accepted';
  exception when sqlstate 'P1001' then null; end;
  perform public.void_subagent_account_movement(full_id,'Error');
  perform public.void_subagent_account_movement(k,'Error');
  set constraints all immediate;
  assert (select balance=-100.25 from public.get_subagent_account_summary(agent));
  assert (select cash_balance=50 and bank_balance=90 from public.get_cash_summary());
end; $$;
rollback;
