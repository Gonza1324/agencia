"use client";

import { CalendarPlus, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { addDaysToDateKey } from "@/features/dashboard/expense-forecast";
import { createExpenseObligationAction } from "./actions";
import { lotteryCategoryId, lotteryLabel } from "./lottery";
import { initialExpenseFormState } from "./state";

type Props = { categories: { id: string; name: string }[]; today: string };

export function LotteryDepositDialog({ categories, today }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <CalendarPlus className="h-4 w-4 text-primary" aria-hidden="true" />
        {lotteryLabel}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="lottery-title"
        className="cash-dialog m-auto max-h-[92dvh] w-[min(94vw,30rem)] overflow-y-auto overscroll-contain rounded-2xl border bg-card p-0 text-foreground shadow-2xl backdrop:bg-slate-950/35 backdrop:backdrop-blur-sm"
        onCancel={(event) => {
          if (event.currentTarget.querySelector('form[aria-busy="true"]'))
            event.preventDefault();
        }}
        onClose={() => setOpen(false)}
      >
        {open && (
          <DepositForm
            today={today}
            categories={categories}
            close={() => dialog.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function DepositForm({
  today,
  categories,
  close,
}: Props & { close: () => void }) {
  const [state, action, pending] = useActionState(
    createExpenseObligationAction,
    initialExpenseFormState,
  );
  const tomorrow = addDaysToDateKey(today, 1);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(tomorrow);
  const [category, setCategory] = useState(() => lotteryCategoryId(categories));
  return (
    <form action={action} aria-busy={pending} className="space-y-4 p-5 sm:p-6">
      <input type="hidden" name="preset" value="lottery" />
      <div className="flex items-center justify-between gap-3">
        <h2 id="lottery-title" className="text-xl font-semibold">
          {lotteryLabel}
        </h2>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          aria-label="Cerrar"
          disabled={pending}
          className="border-0"
          onClick={close}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </Button>
      </div>
      <label className="block text-sm font-medium">
        Monto
        <input
          autoFocus
          className="field"
          type="number"
          inputMode="decimal"
          name="amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0,00"
          min="0.01"
          step="0.01"
          max="999999999999.99"
          required
        />
      </label>
      <label className="block text-sm font-medium">
        Vencimiento
        <input
          className="field"
          type="date"
          name="dueDate"
          min={tomorrow}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </label>
      <label className="block text-sm font-medium">
        Categoría
        <select
          className="field"
          name="categoryId"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          required
        >
          <option disabled value="">
            Elegí una categoría
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {!categories.length && (
        <Link className="underline" href="/configuracion/categorias-caja">
          Creá una categoría de egreso para continuar
        </Link>
      )}
      <p className="text-sm text-muted-foreground">
        Se agenda una sola vez. El dinero se descuenta de Caja cuando marcás el
        depósito como pagado.
      </p>
      {state.message && (
        <p className="text-sm text-destructive" role="alert">
          {Object.values(state.fieldErrors ?? {}).flat()[0] ?? state.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="secondary"
          onClick={close}
          disabled={pending}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={pending || !categories.length}>
          {pending ? "Guardando..." : "Agendar vencimiento"}
        </Button>
      </div>
    </form>
  );
}
