

-- The trigger and the RPC must use the same snapshot, including for a rate of zero.
create or replace function public.calculate_daily_settlement_amounts()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  applied_percentage numeric(5, 2);
  net_amount numeric(14, 2);
begin
  if new.sales_amount is null then
    new.commission_percentage := null;
    new.commission_amount := null;
    new.expected_amount := null;
    new.credit_balance_amount := 0;
    new.overpayment_credit_amount := 0;
    new.debt_amount := 0;
    new.status := 'settled'::public.settlement_status;
    return new;
  end if;

  select subagent.commission_percentage
  into applied_percentage
  from public.subagents as subagent
  where subagent.id = new.subagent_id
    and subagent.status = 'active';

  if applied_percentage is null then
    raise exception 'El Subagente no existe o está inactivo'
      using errcode = '22023';
  end if;

  if nullif(current_setting('agencia.replacing', true), '') is not null then
    select coalesce(previous.commission_percentage, applied_percentage)
      into applied_percentage
    from public.daily_settlements previous
    where previous.id = current_setting('agencia.replacing')::uuid
      and previous.subagent_id = new.subagent_id
      and previous.voided_at = now() and previous.voided_by = auth.uid();
    if not found then raise exception 'Reemplazo inválido'; end if;
  end if;

  new.commission_percentage := applied_percentage;
  new.commission_amount :=
    round(new.sales_amount * applied_percentage / 100, 2);
  net_amount := round(
    new.sales_amount
      - new.commission_amount
      - coalesce(new.prizes_paid_amount, 0),
    2
  );
  if new.expected_amount is distinct from greatest(net_amount, 0) then
    raise exception 'La comisión cambió. Revisá los importes.' using errcode = '22023';
  end if;
  new.expected_amount := greatest(net_amount, 0);
  new.credit_balance_amount := greatest(-net_amount, 0);
  new.overpayment_credit_amount := greatest(
    new.received_amount - new.expected_amount,
    0
  );
  new.debt_amount := greatest(
    new.expected_amount - new.received_amount,
    0
  );
  new.status := case
    when new.debt_amount > 0
      then 'settled_with_debt'::public.settlement_status
    else 'settled'::public.settlement_status
  end;

  return new;
end;
$$;

create or replace function public.replace_daily_settlement(
  p_previous_settlement_id uuid,
  p_settlement_date date,
  p_subagent_id uuid,
  p_cash_amount numeric,
  p_bank_amount numeric,
  p_sales_amount numeric default null,
  p_commission_amount numeric default null,
  p_prizes_paid_amount numeric default null,
  p_expected_amount numeric default null,
  p_notes text default null
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  replacement_id uuid;
  previous public.daily_settlements;
begin
  if auth.uid() is null or not public.can_operate() then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  select * into strict previous from public.daily_settlements
    where id=p_previous_settlement_id and voided_at is null for update;

  -- A note correction alone must not rebook money into a different business day.
  if previous.subagent_id = p_subagent_id and previous.settlement_date = p_settlement_date
    and previous.sales_amount = p_sales_amount and previous.prizes_paid_amount = p_prizes_paid_amount
    and previous.received_amount = p_cash_amount + p_bank_amount
    and p_cash_amount = (select coalesce(sum(amount),0) from public.settlement_payments
      where settlement_id = previous.id and method='cash' and voided_at is null) then
    update public.daily_settlements set notes=nullif(trim(p_notes),''), updated_by=auth.uid()
      where id=previous.id;
    insert into public.audit_logs (user_id,entity_type,entity_id,action,new_values)
      values(auth.uid(),'daily_settlement',previous.id,'update_notes',jsonb_build_object('notes',p_notes));
    return previous.id;
  end if;
  perform public.void_daily_settlement(
    p_previous_settlement_id,
    'Reemplazada por una edición'
  );

  perform set_config('agencia.replacing',case when previous.subagent_id=p_subagent_id then previous.id::text else '' end,true);
  replacement_id := public.create_daily_settlement(
    p_settlement_date,
    p_subagent_id,
    p_cash_amount,
    p_bank_amount,
    p_sales_amount,
    p_commission_amount,
    p_prizes_paid_amount,
    p_expected_amount,
    p_notes
  );

  perform set_config('agencia.replacing','',true);
  insert into public.audit_logs (
    user_id,
    entity_type,
    entity_id,
    action,
    new_values
  )
  values (
    (select auth.uid()),
    'daily_settlement',
    replacement_id,
    'replace_settlement',
    jsonb_build_object(
      'previous_settlement_id',
      p_previous_settlement_id,
      'replacement_settlement_id',
      replacement_id
    )
  );

  return replacement_id;
end;
$$;

-- Amounts are aggregated by Postgres before any API row limit; caller RLS still applies.
create or replace function public.operational_totals(
  p_kind text, p_from date, p_to date, p_status text default 'active',
  p_ids uuid[] default null
) returns table (received numeric, debt numeric, active_count bigint, void_count bigint)
language sql stable security invoker set search_path = ''
as $$
  with records as (
    select s.received_amount amount, s.debt_amount due, s.status::text state
    from public.daily_settlements s
    where p_kind='machine' and s.settlement_date between p_from and p_to
      and (p_ids is null or s.subagent_id=any(p_ids))
    union all
    select s.received_amount, s.debt_amount, s.status::text
    from public.maquinola_settlements s
    where p_kind='unit' and s.settlement_date between p_from and p_to
      and (p_ids is null or s.maquinola_id=any(p_ids))
    union all
    select e.amount, case when e.due_date < p_to then e.amount else 0 end, 'pending'
    from public.expense_obligations e where p_kind='expenses' and e.status='pending'
    union all
    select c.amount,0,'settled' from public.cash_movements c
      join public.business_days b on b.id=c.business_day_id
    where p_kind='cash' and b.date between p_from and p_to and c.voided_at is null
      and (c.related_settlement_id is not null or c.related_maquinola_settlement_id is not null)
      and c.direction='in'
  )
  select coalesce(sum(amount) filter(where state <> 'voided'),0),
         coalesce(sum(due) filter(where state <> 'voided'),0),
         count(*) filter(where state <> 'voided'),count(*) filter(where state='voided')
  from records where p_status='all' or (p_status='active' and state <> 'voided') or state=p_status;
$$;
revoke all on function public.operational_totals(text,date,date,text,uuid[]) from public,anon;
grant execute on function public.operational_totals(text,date,date,text,uuid[]) to authenticated;
