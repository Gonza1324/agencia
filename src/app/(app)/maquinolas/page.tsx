import { getArgentinaDateKey } from "@/lib/operational-days";
import {
  normalizeSettlementHistoryFilters,
  shiftDateKey,
} from "@/features/settlements/history";
import { MissingDates, Pager } from "@/components/ui/history";
import { getUnitGaps } from "@/features/maquinolas/queries";
import Link from "next/link";
import { Plus, ReceiptText } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  getMaquinolas,
  getMaquinolaSettlements,
} from "@/features/maquinolas/queries";
import { formatDateKey, formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export default async function MaquinolasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const today = getArgentinaDateKey();
  const f = normalizeSettlementHistoryFilters(params, today);
  const view = ["historial", "unidades"].includes(params.view)
    ? params.view
    : "faltantes";
  const status = ["voided", "active"].includes(params.status)
    ? params.status
    : "all";
  const maquinolas = await getMaquinolas();
  const search = params.q?.trim().toLocaleLowerCase("es-AR") ?? "";
  const filtered = maquinolas.filter(
    (item) =>
      !search ||
      item.number.toLocaleLowerCase("es-AR").includes(search) ||
      item.subagent.name.toLocaleLowerCase("es-AR").includes(search),
  );
  const ids = filtered.map((m) => m.id);
  const gaps = (
    await getUnitGaps(f.from, f.to === today ? today : shiftDateKey(f.to, 1))
  )
    .filter((m) => m.delay_days && ids.includes(m.maquinola_id))
    .sort((a, b) => b.delay_days - a.delay_days);
  const query = new URLSearchParams({
    from: f.from,
    to: f.to,
    status,
    q: search,
  });
  const base = "/maquinolas?" + query;
  const history =
    view === "historial" && filtered.length
      ? await getMaquinolaSettlements(
          f.page,
          search ? ids : undefined,
          f.from,
          f.to,
          status,
        )
      : null;
  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="mt-1 text-2xl font-semibold">Maquinolas</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Asignación, cierres sin comisión y seguimiento diario.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/maquinolas/cierres/nuevo"
            prefetch={false}
            className={cn(buttonVariants(), "self-start")}
          >
            <ReceiptText className="h-4 w-4" />
            Nuevo cierre
          </Link>
          <Link
            href="/maquinolas/nueva"
            prefetch={false}
            className={cn(
              buttonVariants({ variant: "secondary" }),
              "self-start",
            )}
          >
            <Plus className="h-4 w-4" />
            Nueva Maquinola
          </Link>
        </div>
      </header>

      <nav className="tabs">
        {["faltantes", "historial", "unidades"].map((v) => (
          <Link
            key={v}
            className="capitalize"
            aria-current={v === view ? "page" : undefined}
            href={base + "&view=" + v}
          >
            {v}
            {v === "faltantes" ? " (" + gaps.length + ")" : ""}
          </Link>
        ))}
      </nav>
      <section className="panel">
        <form className="filters">
          <input type="hidden" name="view" value={view} />
          <label>
            Número o subagente
            <input className="field" name="q" defaultValue={params.q} />
          </label>
          {view !== "unidades" && (
            <>
              <label>
                Desde
                <input
                  className="field"
                  type="date"
                  name="from"
                  max={today}
                  defaultValue={f.from}
                />
              </label>
              <label>
                Hasta
                <input
                  className="field"
                  type="date"
                  name="to"
                  max={today}
                  defaultValue={f.to}
                />
              </label>
            </>
          )}
          {history && (
            <label>
              Estado
              <select className="field" name="status" defaultValue={status}>
                <option value="all">Todos</option>
                <option value="active">Vigentes</option>
                <option value="voided">Anulados</option>
              </select>
            </label>
          )}
          <button className={buttonVariants()}>Filtrar</button>
          <Link href={"/maquinolas?view=" + view}>Limpiar</Link>
        </form>
        {view === "unidades" ? (
          <>
            <p className="mt-4">
              {filtered.filter((m) => m.status === "active").length} activas
            </p>
            {filtered.length ? (
              <div className="divide-y">
                {filtered.map((item) => (
                  <Link
                    key={item.id}
                    href={`/maquinolas/${item.id}`}
                    prefetch={false}
                    className="flex flex-col gap-2 p-4 hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold">Maquinola {item.number}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {item.subagent.name} · Máquina{" "}
                        {item.subagent.machine_code}
                      </p>
                    </div>
                    <Badge
                      variant={item.status === "active" ? "success" : "muted"}
                    >
                      {item.status === "active" ? "Activa" : "Inactiva"}
                    </Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="p-8 text-center text-sm text-muted-foreground">
                No hay Maquinolas para mostrar.
              </p>
            )}
          </>
        ) : view === "historial" ? (
          history ? (
            <>
              <p className="ledger">
                {history.summary.active_count} vigentes ·{" "}
                {history.summary.void_count} anulados
                <b>Total vigente: {formatMoney(history.summary.received)}</b>
              </p>
              {history.items.map((m) => (
                <Link
                  key={m.id}
                  className="ledger hover:underline"
                  href={
                    "/maquinolas/cierres/" +
                    m.id +
                    "?filters=" +
                    encodeURIComponent(query + "&view=historial&page=" + f.page)
                  }
                >
                  <span>
                    {formatDateKey(m.settlement_date)} · {m.maquinola.number} ·{" "}
                    {m.subagent.name}
                  </span>
                  <b>
                    {m.status === "voided"
                      ? "Anulado"
                      : m.status === "settled_with_debt"
                        ? "Con deuda"
                        : "Rendido"}{" "}
                    · {formatMoney(m.received_amount)}
                  </b>
                </Link>
              ))}
              <Pager
                page={f.page}
                total={history.total}
                base={base + "&view=historial"}
              />
            </>
          ) : (
            <p>Sin resultados.</p>
          )
        ) : gaps.length ? (
          gaps.map((g) => (
            <div className="ledger" key={g.maquinola_id}>
              <Link
                className="font-medium underline"
                href={"/maquinolas/" + g.maquinola_id}
              >
                {g.maquinola_number} · {g.subagent_name} · {g.delay_days}{" "}
                faltantes
              </Link>
              <MissingDates
                dates={g.missing_dates}
                href={"/maquinolas/cierres/nuevo?maquinola=" + g.maquinola_id}
              />
            </div>
          ))
        ) : (
          <p className="mt-4">Sin faltantes para este filtro.</p>
        )}
      </section>
    </div>
  );
}

export const metadata = { title: "Maquinolas" };
