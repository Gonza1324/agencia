-- A count is an immutable observation. Only an explicit close_business_day locks the day.
create table public.cash_counts (
  id uuid primary key,
  business_day_id uuid not null references public.business_days(id),
  counted_by uuid not null references public.profiles(id),
  counted_at timestamptz not null default now(),
  expected_cash numeric(14,2) not null,
  expected_bank numeric(14,2) not null,
  counted_cash numeric(14,2) not null check (counted_cash >= 0),
  reported_bank numeric(14,2) not null check (reported_bank >= 0),
  note text check (length(note) <= 500),
  source_closure_id uuid unique references public.cash_closures(id),
  check ((expected_cash = counted_cash and expected_bank = reported_bank)
    or nullif(trim(note),'') is not null)
);
create index cash_counts_day_idx on public.cash_counts(business_day_id, counted_at desc);
create index cash_counts_user_idx on public.cash_counts(counted_by);
alter table public.cash_counts enable row level security;
revoke all on public.cash_counts from public, anon, authenticated;
grant select on public.cash_counts to authenticated;
grant insert (id, business_day_id, counted_by, expected_cash, expected_bank,
  counted_cash, reported_bank, note) on public.cash_counts to authenticated;
create policy counts_read on public.cash_counts for select to authenticated
  using ((select public.can_operate()));
create policy counts_insert on public.cash_counts for insert to authenticated
  with check ((select public.can_operate()) and counted_by = (select auth.uid())
    and source_closure_id is null
    and ((expected_cash = counted_cash and expected_bank = reported_bank)
      or (select public.is_owner_admin())));

alter table public.cash_movements add column cash_count_id uuid references public.cash_counts(id);
create unique index cash_count_account_once on public.cash_movements(cash_count_id,cash_account_id)
  where cash_count_id is not null;

-- Manual movements cannot be attached to a count or used to void its adjustments.
create function public.guard_count_adjustment() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op <> 'INSERT' and old.cash_count_id is not null then
    raise exception 'Registrá un nuevo arqueo para corregir este ajuste';
  end if;
  if tg_op <> 'DELETE' and new.cash_count_id is not null and
     (tg_op <> 'INSERT' or pg_trigger_depth() <> 2 or new.type <> 'adjustment') then
    raise exception 'Ajuste de arqueo inválido';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.guard_count_adjustment() from public, anon, authenticated;
create trigger guard_count_adjustment before insert or update or delete on public.cash_movements
  for each row execute function public.guard_count_adjustment();

-- Runs on every insert (also through the Data API). Lock the same accounts/day used
-- by cash operations and reject a stale form instead of absorbing another payment.
create function public.apply_cash_count() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  d date;
  day_status public.business_day_status;
  totals record;
  cash_id uuid;
  bank_id uuid;
  legacy boolean := new.source_closure_id is not null;
begin
  if not legacy and (not public.can_operate() or new.counted_by is distinct from auth.uid()) then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  perform id from public.cash_accounts where status='active' order by id for update;
  select date, status into strict d, day_status from public.business_days
    where id=new.business_day_id for update;
  if day_status='closed' or extract(isodow from d)=7 or
    d <> (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'Se requiere la caja abierta de hoy';
  end if;
  select * into totals from public.get_cash_summary();
  if totals.cash_balance <> new.expected_cash or totals.bank_balance <> new.expected_bank then
    raise exception 'Los saldos cambiaron' using errcode='40001';
  end if;
  if new.counted_cash <> new.expected_cash or new.reported_bank <> new.expected_bank then
    if not legacy and not public.is_owner_admin() then
      raise exception 'Solo un dueño puede ajustar los saldos' using errcode='42501';
    end if;
    select id into strict cash_id from public.cash_accounts where type='cash' and status='active';
    select id into strict bank_id from public.cash_accounts where type='bank' and status='active';
    insert into public.cash_movements (business_day_id, cash_account_id, cash_count_id, type,
      direction, amount, description, note, created_by)
    select new.business_day_id, a.account_id, new.id, 'adjustment',
      (case when a.delta>0 then 'in' else 'out' end)::public.cash_movement_direction,
      abs(a.delta), 'Ajuste por arqueo', new.note, auth.uid()
    from (values (cash_id,new.counted_cash-new.expected_cash),
                 (bank_id,new.reported_bank-new.expected_bank)) as a(account_id,delta)
    where a.delta<>0;
  end if;
  insert into public.audit_logs(user_id,entity_type,entity_id,action,new_values)
    values(auth.uid(),'cash_count',new.id,case when legacy then 'recover_cash_count' else 'record_cash_count' end,to_jsonb(new));
  return new;
end;
$$;
revoke all on function public.apply_cash_count() from public, anon, authenticated;
create trigger apply_cash_count after insert on public.cash_counts
  for each row execute function public.apply_cash_count();

create function public.record_cash_count(
  p_id uuid, p_date date, p_expected_cash numeric, p_expected_bank numeric,
  p_cash numeric, p_bank numeric, p_note text, p_confirm boolean
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  day_id uuid;
begin
  if not public.can_operate() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_date is distinct from (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'Se requiere la caja abierta de hoy';
  end if;
  if p_cash is distinct from p_expected_cash or p_bank is distinct from p_expected_bank then
    if not public.is_owner_admin() then raise exception 'Solo un dueño puede ajustar los saldos' using errcode='42501'; end if;
    if p_confirm is not true or nullif(trim(p_note),'') is null then
      raise exception 'Confirmá y explicá el ajuste';
    end if;
  end if;
  if p_cash<>round(p_cash,2) or p_bank<>round(p_bank,2) or p_cash<0 or p_bank<0
    or p_cash>=1000000000000 or p_bank>=1000000000000 then raise exception 'Importes inválidos'; end if;
  perform id from public.cash_accounts where status='active' order by id for update;
  day_id := public.get_writable_current_business_day();
  insert into public.cash_counts(id,business_day_id,counted_by,expected_cash,expected_bank,
    counted_cash,reported_bank,note)
    values(p_id,day_id,auth.uid(),p_expected_cash,p_expected_bank,p_cash,p_bank,nullif(trim(p_note),''));
  return p_id;
end;
$$;
revoke all on function public.record_cash_count(uuid,date,numeric,numeric,numeric,numeric,text,boolean)
  from public,anon;
grant execute on function public.record_cash_count(uuid,date,numeric,numeric,numeric,numeric,text,boolean)
  to authenticated;

-- Finalize the displayed balances only. A close never books another adjustment.
create function public.finish_cash_day(p_date date,p_expected_cash numeric,p_expected_bank numeric)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  result uuid;
  saved public.cash_closures;
begin
  if not public.can_operate() then raise exception 'No autorizado' using errcode='42501'; end if;
  result := public.close_business_day(p_date,p_expected_cash,p_expected_bank,'Cierre de jornada');
  select * into strict saved from public.cash_closures where id=result;
  if saved.cash_difference<>0 or saved.bank_difference<>0 then
    raise exception 'Los saldos cambiaron' using errcode='40001';
  end if;
  return result;
end;
$$;
revoke all on function public.finish_cash_day(date,numeric,numeric) from public,anon;
grant execute on function public.finish_cash_day(date,numeric,numeric) to authenticated;
