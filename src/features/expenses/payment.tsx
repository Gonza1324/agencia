"use client";
import { useState, useRef } from "react";
import { useFormStatus } from "react-dom";
import { formatDateKey, formatMoney } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { payExpenseObligationAction } from "./actions";
function Pay() {
  const { pending } = useFormStatus();
  return (
    <Button disabled={pending} type="submit">
      {pending ? "Pagando…" : "Confirmar pago"}
    </Button>
  );
}
export function Payment({
  accounts,
  today,
  id,
  amount,
  name,
}: {
  accounts: { id: string; name: string }[];
  today: string;
  id: string;
  amount: number;
  name: string;
}) {
  const [account, set] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <form
      action={payExpenseObligationAction}
      onSubmit={(e) => {
        if (!dialog.current?.open) {
          e.preventDefault();
          dialog.current?.showModal();
        }
      }}
      className="flex flex-wrap items-end justify-end gap-2"
    >
      <input name="obligationId" type="hidden" value={id} />
      <input name="businessDate" type="hidden" value={today} />
      <label>
        Cuenta de pago
        <select
          className="field"
          name="cashAccountId"
          value={account}
          required
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Elegí una cuenta</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit">Revisar pago</Button>
      <dialog
        ref={dialog}
        aria-label="Revisar pago"
        className="m-auto w-[min(92%,28rem)] rounded-xl p-6 backdrop:bg-slate-950/50"
      >
        <h2>{name}</h2>
        <p className="my-4">
          Pagar {formatMoney(amount)} desde{" "}
          {accounts.find((a) => a.id === account)?.name} el{" "}
          {formatDateKey(today)}.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => dialog.current?.close()}
          >
            Volver sin pagar
          </Button>
          <Pay />
        </div>
      </dialog>
    </form>
  );
}
