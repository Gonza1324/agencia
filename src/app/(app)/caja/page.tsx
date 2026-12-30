import { DayPanel } from "@/features/daily-closure/day-panel";
import { Pager } from "@/components/ui/history";
import { formatDateKey } from "@/lib/formatters";
import Link from "next/link";
import { ArrowDown, ArrowUp, Landmark, Wallet } from "lucide-react";
import { CashMovementDialog } from "@/features/cash/cash-movement-dialog";
import { getArgentinaDateKey } from "@/lib/operational-days";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { MetricCard } from "@/components/ui/metric-card";
import { getCashPageData, getCashBalances } from "@/features/cash/queries";
import { formatDateTime, formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const typeLabels: Record<string, string> = {
  credit_payout: "Pago de saldo a favor",
  income: "Ingreso",
  expense: "Egreso",
  withdrawal: "Retiro",
  adjustment: "Ajuste",
  transfer: "Transferencia",
};

export default async function CashPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const view =
    params.view === "arqueo" || params.view === "cierre"
      ? params.view
      : "movimientos";
  const data = view === "movimientos" ? await getCashPageData(params) : null;
  const { summary, owner, accounts, categories } =
    data ?? (await getCashBalances());
  const date = params.date ? "&date=" + encodeURIComponent(params.date) : "";

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="mt-1 text-2xl font-semibold">Caja</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Saldos actuales, incluidos los ajustes por arqueo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {owner && (
            <Link
              href="/configuracion/categorias-caja"
              className={cn(buttonVariants({ variant: "secondary" }))}
            >
              Categorías
            </Link>
          )}
          <CashMovementDialog
            accounts={accounts}
            categories={categories}
            today={getArgentinaDateKey()}
          />
        </div>
      </header>

      <section
        className={
          view === "movimientos"
            ? "grid gap-4 md:grid-cols-2 xl:grid-cols-4"
            : "hidden lg:grid lg:grid-cols-2 xl:grid-cols-4 gap-4"
        }
      >
        <MetricCard
          icon={Wallet}
          label="Efectivo"
          value={formatMoney(Number(summary?.cash_balance ?? 0))}
          helper="Caja física disponible"
        />
        <MetricCard
          icon={Landmark}
          label="Banco"
          value={formatMoney(Number(summary?.bank_balance ?? 0))}
          helper="Saldo bancario registrado"
        />
        <MetricCard
          icon={Wallet}
          label="Total disponible"
          value={formatMoney(Number(summary?.total_balance ?? 0))}
          helper="Efectivo más banco"
        />
        <MetricCard
          icon={ArrowUp}
          label="Ganancia operativa"
          value={formatMoney(Number(summary?.operating_profit ?? 0))}
          helper="Ingresos menos egresos"
        />
      </section>

      <nav
        className="tabs max-sm:gap-1 max-sm:justify-between max-sm:[&>a]:text-xs"
        aria-label="Secciones de caja"
      >
        <Link
          href={
            date ? "/caja?date=" + encodeURIComponent(params.date) : "/caja"
          }
          aria-current={view === "movimientos" ? "page" : undefined}
        >
          Movimientos
        </Link>
        <Link
          href={"/caja?view=arqueo" + date}
          aria-current={view === "arqueo" ? "page" : undefined}
        >
          Arqueos
        </Link>
        <Link
          href={"/caja?view=cierre" + date}
          aria-current={view === "cierre" ? "page" : undefined}
        >
          Cierre de jornada
        </Link>
      </nav>
      {data ? (
        <Movements data={data} params={params} />
      ) : (
        <DayPanel params={params} />
      )}
    </div>
  );
}

function Movements({
  data,
  params,
}: {
  data: Awaited<ReturnType<typeof getCashPageData>>;
  params: Record<string, string>;
}) {
  const { movements, page, total, accounts } = data;
  return (
    <section className="rounded-lg border bg-card">
      <div className="border-b px-5 py-4">
        <h2 className="font-semibold">Movimientos</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Rendiciones, gastos, arqueos y movimientos manuales.
        </p>
      </div>
      <form className="filters p-4">
        <label>
          Fecha de caja
          <input
            type="date"
            className="field"
            name="date"
            defaultValue={params.date}
          />
        </label>
        <label>
          Cuenta
          <select
            name="account"
            className="field"
            defaultValue={params.account}
          >
            <option value="">Todas</option>
            {accounts.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tipo
          <select className="field" name="type" defaultValue={params.type}>
            <option value="">Todos</option>
            {Object.entries(typeLabels).map(([key, v]) => (
              <option key={key} value={key}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Origen
          <select name="origin" defaultValue={params.origin} className="field">
            <option value="">Todos</option>
            <option value="settlements">Rendiciones vigentes</option>
            <option value="expenses">Gastos</option>
            <option value="manual">Manual</option>
            <option value="counts">Arqueos</option>
          </select>
        </label>
        <button className={buttonVariants()}>Filtrar</button>
        <Link href="/caja">Limpiar</Link>
      </form>
      <Pager
        page={page}
        total={total}
        base={"/caja?" + new URLSearchParams(params)}
      />
      {movements.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted text-left text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-medium">Fecha</th>
                <th className="px-5 py-3 font-medium">Cuenta</th>
                <th className="px-5 py-3 font-medium">Tipo</th>
                <th className="px-5 py-3 font-medium">Categoría</th>
                <th className="px-5 py-3 font-medium">Descripción</th>
                <th className="px-5 py-3 text-right font-medium">Importe</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((movement) => (
                <tr
                  key={movement.id}
                  className={cn("border-t", movement.voided_at && "opacity-50")}
                >
                  <td data-label="Fecha" className="px-5 py-4">
                    Caja: {formatDateKey(movement.business_day.date)}
                    <small className="block">
                      Registro: {formatDateTime(movement.created_at)}
                    </small>
                    {movement.settlement && (
                      <Link
                        className="underline"
                        href={"/rendiciones/" + movement.related_settlement_id}
                      >
                        Cierre{" "}
                        {formatDateKey(movement.settlement.settlement_date)}
                      </Link>
                    )}
                    {movement.unit && (
                      <Link
                        className="underline"
                        href={
                          "/maquinolas/cierres/" +
                          movement.related_maquinola_settlement_id
                        }
                      >
                        Maquinola {formatDateKey(movement.unit.settlement_date)}
                      </Link>
                    )}
                  </td>
                  <td data-label="Cuenta" className="px-5 py-4">
                    {movement.account.name}
                  </td>
                  <td data-label="Tipo" className="px-5 py-4">
                    <Badge
                      variant={
                        movement.voided_at
                          ? "muted"
                          : movement.direction === "in"
                            ? "success"
                            : "danger"
                      }
                    >
                      {movement.voided_at
                        ? "Anulado"
                        : movement.cash_count_id
                          ? "Arqueo"
                          : typeLabels[movement.type]}
                    </Badge>
                  </td>
                  <td data-label="Categoría" className="px-5 py-4">
                    {movement.category?.name ?? "—"}
                  </td>
                  <td data-label="Descripción" className="px-5 py-4">
                    {movement.settlement?.subagent
                      ? `${movement.settlement.subagent.name} · ${movement.settlement.subagent.machine_code}`
                      : (movement.description ?? movement.owner_name ?? "—")}
                  </td>
                  <td
                    data-label="Importe"
                    className={cn(
                      "px-5 py-4 text-right font-semibold",
                      movement.direction === "in"
                        ? "text-emerald-700"
                        : "text-red-700",
                    )}
                  >
                    <span className="inline-flex items-center gap-1">
                      {movement.direction === "in" ? (
                        <ArrowUp className="h-3 w-3" />
                      ) : (
                        <ArrowDown className="h-3 w-3" />
                      )}
                      {formatMoney(Number(movement.amount))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-6 py-14 text-center">
          <Wallet className="mx-auto h-9 w-9 text-muted-foreground" />
          <h2 className="mt-3 font-semibold">
            No hay movimientos para este filtro
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Las rendiciones y operaciones manuales aparecerán acá.
          </p>
        </div>
      )}
    </section>
  );
}

export const metadata = { title: "Caja" };
