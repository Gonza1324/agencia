"use client";

import { useActionState, useRef, useState } from "react";
import { Banknote, Check, Columns2, Landmark, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateKey, formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { payExpenseObligationAction } from "./actions";

type Account = { id: string; name: string; type: "bank" | "cash" };
type Props = {
  accounts: Account[];
  today: string;
  id: string;
  amount: number;
  name: string;
};
const sources = [
  { key: "cash", label: "Efectivo", icon: Banknote },
  { key: "bank", label: "Transferencia", icon: Landmark },
] as const;
const methods = [
  ...sources,
  { key: "mixed", label: "Mixto", icon: Columns2 },
] as const;
type Method = (typeof methods)[number]["key"];

export function Payment(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Pagar ${props.name}`}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Wallet className="h-4 w-4" aria-hidden="true" />
        Pagar
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={`payment-${props.id}`}
        onClose={() => setOpen(false)}
        onCancel={(event) => {
          if (event.currentTarget.querySelector('form[aria-busy="true"]'))
            event.preventDefault();
        }}
        className="cash-dialog m-auto max-h-[92dvh] w-[min(94vw,32rem)] overflow-y-auto overscroll-contain rounded-2xl border bg-card p-0 text-left text-foreground shadow-2xl backdrop:bg-slate-950/35 backdrop:backdrop-blur-sm"
      >
        {open && (
          <PaymentForm {...props} close={() => dialog.current?.close()} />
        )}
      </dialog>
    </>
  );
}

function PaymentForm({
  accounts,
  today,
  id,
  amount,
  name,
  close,
}: Props & { close: () => void }) {
  const [error, action, pending] = useActionState(
    payExpenseObligationAction,
    "",
  );
  const [edited, setEdited] = useState(false);
  const cash = accounts.filter((a) => a.type === "cash");
  const bank = accounts.filter((a) => a.type === "bank");
  const [method, setMethod] = useState<Method | null>(null);
  const [split, setSplit] = useState({ cash: "", bank: "" });
  const mixed = method === "mixed";
  const total = Math.round(amount * 100);
  const cents = (value: string) => Math.round(Number(value) * 100);
  const precise = [split.cash, split.bank].every(
    (value) => cents(value) / 100 === Number(value),
  );
  const valid =
    precise &&
    cents(split.cash) > 0 &&
    cents(split.bank) > 0 &&
    cents(split.cash) + cents(split.bank) === total;
  const invalid = mixed && !valid && (split.cash !== "" || split.bank !== "");
  const cashAmount =
    method === "cash" ? amount : mixed ? Number(split.cash) : 0;
  const bankAmount =
    method === "bank" ? amount : mixed ? Number(split.bank) : 0;

  function change(kind: "cash" | "bank", value: string) {
    const remaining = total - cents(value);
    const other = value && remaining > 0 ? (remaining / 100).toFixed(2) : "";
    setSplit(
      kind === "cash"
        ? { cash: value, bank: other }
        : { bank: value, cash: other },
    );
  }

  return (
    <form
      action={action}
      aria-busy={pending}
      onChange={() => setEdited(true)}
      onSubmit={() => setEdited(false)}
    >
      <input type="hidden" name="obligationId" value={id} />
      <input type="hidden" name="businessDate" value={today} />
      <input type="hidden" name="cashAmount" value={cashAmount} />
      <input type="hidden" name="bankAmount" value={bankAmount} />
      <div className="flex items-center justify-between border-b py-3 pl-5 pr-3 sm:pl-6">
        <h2 id={`payment-${id}`} className="text-lg font-semibold">
          Registrar pago
        </h2>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="border-0"
          disabled={pending}
          aria-label="Cerrar"
          onClick={close}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </Button>
      </div>
      <div className="space-y-6 p-4 sm:p-6">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{name}</p>
          <p className="mt-1 text-[clamp(1.4rem,7.5vw,1.875rem)] font-semibold tracking-tight">
            {formatMoney(amount)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Fecha de pago · {formatDateKey(today)}
          </p>
        </div>
        <fieldset className="min-w-0 space-y-4" disabled={pending}>
          <legend className="text-sm font-semibold">Medio de pago</legend>
          <div className="grid grid-cols-[1fr_1.35fr_1fr] gap-2">
            {methods.map(({ key, label, icon: Icon }) => {
              const disabled =
                (key !== "bank" && !cash.length) ||
                (key !== "cash" && !bank.length) ||
                (key === "mixed" && total < 2);
              return (
                <label
                  key={key}
                  className={cn(
                    "relative flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border text-xs font-medium sm:text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
                    disabled
                      ? "opacity-50"
                      : "cursor-pointer hover:border-primary",
                    method === key &&
                      "border-primary bg-emerald-50 text-primary ring-1 ring-inset ring-primary",
                  )}
                >
                  <input
                    type="radio"
                    name="method"
                    className="sr-only"
                    value={key}
                    disabled={disabled}
                    checked={method === key}
                    onChange={() => setMethod(key)}
                    required
                  />
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {label}
                  {method === key && (
                    <Check
                      className="absolute right-1.5 top-1.5 h-4 w-4"
                      aria-hidden="true"
                    />
                  )}
                </label>
              );
            })}
          </div>
          {!cash.length && !bank.length && (
            <p role="alert">No hay cuentas activas para pagar.</p>
          )}
          {method && (
            <div className="space-y-3">
              {sources.map(({ key, label }) => {
                if (!mixed && key !== method) return null;
                const options = key === "cash" ? cash : bank;
                const accountField =
                  key === "cash" ? "cashAccountId" : "bankAccountId";
                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex-1">
                      {options.length === 1 ? (
                        <>
                          <input
                            type="hidden"
                            name={accountField}
                            value={options[0].id}
                          />
                          <span className="text-sm font-medium">
                            {options[0].name}
                          </span>
                        </>
                      ) : (
                        <select
                          className="field"
                          name={accountField}
                          aria-label={`Cuenta de ${label}`}
                          required
                          defaultValue=""
                        >
                          <option value="" disabled>
                            {key === "cash" ? "Elegí caja" : "Elegí banco"}
                          </option>
                          {options.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    {mixed ? (
                      <label className="flex w-1/2 min-w-40 items-center gap-1 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-ring sm:px-3">
                        <span
                          aria-hidden="true"
                          className="text-muted-foreground"
                        >
                          $
                        </span>
                        <input
                          aria-label={`Monto en ${label.toLowerCase()}`}
                          inputMode="decimal"
                          type="number"
                          min="0.01"
                          max={(total - 1) / 100}
                          step="0.01"
                          required
                          value={split[key]}
                          placeholder="0,00"
                          onChange={(event) => change(key, event.target.value)}
                          className="h-11 w-full min-w-0 bg-transparent font-medium [appearance:textfield] focus-visible:outline-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </label>
                    ) : (
                      <strong className="text-sm">{formatMoney(amount)}</strong>
                    )}
                  </div>
                );
              })}
              {mixed && (
                <p
                  aria-live="polite"
                  className={cn(
                    "text-sm",
                    invalid ? "text-destructive" : "text-muted-foreground",
                  )}
                >
                  {!precise
                    ? "Usá como máximo dos decimales."
                    : invalid
                      ? "Cada parte debe ser mayor que cero y menor al total."
                      : valid
                        ? `Total distribuido: ${formatMoney(amount)}`
                        : "Ingresá un importe y completamos el otro."}
                </p>
              )}
            </div>
          )}
        </fieldset>
        {error && !edited && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t bg-background p-4 sm:px-6">
        <Button
          variant="secondary"
          type="button"
          disabled={pending}
          onClick={close}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!method || pending || (mixed && !valid)}
        >
          {pending ? "Registrando…" : "Confirmar pago"}
        </Button>
      </div>
    </form>
  );
}
