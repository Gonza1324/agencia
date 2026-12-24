"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  closeBusinessDayAction,
  recordCashCountAction,
} from "@/features/daily-closure/actions";
import {
  initialDailyClosureFormState,
  type DailyClosureFormState,
} from "@/features/daily-closure/state";
import { formatDateKey, formatMoney } from "@/lib/formatters";

const fieldClassName =
  "h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring";

export function CashCountForm({
  owner,
  requestId,
  businessDate,
  expectedBank,
  expectedCash,
}: {
  owner: boolean;
  requestId: string;
  businessDate: string;
  expectedBank: number;
  expectedCash: number;
}) {
  const [countedCash, setCountedCash] = useState("");
  const [reportedBank, setReportedBank] = useState("");
  const [state, formAction] = useActionState<DailyClosureFormState, FormData>(
    recordCashCountAction,
    initialDailyClosureFormState,
  );
  const differences = useMemo(
    () => ({
      bank: Number(reportedBank || 0) - expectedBank,
      cash: Number(countedCash || 0) - expectedCash,
    }),
    [countedCash, expectedBank, expectedCash, reportedBank],
  );
  const ready = countedCash !== "" && reportedBank !== "";
  const hasDifference =
    ready && (differences.cash !== 0 || differences.bank !== 0);

  return (
    <form
      action={formAction}
      className="space-y-5"
      onSubmit={(event) => {
        const detail = hasDifference
          ? "Se ajustarán los saldos a " +
            formatMoney(Number(countedCash)) +
            " en efectivo y " +
            formatMoney(Number(reportedBank)) +
            " en banco."
          : "Los saldos coinciden.";
        if (
          !window.confirm(
            "¿Guardar arqueo del " +
              formatDateKey(businessDate) +
              "? " +
              detail +
              " La caja seguirá abierta.",
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="expectedCash" value={expectedCash} />
      <input type="hidden" name="expectedBank" value={expectedBank} />
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="businessDate" value={businessDate} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Efectivo contado"
          error={state.fieldErrors?.countedCashAmount}
        >
          <input
            className={fieldClassName}
            type="number"
            name="countedCashAmount"
            value={countedCash}
            onChange={(event) => setCountedCash(event.target.value)}
            min="0"
            step="0.01"
            required
          />
          <span className="text-sm">Esperado: {formatMoney(expectedCash)}</span>
          {countedCash !== "" && <Difference value={differences.cash} />}
        </Field>
        <Field
          label="Banco informado"
          error={state.fieldErrors?.reportedBankAmount}
        >
          <input
            className={fieldClassName}
            type="number"
            name="reportedBankAmount"
            value={reportedBank}
            onChange={(event) => setReportedBank(event.target.value)}
            min="0"
            step="0.01"
            required
          />
          <span className="text-sm">Esperado: {formatMoney(expectedBank)}</span>
          {reportedBank !== "" && <Difference value={differences.bank} />}
        </Field>
      </div>

      <Field
        label={hasDifference ? "Nota obligatoria" : "Nota del arqueo"}
        error={state.fieldErrors?.note}
      >
        <textarea
          className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm"
          name="note"
          maxLength={500}
          required={hasDifference}
          placeholder={
            hasDifference
              ? "Explicá el motivo de la diferencia"
              : "Observación opcional"
          }
        />
      </Field>

      {!ready ? (
        <p role="status">
          Falta contar. Ingresá ambos importes, incluso si son cero.
        </p>
      ) : hasDifference ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950">
          {owner ? (
            <label
              className="flex items-start gap-3"
              key={countedCash + ":" + reportedBank}
            >
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0"
                name="confirmed"
                value="yes"
                required
              />
              <span>
                Confirmo el ajuste inmediato a{" "}
                <strong>{formatMoney(Number(countedCash))}</strong> en efectivo
                y <strong>{formatMoney(Number(reportedBank))}</strong> en banco.
                No afecta ganancias ni cuentas corrientes.
              </span>
            </label>
          ) : (
            "Hay diferencias. Solo un dueño puede registrarlas y ajustar los saldos."
          )}
        </div>
      ) : (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Los importes informados coinciden con los saldos esperados.
        </p>
      )}

      {state.message ? (
        <p className="text-sm text-destructive" role="alert">
          {state.message}
        </p>
      ) : null}

      <div className="flex justify-end border-t pt-4">
        <CloseButton ready={ready && (!hasDifference || owner)} />
      </div>
    </form>
  );
}

function Difference({ value }: { value: number }) {
  return (
    <p
      className={`mt-1 text-xs ${
        value === 0 ? "text-muted-foreground" : "font-medium text-amber-700"
      }`}
    >
      Diferencia: {formatMoney(value)}
    </p>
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

function CloseButton({ ready }: { ready: boolean }) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending || !ready}>
      {pending ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : null}
      {pending ? "Guardando..." : "Guardar arqueo"}
    </Button>
  );
}

export function FinishDayForm({
  businessDate,
  expectedCash,
  expectedBank,
}: {
  businessDate: string;
  expectedCash: number;
  expectedBank: number;
}) {
  const [state, action, pending] = useActionState(
    closeBusinessDayAction,
    initialDailyClosureFormState,
  );
  return (
    <form
      action={action}
      className="space-y-4"
      onSubmit={(event) => {
        if (
          !window.confirm(
            "¿Cerrar la caja del " +
              formatDateKey(businessDate) +
              "? No aceptará más movimientos hasta que la reabras.",
          )
        )
          event.preventDefault();
      }}
    >
      <input type="hidden" name="businessDate" value={businessDate} />
      <input type="hidden" name="expectedCash" value={expectedCash} />
      <input type="hidden" name="expectedBank" value={expectedBank} />
      <label className="flex gap-3 text-sm">
        <input
          type="checkbox"
          className="size-5 shrink-0"
          name="finish"
          value="yes"
          required
        />
        Confirmo que terminé de operar el {formatDateKey(businessDate)} y quiero
        bloquear nuevos movimientos para esa fecha.
      </label>
      {state.message && (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      )}
      <Button type="submit" variant="destructive" disabled={pending}>
        {pending ? "Cerrando…" : "Cerrar jornada"}
      </Button>
    </form>
  );
}
