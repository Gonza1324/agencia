-- A payout is a debit in the subagent ledger and an outflow, not an expense.
alter table public.cash_movements add constraint payout_cash_shape check (
  type <> 'credit_payout' or (direction = 'out' and related_subagent_account_movement_id is not null
    and transfer_group_id is null and category_id is null and cash_count_id is null
    and related_settlement_id is null and related_maquinola_settlement_id is null
    and related_expense_obligation_id is null)
);
alter table public.subagent_account_movements add constraint payout_ledger_shape check (
  type <> 'credit_payout' or (direction = 'debit' and related_settlement_id is null
    and related_maquinola_settlement_id is null)
);
create unique index payout_cash_once on public.cash_movements(related_subagent_account_movement_id)
  where type = 'credit_payout';

create function public.pay_subagent_credit(
  p_id uuid, p_business_date date, p_subagent_id uuid, p_amount numeric,
  p_cash_account_id uuid, p_notes text default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  agent_name text;
  day_id uuid;
  cash_id uuid;
  available numeric;
begin
  if actor is null or not public.can_operate() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_id is null or p_amount is null or p_amount <= 0 or p_amount >= 1e12
    or round(p_amount,2) <> p_amount or p_business_date is null
    or p_business_date > (now() at time zone 'America/Argentina/Buenos_Aires')::date
    or extract(isodow from p_business_date) = 7 then
    raise exception 'Fecha o importe inválido' using errcode = '22023';
  end if;

  select name into strict agent_name from public.subagents where id=p_subagent_id for update;
  if exists(select 1 from public.subagent_account_movements where id=p_id) then
    raise exception 'Pago ya registrado' using errcode = '23505';
  end if;
  -- Operators can read but cannot update cash_accounts. Serialize all payouts
  -- on this account, and take the usual cash row lock where RLS permits it.
  perform pg_advisory_xact_lock(hashtextextended(p_cash_account_id::text, 0));
  perform id from public.cash_accounts where id=p_cash_account_id for update;
  if not exists(select 1 from public.cash_accounts where id=p_cash_account_id and status='active') then
    raise exception 'Cuenta inactiva' using errcode = 'P0002';
  end if;

  insert into public.business_days(date,is_working_day,opened_at,opened_by)
    values(p_business_date,true,now(),actor) on conflict(date) do nothing;
  select id into day_id from public.business_days
    where date=p_business_date and status <> 'closed' and is_working_day for update;
  if not found then
    raise exception 'El día operativo está cerrado' using errcode = '55000';
  end if;
  select -balance into strict available from public.get_subagent_account_summary(p_subagent_id);
  if p_amount > available then
    raise exception 'El pago supera el saldo a favor' using errcode = 'P1001';
  end if;
  select coalesce(sum(case direction when 'in' then amount else -amount end),0)
    into available from public.cash_movements
    where cash_account_id=p_cash_account_id and voided_at is null;
  if p_amount > available then
    raise exception 'Fondos insuficientes' using errcode = 'P1002';
  end if;

  insert into public.subagent_account_movements
    (id,subagent_id,business_day_id,type,direction,amount,notes,created_by)
    values(p_id,p_subagent_id,day_id,'credit_payout','debit',p_amount,nullif(trim(p_notes),''),actor);
  insert into public.cash_movements
    (business_day_id,cash_account_id,type,direction,amount,description,note,
     related_subagent_account_movement_id,created_by,updated_by)
    values(day_id,p_cash_account_id,'credit_payout','out',p_amount,
      'Pago de saldo a favor · ' || agent_name,nullif(trim(p_notes),''),p_id,actor,actor)
    returning id into cash_id;
  update public.subagent_account_movements set related_cash_movement_id=cash_id where id=p_id;
  insert into public.audit_logs(user_id,entity_type,entity_id,action,new_values)
    select actor,'subagent_account_movement',p_id,'pay_subagent_credit',to_jsonb(m)
    from public.subagent_account_movements m where m.id=p_id;
  return p_id;
end;
$$;
revoke all on function public.pay_subagent_credit(uuid,date,uuid,numeric,uuid,text) from public,anon;
grant execute on function public.pay_subagent_credit(uuid,date,uuid,numeric,uuid,text) to authenticated;

-- Both sides must be present and agree at commit, including after a void.
create function public.check_credit_payout_pair() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  ledger_id uuid;
begin
  if tg_table_name='cash_movements' then
    ledger_id := new.related_subagent_account_movement_id;
  else
    ledger_id := new.id;
  end if;
  if not exists (
    select 1 from public.subagent_account_movements m
    join public.cash_movements c on c.id=m.related_cash_movement_id
      and c.related_subagent_account_movement_id=m.id
    where m.id=ledger_id and c.type='credit_payout' and m.type='credit_payout'
      and m.business_day_id=c.business_day_id and m.amount=c.amount
      and m.voided_at is not distinct from c.voided_at
  ) then
    raise exception 'Anulá el pago desde la cuenta corriente' using errcode='23514';
  end if;
  return null;
end;
$$;
revoke all on function public.check_credit_payout_pair() from public,anon,authenticated;
create constraint trigger payout_ledger_pair after insert or update on public.subagent_account_movements
  deferrable initially deferred for each row when (new.type='credit_payout')
  execute function public.check_credit_payout_pair();
create constraint trigger payout_cash_pair after insert or update on public.cash_movements
  deferrable initially deferred for each row when (new.type='credit_payout')
  execute function public.check_credit_payout_pair();

-- A reversal restores the original credit; retain the adjustment guard for other debits.
do $$
declare
  original text := pg_get_functiondef('public.void_subagent_account_movement(uuid,text)'::regprocedure);
  revised text;
begin
  revised := replace(original, 'if selected_movement.direction = ''debit''',
    'if selected_movement.type <> ''credit_payout'' and selected_movement.direction = ''debit''');
  if revised = original then raise exception 'Unexpected ledger reversal function'; end if;
  execute revised;
end;
$$;
