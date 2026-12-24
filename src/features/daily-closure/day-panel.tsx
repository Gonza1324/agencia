import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatMoney, formatDateKey, formatDateTime } from "@/lib/formatters";
import { getArgentinaDateKey } from "@/lib/operational-days";
import { getDailyClosureData } from "./queries";
import { CashCountForm, FinishDayForm } from "./daily-closure-form";
import { ReopenBusinessDayForm } from "./reopen-business-day-form";

export async function DayPanel({ params }: { params: Record<string, string> }) {
  const {
    businessDate: date,
    counts,
    closure,
    summary,
    owner,
  } = await getDailyClosureData(params.date);
  const today = getArgentinaDateKey();
  const sunday = new Date(date + "T12:00:00Z").getUTCDay() === 0;
  const closed = closure?.status === "closed";
  const counting = params.view === "arqueo";
  const expectedCash = Number(summary.expected_cash_amount);
  const expectedBank = Number(summary.expected_bank_amount);
  const link =
    "/caja?view=" + (counting ? "cierre" : "arqueo") + "&date=" + date;
  const snapshot = { businessDate: date, expectedCash, expectedBank };
  const requestId = crypto.randomUUID();
  const saved = counts.find((row) => row.id === params.saved);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="view" value={params.view} />
          <label className="text-sm font-medium">
            Fecha de caja
            <input
              className="field"
              type="date"
              name="date"
              key={date}
              defaultValue={date}
              max={today}
              required
            />
          </label>
          <button className={buttonVariants({ variant: "secondary" })}>
            Ver día
          </button>
          {date !== today && (
            <Link
              className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary"
              href={"/caja?view=" + params.view}
            >
              Volver a hoy
            </Link>
          )}
        </form>
        <Badge variant={closed || sunday ? "muted" : "success"}>
          {sunday
            ? "Día no operativo"
            : closed
              ? "Caja cerrada"
              : "Caja abierta"}
        </Badge>
      </div>
      {saved && (
        <p
          role="status"
          className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          Arqueo guardado.{" "}
          {saved.expected_cash === saved.counted_cash &&
          saved.expected_bank === saved.reported_bank
            ? "Los saldos coincidían."
            : "Se aplicaron los ajustes."}{" "}
          {!closed && "La caja sigue abierta."}
        </p>
      )}
      {sunday ? (
        <p>Los domingos no se opera.</p>
      ) : counting ? (
        <>
          <section className="panel space-y-4">
            <h2>
              {date === today && !closed
                ? "Nuevo arqueo"
                : "Arqueos del " + formatDateKey(date)}
            </h2>
            {date !== today ? (
              <p>
                Consultá los arqueos anteriores. Solo se pueden ajustar los
                saldos de hoy.
              </p>
            ) : closed ? (
              <p>
                Para volver a contar,{" "}
                <Link className="text-primary underline" href={link}>
                  reabrí la caja en Cierre de jornada
                </Link>
                .
              </p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  Registrá cuánto hay ahora. Podés repetir el arqueo sin cerrar
                  la caja. Solo un dueño puede confirmar diferencias.
                </p>
                <CashCountForm
                  {...snapshot}
                  owner={owner}
                  key={requestId}
                  requestId={requestId}
                />
              </>
            )}
          </section>
          <section className="panel">
            <h2>Historial de arqueos · {formatDateKey(date)}</h2>
            {counts.map((c) => (
              <article className="mt-4 border-t pt-4 text-sm" key={c.id}>
                <h3 className="font-semibold">
                  {formatDateTime(c.counted_at)} ·{" "}
                  {c.actor?.full_name ?? "Usuario"}
                </h3>
                <dl>
                  <Amount
                    label="Efectivo"
                    before={c.expected_cash}
                    after={c.counted_cash}
                  />
                  <Amount
                    label="Banco"
                    before={c.expected_bank}
                    after={c.reported_bank}
                  />
                </dl>
                {c.note && (
                  <p className="mt-2 whitespace-pre-wrap text-muted-foreground">
                    {c.note}
                  </p>
                )}
              </article>
            ))}
            {!counts.length && (
              <p className="mt-3 text-sm text-muted-foreground">
                Sin arqueos independientes para esta fecha.
              </p>
            )}
            {closure &&
              !counts.some((c) => c.source_closure_id === closure.id) && (
                <Link
                  href={link}
                  className="mt-3 inline-flex min-h-11 items-center text-sm text-primary underline"
                >
                  Ver registro de cierre
                </Link>
              )}
          </section>
        </>
      ) : (
        <section className="panel space-y-4">
          <h2>
            {closed ? "Jornada cerrada" : "Cierre de jornada"} ·{" "}
            {formatDateKey(date)}
          </h2>
          {closed && closure ? (
            <>
              <p className="text-sm">
                Cerró {closure.closed_by_profile?.full_name ?? "Usuario"} ·{" "}
                {formatDateTime(closure.closed_at)}
              </p>
              <dl>
                <Amount
                  label="Efectivo"
                  before={closure.expected_cash_amount}
                  after={closure.counted_cash_amount}
                  closing
                />
                <Amount
                  label="Banco"
                  before={closure.expected_bank_amount}
                  after={closure.reported_bank_amount}
                  closing
                />
              </dl>
              {closure.note && <p className="text-sm">{closure.note}</p>}
              <details className="border-t">
                <summary className="font-medium">Reabrir caja</summary>
                <ReopenBusinessDayForm businessDate={date} />
              </details>
            </>
          ) : (
            <>
              {closure?.status === "reopened" && (
                <p className="text-sm" role="status">
                  Caja reabierta. {closure.reopen_reason}
                </p>
              )}
              <p className="text-sm">
                El cierre bloquea la jornada sin ajustar saldos.{" "}
                {date === today && (
                  <Link className="text-primary underline" href={link}>
                    Revisar o realizar un arqueo
                  </Link>
                )}
              </p>
              <dl className="text-sm">
                {(
                  [
                    ["Efectivo", expectedCash],
                    ["Banco", expectedBank],
                    ["Disponible", summary.total_available],
                    ["Ingresos del día", summary.total_income],
                    ["Egresos del día", summary.total_expense],
                    ["Retiros del día", summary.total_withdrawals],
                  ] as const
                ).map(([name, n]) => (
                  <div className="ledger" key={name}>
                    <dt>{name}</dt>
                    <dd>{formatMoney(n)}</dd>
                  </div>
                ))}
              </dl>
              {expectedCash < 0 || expectedBank < 0 ? (
                <p role="alert">
                  Hay saldos negativos. Revisá los movimientos antes de cerrar.
                </p>
              ) : (
                <FinishDayForm key={date} {...snapshot} />
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
function Amount({
  label,
  before,
  after,
  closing = false,
}: {
  label: string;
  before: number;
  after: number;
  closing?: boolean;
}) {
  return (
    <div className="ledger">
      <dt>{label}</dt>
      <dd>
        {formatMoney(after)}
        <span className="block text-xs font-normal text-muted-foreground">
          Antes: {formatMoney(before)} · {closing ? "Diferencia" : "Ajuste"}:{" "}
          {formatMoney(after - before)}
        </span>
      </dd>
    </div>
  );
}
