-- Run only on a local database, on an operating day. All fixtures roll back.
begin;
grant select, insert, update on public.expense_obligations, public.business_days, public.cash_movements to authenticated;
grant select, update on public.cash_accounts to authenticated;
grant select on public.cash_categories, public.profiles, public.daily_settlements,
  public.subagent_account_movements, public.subagents to authenticated;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000033');
insert into public.profiles(id,email,full_name,role)
  values('00000000-0000-4000-8000-000000000033','qa@example.invalid','Caja','cash_operator');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000033';
do $$
declare
  d date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  cash uuid;
  bank uuid;
  category uuid;
  bill uuid;
  day_id uuid;
begin
  select id into strict cash from public.cash_accounts where type='cash';
  select id into strict bank from public.cash_accounts where type='bank';
  select id into category from public.cash_categories where type='expense' limit 1;
  day_id := public.get_writable_current_business_day();
  insert into public.cash_movements(business_day_id,cash_account_id,type,direction,amount,note)
    values(day_id,cash,'adjustment','in',100,'Inicial'),(day_id,bank,'adjustment','in',80,'Inicial');
  bill := public.create_expense_obligation('Mixto',category,100.05,d,1::smallint);
  begin
    perform public.pay_expense_by_method(bill,d,10,90.05,cash,bank);
    raise exception 'Insufficient bank funds accepted';
  exception when sqlstate 'P2006' then null; end;
  begin
    perform public.pay_expense_by_method(bill,d,100.05,0,cash,null);
    raise exception 'Insufficient cash accepted';
  exception when sqlstate 'P2005' then null; end;
  begin
    perform public.pay_expense_by_method(bill,d,55,45,cash,bank);
    raise exception 'Wrong sum accepted';
  exception when sqlstate 'P2003' then null; end;
  begin
    perform public.pay_expense_by_method(bill,d,55,45.05,bank,cash);
    raise exception 'Swapped accounts accepted';
  exception when sqlstate 'P2004' then null; end;
  assert not exists(select 1 from public.cash_movements where related_expense_obligation_id=bill);
  assert (select status='pending' from public.expense_obligations where id=bill);
  perform public.pay_expense_by_method(bill,d,55.01,45.04,cash,bank);
  begin
    perform public.pay_expense_by_method(bill,d,55.01,45.04,cash,bank);
    raise exception 'Duplicate accepted';
  exception when sqlstate 'P2002' then null; end;
  assert (select count(*)=2 and sum(amount)=100.05 from public.cash_movements where related_expense_obligation_id=bill);
  assert (select count(*)=1 from public.expense_obligations where description='Mixto' and status='pending');
  assert (select cash_balance=44.99 and bank_balance=34.96 and operating_expense=100.05 from public.get_cash_summary());
  bill := public.create_expense_obligation('Solo efectivo',category,44.99,d);
  perform public.pay_expense_by_method(bill,d,44.99,0,cash);
  bill := public.create_expense_obligation('Solo banco',category,34.96,d);
  update public.business_days set status='closed' where id=day_id;
  begin
    perform public.pay_expense_by_method(bill,d,0,34.96,null,bank);
    raise exception 'Closed day accepted';
  exception when sqlstate '55000' then null; end;
  update public.business_days set status='open' where id=day_id;
  perform public.pay_expense_by_method(bill,d,0,34.96,null,bank);
  assert (select cash_balance=0 and bank_balance=0 and operating_expense=180 from public.get_cash_summary());
end;
$$;
rollback;
