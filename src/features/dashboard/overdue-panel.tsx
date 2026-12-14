import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronDown,
  Settings2,
} from "lucide-react";
import { MissingDates } from "@/components/ui/history";
import { formatDateKey, formatMoney } from "@/lib/formatters";
import type { getDailyDashboard } from "./queries";

type Dashboard = Pick<
  Awaited<ReturnType<typeof getDailyDashboard>>,
  "alertRows" | "maquinolaRows" | "alertPreferences" | "alertStart"
>;

type Alert = {
  id: string;
  name: string;
  code: string;
  dates: string[];
  last: string | null;
  balance?: number;
  href: string;
  detail: string;
};

const previewSize = 5;
const columns =
  "grid grid-cols-[minmax(0,1fr)_max-content_1rem] items-center gap-x-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_1rem] sm:gap-x-3";
const chevron =
  "size-4 text-muted-foreground transition-transform group-open:rotate-180";

function AlertRow({ row }: { row: Alert }) {
  const count = row.dates.length;
  const first = row.dates.reduce((a, b) => (a < b ? a : b));
  return (
    <details className="group border-t border-slate-200 open:bg-slate-50">
      <summary
        className={
          columns +
          " min-h-14 list-none rounded-md py-2 text-sm transition-colors hover:bg-slate-50 [&::-webkit-details-marker]:hidden"
        }
      >
        <span>
          <span className="block font-semibold">{row.name}</span>
          <span className="block text-xs text-muted-foreground">
            {row.code}
            <span className="sm:hidden"> · Desde {formatDateKey(first)}</span>
          </span>
        </span>
        <span className="hidden text-slate-600 sm:block">
          <span className="sr-only">Desde </span>
          <time dateTime={first}>{formatDateKey(first)}</time>
        </span>
        <span
          className={
            "justify-self-end rounded-md px-2 py-1 text-xs font-semibold " +
            (count >= 3
              ? "bg-red-100 text-red-900"
              : count === 2
                ? "bg-amber-100 text-amber-900"
                : "bg-slate-100 text-slate-700")
          }
        >
          {count} {count === 1 ? "cierre" : "cierres"}
          <span className="sr-only">
            {" "}
            {count === 1 ? "faltante" : "faltantes"}
          </span>
        </span>
        <ChevronDown aria-hidden className={chevron} />
      </summary>
      <div className="px-2 pb-3 text-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 text-muted-foreground">
          <span>
            {row.last
              ? "Último cierre: " + formatDateKey(row.last)
              : "Sin cierre previo"}
          </span>
          {row.balance != null && (
            <span>Saldo: {formatMoney(row.balance)}</span>
          )}
          <Link
            href={row.detail}
            prefetch={false}
            className="inline-flex min-h-11 items-center gap-1 font-medium text-primary hover:underline"
          >
            Ver ficha <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        </div>
        <MissingDates preview={3} dates={row.dates} href={row.href} />
      </div>
    </details>
  );
}

function AlertList({
  label,
  href,
  rows,
  enabled,
  rule,
}: {
  label: string;
  href: string;
  rows: Alert[];
  enabled: boolean;
  rule: string;
}) {
  const more = rows.length - previewSize;
  const render = (row: Alert) => <AlertRow key={row.id} row={row} />;
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-x-2 pb-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            {label}
            {enabled && (
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs">
                {rows.length}
                <span className="sr-only"> con alerta</span>
              </span>
            )}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {enabled ? rule : "Alertas desactivadas"}
          </p>
        </div>
        <Link
          href={href}
          aria-label={"Ver faltantes de " + label}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Ver faltantes <ArrowUpRight aria-hidden className="size-4" />
        </Link>
      </div>

      {rows.length > 0 ? (
        <>
          <div
            aria-hidden
            className={
              columns + " mb-2 text-xs font-medium text-muted-foreground"
            }
          >
            <span>Subagente</span>
            <span className="hidden sm:inline">Desde</span>
            <span className="text-right">Faltan</span>
          </div>
          {rows.slice(0, previewSize).map(render)}
          {more > 0 && (
            <details className="group/more border-t border-slate-200">
              <summary className="flex list-none items-center justify-center gap-1 text-sm font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
                <span className="group-open/more:hidden">
                  Ver {more} {more === 1 ? "alerta más" : "alertas más"}
                </span>
                <span className="hidden group-open/more:inline">Ver menos</span>
                <ChevronDown
                  aria-hidden
                  className="size-4 group-open/more:rotate-180"
                />
              </summary>
              {rows.slice(previewSize).map(render)}
            </details>
          )}
        </>
      ) : (
        enabled && (
          <p className="flex items-center gap-2 border-t py-4 text-sm text-primary">
            <Check aria-hidden className="size-4" />
            Sin atrasos para este plazo
          </p>
        )
      )}
    </section>
  );
}

export function OverduePanel({ dashboard }: { dashboard: Dashboard }) {
  const {
    alertRows,
    maquinolaRows,
    alertPreferences: pref,
    alertStart,
  } = dashboard;
  const days = pref.overdue_min_days;
  const units = maquinolaRows.filter(
    (r) => r.overdue_alerts_enabled && r.delay_days >= r.overdue_min_days,
  );
  return (
    <section
      aria-labelledby="overdue-title"
      className="rounded-xl border bg-card"
    >
      <header className="flex items-center justify-between gap-2 rounded-t-xl border-b bg-slate-50 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <CalendarClock
            aria-hidden
            className="hidden size-5 shrink-0 text-slate-600 sm:block"
          />
          <h2
            id="overdue-title"
            className="text-lg font-semibold leading-tight"
          >
            Seguimiento de atrasos
          </h2>
        </div>
        <Link
          href="/configuracion/usuarios"
          className="inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-muted hover:text-foreground sm:w-auto sm:px-2"
        >
          <Settings2 aria-hidden className="size-4" />
          <span className="sr-only sm:not-sr-only">Configurar alertas</span>
        </Link>
      </header>
      <div className="grid divide-y xl:grid-cols-2 xl:divide-x xl:divide-y-0 [&>section]:p-4 sm:[&>section]:p-5">
        <AlertList
          label="Máquinas"
          href={"/rendiciones?view=faltantes&from=" + alertStart}
          rule={
            "Desde " +
            days +
            (days === 1 ? " día operativo" : " días operativos")
          }
          enabled={pref.overdue_alerts_enabled}
          rows={alertRows.map((r) => ({
            id: r.subagent_id,
            name: r.subagent_name,
            code: r.machine_code,
            dates: r.missing_dates,
            last: r.last_settlement_date,
            balance: r.known_balance,
            href: "/rendiciones/nueva?subagent=" + r.subagent_id,
            detail: "/subagentes/" + r.subagent_id,
          }))}
        />
        <AlertList
          label="Maquinolas"
          href={"/maquinolas?view=faltantes&from=" + alertStart}
          rule="Plazo por subagente"
          enabled={maquinolaRows.some((r) => r.overdue_alerts_enabled)}
          rows={units.map((r) => ({
            id: r.maquinola_id,
            name: r.subagent_name,
            code: String(r.maquinola_number),
            dates: r.missing_dates,
            last: r.last_settlement_date,
            href: "/maquinolas/cierres/nuevo?maquinola=" + r.maquinola_id,
            detail: "/maquinolas/" + r.maquinola_id,
          }))}
        />
      </div>
      <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
        Últimos {pref.overdue_lookback_days} días · Un cierre faltante no genera
        deuda.
      </p>
    </section>
  );
}
