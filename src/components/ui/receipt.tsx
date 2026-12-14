import { formatMoney, formatDateTime } from "@/lib/formatters";
type ReceiptData = {
  sales_amount: number | null;
  commission_percentage?: number | null;
  commission_amount?: number | null;
  prizes_paid_amount: number | null;
  received_amount: number;
  expected_amount: number | null;
  debt_amount: number;
  credit_balance_amount?: number;
  prize_credit_amount?: number;
  overpayment_credit_amount: number;
  status: string;
  notes: string | null;
  created_at: string;
  payments: {
    id: string;
    method: string;
    amount: number;
    voided_at: string | null;
  }[];
};
export function Receipt({ data: s }: { data: ReceiptData }) {
  const voided = s.status === "voided";
  const prize = s.prize_credit_amount ?? s.credit_balance_amount ?? 0;
  const credit = prize + s.overpayment_credit_amount;
  const row = (label: string, n?: number | null) => (
    <div className="ledger">
      <dt>{label}</dt>
      <dd>{n == null ? "No informado" : formatMoney(n)}</dd>
    </div>
  );
  return (
    <section className="panel">
      <h2
        className={
          voided
            ? "text-muted-foreground"
            : s.debt_amount
              ? "text-amber-800"
              : "text-primary"
        }
      >
        {voided
          ? "Anulado · sin efecto vigente"
          : s.expected_amount === null
            ? "Esperado sin informar"
            : credit
              ? "A favor en cuenta: " + formatMoney(credit)
              : s.debt_amount
                ? "Deuda generada: " + formatMoney(s.debt_amount)
                : "Sin diferencia"}
      </h2>
      <div className="grid gap-5 md:grid-cols-2">
        <dl>
          {row("Fin de jornada (venta)", s.sales_amount)}
          {row("Premios pagados", s.prizes_paid_amount)}
          {s.commission_amount !== undefined &&
            row(
              "Comisión " + (s.commission_percentage ?? 0) + " %",
              s.commission_amount,
            )}
          {row("Esperado", s.expected_amount)}
        </dl>
        <dl>
          {s.payments.map((p) => (
            <div key={p.id} className="ledger">
              <dt>
                {p.method === "cash" ? "Efectivo" : "Banco"}
                {p.voided_at || voided ? " (anulado)" : ""}
              </dt>
              <dd>{formatMoney(p.amount)}</dd>
            </div>
          ))}
          {!s.payments.length && (
            <div className="ledger">
              <dt>
                {voided
                  ? "Sin pagos vigentes"
                  : s.expected_amount === 0
                    ? "Sin entrega necesaria"
                    : "Sin pagos informados"}
              </dt>
            </div>
          )}
          {row(
            voided ? "Recibido originalmente" : "Recibido",
            s.received_amount,
          )}
          {prize > 0 && row("Crédito por premios", prize)}
          {s.overpayment_credit_amount > 0 &&
            row("Crédito por excedente", s.overpayment_credit_amount)}
        </dl>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        Registro: {formatDateTime(s.created_at)}
      </p>
      <p className="whitespace-pre-wrap">{s.notes || "Sin observaciones."}</p>
    </section>
  );
}
