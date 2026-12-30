-- One obligation, one or two outflows. Keep the original payment reference
-- for older clients; related_expense_obligation_id links the complete split.
create function public.pay_expense_by_method(
  p_obligation_id uuid, p_business_date date,
  p_cash_amount numeric, p_bank_amount numeric,
  p_cash_account_id uuid default null, p_bank_account_id uuid default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  bill public.expense_obligations;
  part record;
  available numeric;
  day_id uuid;
  first_movement uuid;
  movement uuid;
begin
  if actor is null or not public.can_operate() then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  if p_business_date is distinct from (now() at time zone 'America/Argentina/Buenos_Aires')::date
    or extract(isodow from p_business_date)=7 then
    raise exception 'Fecha no operativa' using errcode='P2001';
  end if;
  select * into bill from public.expense_obligations where id=p_obligation_id for update;
  if not found or bill.status <> 'pending' then
    raise exception 'La obligación ya no está pendiente' using errcode='P2002';
  end if;
  if p_cash_amount is null or p_bank_amount is null or p_cash_amount < 0 or p_bank_amount < 0
    or p_cash_amount <> round(p_cash_amount,2) or p_bank_amount <> round(p_bank_amount,2)
    or p_cash_amount + p_bank_amount <> bill.amount
    or (p_cash_account_id is not null) <> (p_cash_amount > 0)
    or (p_bank_account_id is not null) <> (p_bank_amount > 0) then
    raise exception 'Los importes no coinciden con la obligación' using errcode='P2003';
  end if;

  -- Lock in a consistent order, including for operators with read-only
  -- access to account definitions. Match the locks used for credit payouts.
  for part in select id from public.cash_accounts
    where id in (p_cash_account_id,p_bank_account_id) order by id
  loop
    perform pg_advisory_xact_lock(hashtextextended(part.id::text,0));
  end loop;
  perform id from public.cash_accounts where id in (p_cash_account_id,p_bank_account_id)
    order by id for update;
  day_id := public.get_writable_current_business_day();

  for part in select * from (values
      (p_cash_account_id, p_cash_amount, 'cash'::public.cash_account_type),
      (p_bank_account_id, p_bank_amount, 'bank'::public.cash_account_type)
    ) as parts(account_id, amount, kind) where amount > 0 order by kind='bank'
  loop
    if not exists(select 1 from public.cash_accounts
      where id=part.account_id and type=part.kind and status='active') then
      raise exception 'Cuenta de pago inválida' using errcode='P2004';
    end if;
    select coalesce(sum(case direction when 'in' then amount else -amount end),0)
      into available from public.cash_movements
      where cash_account_id=part.account_id and voided_at is null;
    if available < part.amount then
      raise exception 'Saldo insuficiente' using errcode=case when part.kind='cash' then 'P2005' else 'P2006' end;
    end if;
    insert into public.cash_movements(
      business_day_id,cash_account_id,type,direction,category_id,amount,description,
      note,related_expense_obligation_id,created_by,updated_by
    ) values (
      day_id,part.account_id,'expense','out',bill.category_id,part.amount,bill.description,
      bill.notes,bill.id,actor,actor
    ) returning id into movement;
    first_movement := coalesce(first_movement,movement);
  end loop;

  update public.expense_obligations set status='paid', paid_business_date=p_business_date,
    paid_cash_account_id=coalesce(p_cash_account_id,p_bank_account_id),
    paid_cash_movement_id=first_movement, paid_at=now(), paid_by=actor, updated_by=actor
    where id=bill.id;
  if bill.recurrence_months is not null then
    insert into public.expense_obligations(
      description,category_id,amount,due_date,recurrence_months,notes,created_by,updated_by
    ) values (
      bill.description,bill.category_id,bill.amount,
      (bill.due_date + make_interval(months => bill.recurrence_months))::date,
      bill.recurrence_months,bill.notes,actor,actor
    );
  end if;
  return first_movement;
end;
$$;

revoke all on function public.pay_expense_by_method(uuid,date,numeric,numeric,uuid,uuid) from public,anon;
grant execute on function public.pay_expense_by_method(uuid,date,numeric,numeric,uuid,uuid) to authenticated;
