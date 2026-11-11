drop function if exists public.get_maquinola_dashboard(date);

create function public.get_maquinola_dashboard(
  p_date date,
  p_from date
)
returns table (
  maquinola_id uuid,
  maquinola_number text,
  subagent_id uuid,
  subagent_name text,
  dashboard_status text,
  today_settlement_id uuid,
  received_today numeric,
  debt_today numeric,
  last_settlement_date date,
  delay_days integer,
  missing_dates date[],
  overdue_alerts_enabled boolean,
  overdue_min_days smallint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    maquinola.id,
    maquinola.number,
    subagent.id,
    subagent.name,
    case
      when today.status is not null then today.status::text
      when missing.value >= 3 then 'late_critical'
      when missing.value = 2 then 'late_serious'
      when missing.value = 1 then 'late'
      when extract(isodow from p_date) = 7 then 'non_working'
      else 'pending'
    end,
    today.id,
    coalesce(today.received_amount, 0),
    coalesce(today.debt_amount, 0),
    latest.settlement_date,
    missing.value,
    missing.dates,
    subagent.maquinola_overdue_alerts_enabled,
    subagent.maquinola_overdue_min_days
  from public.maquinolas as maquinola
  join public.subagents as subagent on subagent.id = maquinola.subagent_id
  left join lateral (
    select settlement.id, settlement.status, settlement.received_amount,
      settlement.debt_amount
    from public.maquinola_settlements as settlement
    where settlement.maquinola_id = maquinola.id
      and settlement.settlement_date = p_date
      and settlement.voided_at is null
    limit 1
  ) as today on true
  left join lateral (
    select settlement.settlement_date
    from public.maquinola_settlements as settlement
    where settlement.maquinola_id = maquinola.id
      and settlement.settlement_date <= p_date
      and settlement.voided_at is null
    order by settlement.settlement_date desc
    limit 1
  ) as latest on true
  cross join lateral (
    select
      count(*)::integer as value,
      coalesce(
        array_agg(expected.value::date order by expected.value desc),
        array[]::date[]
      ) as dates
    from generate_series(
      greatest(p_from, maquinola.assigned_at),
      p_date - 1,
      interval '1 day'
    ) as expected(value)
    where extract(isodow from expected.value) < 7
      and not exists (
        select 1
        from public.maquinola_settlements as settlement
        where settlement.maquinola_id = maquinola.id
          and settlement.settlement_date = expected.value::date
          and settlement.voided_at is null
      )
  ) as missing
  where maquinola.status = 'active'
    and subagent.status = 'active'
  order by
    case
      when today.status is not null then 5
      when missing.value >= 3 then 1
      when missing.value = 2 then 2
      when missing.value = 1 then 3
      else 4
    end,
    subagent.name,
    maquinola.number;
$$;

revoke all on function public.get_maquinola_dashboard(date, date)
  from public, anon;
grant execute on function public.get_maquinola_dashboard(date, date)
  to authenticated;

comment on function public.get_maquinola_dashboard(date, date) is
  'Estado diario de Maquinolas y fechas operativas faltantes dentro del período solicitado.';
