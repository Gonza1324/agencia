"use client";

import { formatMoney } from "@/lib/formatters";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { SubagentAccountMovementInput } from "@/features/subagent-accounts/validations";
import { createSubagentAccountMovementAction } from "@/features/subagent-accounts/actions";
import {
  initialSubagentAccountFormState,
  type SubagentAccountFormState,
} from "@/features/subagent-accounts/state";

type Account = {
  id: string;
  name: string;
  type: "bank" | "cash";
};

const fieldClassName =
  "h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring";

export function SubagentAccountForm({
  accounts,
  balance,
  subagentId,
  subagentName,
  payoutId,
  today,
}: {
  accounts: Account[];
  balance: number;
  subagentId: string;
  subagentName: string;
  payoutId: string;
  today: string;
}) {
  const [type, setType] = useState<SubagentAccountMovementInput["type"]>(
    balance < 0
      ? "credit_payout"
      : balance > 0
        ? "debt_payment"
        : "positive_adjustment",
  );
  const [amount, setAmount] = useState("");
  const payout = type === "credit_payout";
  const overLimit = payout && Number(amount) > -balance;
  const sign = payout || type === "positive_adjustment" ? 1 : -1;
  const next =
    (Math.round(balance * 100) + sign * Math.round(Number(amount) * 100)) / 100;
  const [state, formAction] = useActionState<
    SubagentAccountFormState,
    FormData
  >(createSubagentAccountMovementAction, initialSubagentAccountFormState);
  const isPayment = payout || type === "debt_payment";

  return (
    <form
      action={formAction}
      className="space-y-5"
      onSubmit={(event) => {
        if (!payout) return;
        const data = new FormData(event.currentTarget);
        const account = accounts.find(
          (a) => a.id === data.get("cashAccountId"),
        );
        if (
          !account ||
          !window.confirm(
            `¿Registrás un pago de ${formatMoney(Number(amount))} a ${subagentName} desde ${account.name}?\nSaldo a favor restante: ${formatMoney(Math.abs(next))}.`,
          )
        )
          event.preventDefault();
      }}
    >
      {payout && <input type="hidden" name="payoutId" value={payoutId} />}
      {balance === 0 && (
        <p>
          No hay deuda para cobrar. Solo se puede registrar un ajuste que
          aumente el saldo deudor.
        </p>
      )}
      {amount && !overLimit && (
        <p>
          Saldo previsto: {formatMoney(Math.abs(balance))}{" "}
          {balance < 0 ? "a favor" : "de deuda"} → {formatMoney(Math.abs(next))}{" "}
          {next < 0 ? "a favor" : next > 0 ? "de deuda" : "· al día"}
        </p>
      )}
      <input type="hidden" name="subagentId" value={subagentId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha operativa" error={state.fieldErrors?.businessDate}>
          <input
            className={fieldClassName}
            type="date"
            name="businessDate"
            defaultValue={today}
            max={today}
            required
          />
        </Field>
        <Field label="Movimiento" error={state.fieldErrors?.type}>
          <select
            className={fieldClassName}
            name="type"
            required
            value={type}
            onChange={(event) => {
              setType(event.target.value as typeof type);
              setAmount("");
            }}
          >
            {balance < 0 && (
              <option value="credit_payout">Pagar saldo a favor</option>
            )}
            {balance > 0 && <option value="debt_payment">Pago de deuda</option>}
            <option disabled={balance <= 0} value="negative_adjustment">
              Ajuste que reduce deuda
            </option>
            <option value="positive_adjustment">
              Ajuste que aumenta deuda
            </option>
            <option disabled={balance <= 0} value="compensation">
              Compensación
            </option>
          </select>
        </Field>
        <div>
          <Field
            label="Monto"
            error={
              overLimit
                ? ["El pago supera el saldo a favor."]
                : state.fieldErrors?.amount
            }
          >
            <input
              className={fieldClassName}
              type="number"
              name="amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min="0.01"
              max={
                type === "positive_adjustment" ? undefined : Math.abs(balance)
              }
              step="0.01"
              required
            />
          </Field>
          {payout && (
            <button
              type="button"
              className="mt-2 text-sm font-medium text-primary underline"
              onClick={() => setAmount((-balance).toFixed(2))}
            >
              Completar total · {formatMoney(-balance)}
            </button>
          )}
        </div>
        <Field
          label={payout ? "Cuenta de salida" : "Cuenta de ingreso"}
          error={state.fieldErrors?.cashAccountId}
        >
          <select
            className={fieldClassName}
            name="cashAccountId"
            defaultValue=""
            disabled={!isPayment}
            required={isPayment}
          >
            <option value="">
              {isPayment ? "Seleccionar cuenta" : "No corresponde"}
            </option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} ({account.type === "cash" ? "caja" : "banco"})
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field
        label={isPayment ? "Nota" : "Motivo obligatorio"}
        error={state.fieldErrors?.notes}
      >
        <textarea
          className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm"
          name="notes"
          maxLength={500}
          required={!isPayment}
          placeholder={
            payout
              ? "Referencia opcional del pago"
              : isPayment
                ? "Referencia opcional del cobro"
                : "Explicá el motivo del movimiento"
          }
        />
      </Field>

      <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
        {payout
          ? "El pago se descontará de la cuenta elegida y del saldo a favor. No se computará como gasto."
          : isPayment
            ? "El pago ingresará en Caja y reducirá la deuda en una sola operación."
            : type === "positive_adjustment"
              ? "Este ajuste reduce el saldo a favor o aumenta la deuda. No mueve dinero de Caja."
              : "Este movimiento reducirá la deuda. El sistema impedirá generar saldo a favor."}
      </p>

      {state.message ? (
        <p className="text-sm text-destructive" role="alert">
          {state.message}
        </p>
      ) : null}

      <div className="flex justify-end border-t pt-4">
        <SubmitButton disabled={overLimit} payout={payout} />
      </div>
    </form>
  );
}

function Field({
  children,
  error,
  label,
}: {
  children: React.ReactNode;
  error?: string[];
  label: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <div className="mt-1">{children}</div>
      {error?.length ? (
        <p className="mt-1 text-xs text-destructive">{error[0]}</p>
      ) : null}
    </label>
  );
}

function SubmitButton({
  disabled,
  payout,
}: {
  disabled: boolean;
  payout: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending || disabled}>
      {pending ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : null}
      {pending
        ? "Registrando..."
        : payout
          ? "Registrar pago"
          : "Registrar movimiento"}
    </Button>
  );
}
