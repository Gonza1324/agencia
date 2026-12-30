import Link from "next/link";
import { CalendarClock, Pencil, Plus, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Payment } from "@/features/expenses/payment";
import { LotteryDepositDialog } from "@/features/expenses/lottery-deposit-dialog";
import { Pager } from "@/components/ui/history";
import { pageNumber } from "@/lib/pages";
import { CancelExpenseForm } from "@/features/expenses/cancel-expense-form";
import { getExpensePageData } from "@/features/expenses/queries";
import { formatDateKey, formatMoney } from "@/lib/formatters";
import { getArgentinaDateKey } from "@/lib/operational-days";
import { cn } from "@/lib/utils";

type ExpensesPageProps = {
  searchParams: Promise<{
    created?: string;
    preset?: string;
    cancelled?: string;
    error?: string;
    paid?: string;
    status?: string;
    page?: string;
    updated?: string;
  }>;
};

export default async function ExpensesPage({
  searchParams,
}: ExpensesPageProps) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const statusFilter =
    params.status === "paid" || params.status === "cancelled"
      ? params.status
      : "pending";
  const {
    accounts,
    categories,
    obligations: visibleObligations,
    summary,
    total,
  } = await getExpensePageData(statusFilter, page);
  const today = getArgentinaDateKey();
  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="mt-1 text-2xl font-semibold">Gastos y obligaciones</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Controlá vencimientos y registrá el pago en Caja cuando corresponda.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LotteryDepositDialog
            key={params.created}
            categories={categories}
            today={today}
          />
          <Link
            href="/gastos/nuevo"
            prefetch={false}
            className={cn(buttonVariants())}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nueva obligación
          </Link>
        </div>
      </header>

      {params.created || params.paid || params.updated || params.cancelled ? (
        <p
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {params.paid
            ? "El gasto se pagó y se descontó de Caja correctamente."
            : params.updated
              ? "La obligación se actualizó correctamente."
              : params.cancelled
                ? "La obligación se canceló y quedó guardada en el historial."
                : params.preset === "lottery"
                  ? "Depósito a Lotería agendado. Quedó pendiente de pago."
                  : "La obligación se creó correctamente."}
        </p>
      ) : null}
      {params.error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {params.error === "balance"
            ? "La cuenta seleccionada no tiene saldo suficiente."
            : params.error === "closed"
              ? "El día operativo está cerrado."
              : "No se pudo completar la operación."}
        </p>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-3">
        <Metric label="Pendiente total" value={formatMoney(summary.received)} />
        <Metric
          label="Vencido"
          value={formatMoney(summary.debt)}
          danger={summary.debt > 0}
        />
        <Metric
          label="Obligaciones pendientes"
          value={String(summary.active_count)}
        />
      </section>

      <section className="rounded-lg border bg-card">
        <form className="flex gap-3 border-b p-4" method="get">
          <select
            className="h-10 rounded-md border bg-background px-3 text-sm"
            aria-label="Estado de obligación"
            name="status"
            defaultValue={statusFilter}
          >
            <option value="pending">Pendientes</option>
            <option value="paid">Pagadas</option>
            <option value="cancelled">Canceladas</option>
          </select>
          <button className={buttonVariants({ variant: "secondary" })}>
            Filtrar
          </button>
        </form>
        <Pager
          page={page}
          total={total}
          base={"/gastos?status=" + statusFilter}
        />

        {visibleObligations.length ? (
          <div className="divide-y">
            {visibleObligations.map((obligation) => {
              const isOverdue =
                obligation.status === "pending" && obligation.due_date < today;

              return (
                <article
                  key={obligation.id}
                  className="grid items-start gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <div className="[overflow-wrap:anywhere]">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">
                        {obligation.description}
                      </h2>
                      <Badge
                        variant={
                          isOverdue
                            ? "danger"
                            : obligation.status === "paid"
                              ? "success"
                              : obligation.status === "cancelled"
                                ? "muted"
                                : "warning"
                        }
                      >
                        {isOverdue
                          ? "Vencido"
                          : obligation.status === "paid"
                            ? "Pagado"
                            : obligation.status === "cancelled"
                              ? "Cancelado"
                              : obligation.due_date === today
                                ? "Vence hoy"
                                : "Próximo"}
                      </Badge>
                      {obligation.recurrence_months ? (
                        <Badge variant="muted">
                          {obligation.recurrence_months === 1
                            ? "Mensual"
                            : `Cada ${obligation.recurrence_months} meses`}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {obligation.category.name} · Vence{" "}
                      {formatDateKey(obligation.due_date)}
                    </p>
                    {obligation.notes ? (
                      <p className="mt-2 text-sm">{obligation.notes}</p>
                    ) : null}
                    {obligation.status === "cancelled" &&
                    obligation.cancellation_reason ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        Motivo: {obligation.cancellation_reason}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1 lg:text-right">
                    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 lg:justify-end">
                      <strong className="text-xl font-semibold tabular-nums tracking-tight">
                        {formatMoney(Number(obligation.amount))}
                      </strong>
                      {obligation.status === "pending" && (
                        <Payment
                          accounts={accounts}
                          today={today}
                          id={obligation.id}
                          amount={obligation.amount}
                          name={obligation.description}
                        />
                      )}
                    </div>
                    {obligation.status === "pending" ? (
                      <div className="flex flex-wrap items-start gap-x-5 text-sm font-medium text-muted-foreground lg:justify-end">
                        <Link
                          href={`/gastos/${obligation.id}/editar`}
                          prefetch={false}
                          className="inline-flex min-h-11 items-center gap-1.5 hover:text-primary hover:underline"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          Editar
                        </Link>
                        <details className="open:w-full open:text-left">
                          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 hover:text-destructive hover:underline">
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Anular obligación
                          </summary>
                          <CancelExpenseForm id={obligation.id} />
                        </details>
                      </div>
                    ) : obligation.status === "paid" &&
                      obligation.payments.length ? (
                      <ul className="space-y-1 text-sm text-muted-foreground">
                        {obligation.payments.map(({ account, amount }) => (
                          <li key={account.type}>
                            {account.type === "cash"
                              ? "Efectivo"
                              : "Transferencia"}{" "}
                            ({account.name}) · {formatMoney(Number(amount))}
                          </li>
                        ))}
                      </ul>
                    ) : obligation.paid_account ? (
                      <p className="text-sm text-muted-foreground">
                        Pagado desde {obligation.paid_account.name}
                      </p>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-14 text-center">
            <CalendarClock className="mx-auto h-9 w-9 text-muted-foreground" />
            <h2 className="mt-3 font-semibold">
              No hay obligaciones en este estado
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Creá una obligación para comenzar a organizar los vencimientos.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({
  danger = false,
  label,
  value,
}: {
  danger?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-2xl font-semibold",
          danger && "text-destructive",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export const metadata = { title: "Gastos" };
