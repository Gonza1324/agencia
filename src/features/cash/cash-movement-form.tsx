"use client";

import { formatMoney } from "@/lib/formatters";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { OWNER_NAMES } from "@/config/business";
import { createCashMovementAction } from "@/features/cash/actions";
import {
  initialCashFormState,
  type CashFormState,
} from "@/features/cash/state";
import { cn } from "@/lib/utils";

type CashMovementFormProps = {
  dialog?: {
    cancel: () => void;
    saved: () => void;
    saving: (pending: boolean) => void;
  };
  accounts: Array<{ id: string; name: string; type: "bank" | "cash" }>;
  categories: Array<{
    id: string;
    name: string;
    type: "adjustment" | "expense" | "income" | "withdrawal";
  }>;
  today: string;
};

const fieldClassName =
  "h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring";

export function CashMovementForm({
  dialog,
  accounts,
  categories,
  today,
}: CashMovementFormProps) {
  const [type, setType] = useState<
    "adjustment" | "expense" | "income" | "transfer" | "withdrawal"
  >("income");
  const [state, formAction, pending] = useActionState<CashFormState, FormData>(
    async (previous, data) => {
      dialog?.saving(true);
      try {
        const result = await createCashMovementAction(previous, data);
        if (result.status === "saved") dialog?.saved();
        return result;
      } finally {
        dialog?.saving(false);
      }
    },
    initialCashFormState,
  );
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [fields, setFields] = useState({
    businessDate: today,
    direction: "in",
    categoryId: "",
    ownerName: "",
    description: "",
    note: "",
  });
  function control(name: keyof typeof fields) {
    return {
      value: fields[name],
      onChange: (
        event: React.ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) => setFields({ ...fields, [name]: event.target.value }),
    };
  }
  const target = accounts
    .filter((a) => a.id !== account)
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  const availableCategories =
    type === "transfer"
      ? []
      : categories.filter((category) => category.type === type);
  const fixedDirection =
    type === "income"
      ? "in"
      : ["expense", "withdrawal", "transfer"].includes(type)
        ? "out"
        : undefined;

  return (
    <form
      action={formAction}
      aria-busy={pending}
      className={dialog ? "space-y-4 px-5 sm:px-6" : "space-y-6"}
    >
      {dialog && <input type="hidden" name="dialog" value="yes" />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha operativa" error={state.fieldErrors?.businessDate}>
          <input
            className={fieldClassName}
            type="date"
            name="businessDate"
            {...control("businessDate")}
            max={today}
            required
          />
        </Field>
        <Field label="Tipo" error={state.fieldErrors?.type}>
          <select
            className={fieldClassName}
            name="type"
            value={type}
            onChange={(event) => {
              setType(event.target.value as typeof type);
              setFields({
                ...fields,
                categoryId: "",
                ownerName: "",
                direction: "in",
              });
            }}
          >
            <option value="income">Ingreso</option>
            <option value="expense">Egreso</option>
            <option value="withdrawal">Retiro de dueño</option>
            <option value="adjustment">Ajuste</option>
            <option value="transfer">Transferencia interna</option>
          </select>
        </Field>
        <Field
          label={type === "transfer" ? "Cuenta origen" : "Cuenta"}
          error={state.fieldErrors?.accountId}
        >
          <select
            className={fieldClassName}
            name="accountId"
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            required
          >
            <option value="" disabled>
              Seleccionar cuenta
            </option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </Field>
        {fixedDirection ? (
          <input type="hidden" name="direction" value={fixedDirection} />
        ) : (
          <Field label="Dirección" error={state.fieldErrors?.direction}>
            <select
              className={fieldClassName}
              name="direction"
              {...control("direction")}
            >
              <option value="in">Entrada</option>
              <option value="out">Salida</option>
            </select>
          </Field>
        )}
        {type !== "transfer" && (
          <Field label="Categoría" error={state.fieldErrors?.categoryId}>
            <select
              className={fieldClassName}
              key={type}
              name="categoryId"
              required
              {...control("categoryId")}
            >
              <option value="">Seleccionar categoría</option>
              {availableCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}{" "}
        <Field label="Monto" error={state.fieldErrors?.amount}>
          <input
            className={fieldClassName}
            type="number"
            name="amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            min="0.01"
            step="0.01"
            required
          />
        </Field>
        {type === "withdrawal" ? (
          <Field label="Dueño" error={state.fieldErrors?.ownerName}>
            <select
              className={fieldClassName}
              name="ownerName"
              {...control("ownerName")}
              required
            >
              <option value="" disabled>
                Seleccionar dueño
              </option>
              {OWNER_NAMES.map((owner) => (
                <option key={owner} value={owner}>
                  {owner}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <input type="hidden" name="ownerName" value="" />
        )}
        <Field label="Descripción" error={state.fieldErrors?.description}>
          <input
            className={fieldClassName}
            name="description"
            {...control("description")}
            maxLength={160}
            placeholder="Concepto del movimiento"
          />
        </Field>
      </div>

      <Field
        label={type === "adjustment" ? "Nota obligatoria" : "Nota"}
        error={state.fieldErrors?.note}
      >
        <textarea
          className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm"
          name="note"
          {...control("note")}
          maxLength={500}
          required={type === "adjustment"}
        />
      </Field>

      {type === "transfer" ? (
        <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
          {!account
            ? "Seleccioná la cuenta de origen."
            : target
              ? accounts.find((a) => a.id === account)?.name +
                " → " +
                target.name +
                " · " +
                formatMoney(+amount)
              : "No hay otra cuenta activa. Activá una antes de transferir."}
        </p>
      ) : null}

      {state.message ? (
        <p className="text-sm text-destructive" role="alert">
          {state.message}
        </p>
      ) : null}

      <div
        className={cn(
          "flex justify-end gap-3 border-t pt-5",
          dialog &&
            "sticky bottom-0 bg-card py-4 max-sm:flex-col-reverse max-sm:gap-2",
        )}
      >
        {dialog ? (
          <Button
            variant="secondary"
            type="button"
            disabled={pending}
            onClick={dialog.cancel}
          >
            Cancelar
          </Button>
        ) : (
          <Link
            href="/caja"
            className={cn(buttonVariants({ variant: "secondary" }))}
          >
            Cancelar
          </Link>
        )}
        {(type !== "transfer" || target) && <SubmitButton />}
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

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : null}
      {pending ? "Guardando..." : "Registrar movimiento"}
    </Button>
  );
}
