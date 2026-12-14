"use client";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  calculateRemainingPayment,
  calculateSettlementAmounts,
} from "@/lib/commissions";
import { formatDateKey, formatMoney } from "@/lib/formatters";
import type { SettlementFormState } from "./state";
import { createSettlementAction, updateSettlementAction } from "./actions";
import {
  createMaquinolaSettlementAction,
  updateMaquinolaSettlementAction,
} from "@/features/maquinolas/actions";

type Original = {
  id: string;
  owner: string;
  cashAmount: number;
  bankAmount: number;
  settlementDate: string;
  salesAmount: number | null;
  prizesPaidAmount: number | null;
  notes: string;
  commissionPercentage?: number | null;
  commissionAmount?: number | null;
  expectedAmount?: number | null;
  paymentMethod?: string;
  subagentId?: string;
  maquinolaId?: string;
  prizeCredit: number;
};
type Base = {
  today: string;
  mode: "create" | "edit";
  settlement?: Original;
  initialSettlementDate?: string;
};
type Machine = Base & {
  initialSubagentId?: string;
  subagents: Array<{
    id: string;
    machine_code: string;
    name: string;
    commission_percentage: number;
  }>;
};
type Unit = Base & {
  initialMaquinolaId?: string;
  maquinolas: Array<{ id: string; number: string; subagent: { name: string } }>;
};
export function SettlementForm(props: Machine) {
  return <Entry {...props} />;
}
export function MaquinolaSettlementForm(props: Unit) {
  return <Entry {...props} />;
}
const money = (n: number | null | undefined) =>
  n == null ? "Sin informar" : formatMoney(n);
const cents = (v: number) => Math.round(100 * v);
function Entry(props: Machine | Unit) {
  const { today, settlement: old } = props;
  const unit = "maquinolas" in props;
  const action = unit
    ? old
      ? updateMaquinolaSettlementAction
      : createMaquinolaSettlementAction
    : old
      ? updateSettlementAction
      : createSettlementAction;
  const [state, save, pending] = useActionState<SettlementFormState, FormData>(
    action,
    { status: "idle" },
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const confirmed = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [date, setDate] = useState(
    old?.settlementDate ?? props.initialSettlementDate ?? today,
  );
  const [id, setId] = useState(
    old?.subagentId ??
      old?.maquinolaId ??
      (unit ? props.initialMaquinolaId : props.initialSubagentId) ??
      "",
  );
  const [sales, setSales] = useState(String(old?.salesAmount ?? ""));
  const [prizes, setPrizes] = useState(String(old?.prizesPaidAmount ?? ""));
  const [cash, setCash] = useState(String(old?.cashAmount ?? 0));
  const [bank, setBank] = useState(String(old?.bankAmount ?? 0));
  const options = unit
    ? props.maquinolas.map((m) => ({
        id: m.id,
        label: m.number + " · " + m.subagent.name,
        rate: 0,
      }))
    : props.subagents.map((s) => ({
        id: s.id,
        label: s.machine_code + " · " + s.name,
        rate: s.commission_percentage,
      }));
  const choice = options.find((o) => o.id === id);
  const historical =
    old && id === old.subagentId && old.commissionPercentage != null;
  const rate = historical ? old.commissionPercentage! : (choice?.rate ?? 0);
  const {
    expectedAmount: expected,
    commissionAmount: fee,
    creditBalanceAmount: credit,
  } = calculateSettlementAmounts(
    sales === "" || !choice ? null : Number(sales),
    rate,
    Number(prizes),
  );
  const paid = (cents(+cash) + cents(+bank)) / 100;
  const excess = Math.max(0, cents(paid) - cents(expected ?? 0)) / 100;
  const delta = (cents(expected ?? 0) - cents(paid) - cents(credit)) / 100;
  const method = +bank > 0 ? (+cash > 0 ? "mixed" : "bank_transfer") : "cash";
  const unchanged =
    old &&
    date === old.settlementDate &&
    id === (old.subagentId ?? old.maquinolaId) &&
    old.salesAmount === +sales &&
    old.prizesPaidAmount === +prizes &&
    old.cashAmount === +cash &&
    old.bankAmount === +bank;
  const back = unit ? "/maquinolas" : "/rendiciones";
  const key = unit ? "maquinolaId" : "subagentId";
  function error(name: string) {
    const message = state.fieldErrors?.[name]?.[0];
    return message ? (
      <span
        className="block text-sm text-destructive"
        role="alert"
        id={name + "-error"}
      >
        {message}
      </span>
    ) : null;
  }
  function amount(
    name: string,
    label: string,
    value: string,
    set: (v: string) => void,
    other?: string,
  ) {
    const remaining = calculateRemainingPayment(
      expected ?? 0,
      Number(other ?? 0),
    );
    return (
      <div>
        <label htmlFor={name}>{label}</label>
        <input
          id={name}
          className="field text-right"
          type="number"
          name={name}
          step="0.01"
          min="0"
          required
          value={value}
          onChange={(e) => set(e.target.value)}
          aria-invalid={!!state.fieldErrors?.[name]}
          aria-describedby={error(name) ? name + "-error" : undefined}
        />
        {error(name)}
        {other !== undefined && (
          <Button
            type="button"
            className="mt-2 w-full text-sm"
            variant="secondary"
            disabled={expected === null}
            onClick={() => set(String(remaining))}
          >
            Completar {label} {expected !== null && "· " + money(remaining)}
          </Button>
        )}
      </div>
    );
  }
  const diff: Array<[string, string, string]> = old
    ? [
        ["Equipo", old.owner, choice?.label ?? "Sin selección"],
        ["Cierre", old.settlementDate, date],
        ["Venta", money(old.salesAmount), money(+sales)],
        ["Premios", money(old.prizesPaidAmount), money(+prizes)],
        ...(!unit
          ? [
              ["Comisión", money(old.commissionAmount), money(fee)] as [
                string,
                string,
                string,
              ],
            ]
          : []),
        ["Efectivo", money(old.cashAmount), money(+cash)],
        ["Banco", money(old.bankAmount), money(+bank)],
        [
          "Cuenta (− a favor)",
          money(
            (old.expectedAmount ?? 0) -
              old.prizeCredit -
              old.cashAmount -
              old.bankAmount,
          ),
          money(delta),
        ],
      ]
    : [];
  return (
    <form
      ref={form}
      action={save}
      className="space-y-4"
      onChange={() => {
        if (confirmed.current) confirmed.current.value = "false";
      }}
      onSubmit={(e) => {
        if (excess > 0 && confirmed.current?.value !== "true") {
          e.preventDefault();
          dialog.current?.showModal();
        }
      }}
    >
      <input
        ref={confirmed}
        name="confirmOverpayment"
        type="hidden"
        defaultValue="false"
      />
      <input name="paymentMethod" type="hidden" value={method} />
      {old && <input name="id" type="hidden" value={old.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Fecha del cierre
          <input
            className="field"
            name="settlementDate"
            type="date"
            required
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {error("settlementDate")}
        </label>
        <label>
          {unit ? "Maquinola · Sin comisión" : "Subagente"}
          <select
            className="field"
            required
            name={key}
            value={id}
            onChange={(e) => setId(e.target.value)}
          >
            <option disabled value="">
              Seleccioná un equipo
            </option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          {error(key)}
        </label>
      </div>
      <fieldset className="panel">
        <legend>Información del cierre</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {amount(
            "salesAmount",
            "Fin de jornada (venta del día)",
            sales,
            setSales,
          )}
          {amount("prizesPaidAmount", "Premios pagados", prizes, setPrizes)}
        </div>
        {!unit && (
          <>
            <input type="hidden" name="commissionAmount" value={fee ?? ""} />
            <input type="hidden" name="expectedAmount" value={expected ?? ""} />
            <p className="ledger">
              Comisión {choice && rate + " %"} {historical && "original"}
              <b>{money(fee)}</b>
            </p>
            {error("commissionAmount")}
          </>
        )}
        <p className="ledger">
          Esperado <b>{money(expected)}</b>
        </p>
        {error("expectedAmount")}
        {credit > 0 && <p>A favor por premios: {money(credit)}</p>}
      </fieldset>

      <fieldset className="panel">
        <legend>Pago recibido</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {amount("cashAmount", "Efectivo", cash, setCash, bank)}
          {amount("bankAmount", "Banco", bank, setBank, cash)}
        </div>
        {error("paymentMethod")}
      </fieldset>
      <label className="block">
        Observaciones
        <textarea
          className="field"
          name="notes"
          defaultValue={old?.notes}
          maxLength={1000}
        />
        {error("notes")}
      </label>
      {old && (
        <div className="panel">
          <h2>Revisá la corrección</h2>
          {diff
            .filter(([, a, b]) => a !== b)
            .map(([label, a, b]) => (
              <p className="ledger" key={label}>
                {label}
                <b>
                  {a} → {b}
                </b>
              </p>
            ))}
          <p>
            {unchanged && !unit
              ? "Solo se actualizará la nota. Se conservan los pagos y la caja original."
              : "Se anularán los movimientos anteriores y se registrará el reemplazo en la caja de hoy."}
          </p>
        </div>
      )}
      {state.message && (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      )}
      <div className="panel">
        <p className="text-sm text-muted-foreground">
          Cierre {date && formatDateKey(date)} ·{" "}
          {unchanged && !unit
            ? "Caja original"
            : "Caja del " + formatDateKey(today)}
        </p>
        <div className="ledger">
          Esperado {money(expected)}
          <span>Recibido {money(paid)}</span>
        </div>
        {expected !== null && (
          <p className={delta > 0 ? "text-amber-800" : "text-primary"}>
            <strong>
              {delta < 0
                ? "A favor en cuenta: " + money(-delta)
                : delta > 0
                  ? "Falta rendir: " + money(delta)
                  : "Sin diferencia"}
            </strong>
          </p>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Link
            className={buttonVariants({ variant: "secondary" })}
            href={
              old
                ? (unit ? "/maquinolas/cierres/" : "/rendiciones/") + old.id
                : back
            }
          >
            Cancelar
          </Link>
          <Button type="submit" disabled={pending}>
            {pending
              ? "Guardando…"
              : old
                ? "Guardar corrección"
                : unit
                  ? "Registrar cierre"
                  : "Registrar rendición"}
          </Button>
        </div>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="excess-title"
        aria-describedby="excess-copy"
        className="mx-auto my-auto w-[min(92%,28rem)] rounded-xl p-6 backdrop:bg-slate-950/50"
      >
        <h2 id="excess-title">Pago superior al esperado</h2>
        <p id="excess-copy" className="my-4">
          {choice?.label}: recibiste {money(paid)} y se esperaban{" "}
          {money(expected)}. Se acreditarán {money(excess)} por el excedente
          {credit > 0 ? " y " + money(credit) + " por premios" : ""}.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => dialog.current?.close()}
          >
            Revisar importes
          </Button>
          <Button
            type="button"
            onClick={() => {
              dialog.current?.close();
              if (confirmed.current) confirmed.current.value = "true";
              form.current?.requestSubmit();
            }}
          >
            Confirmar y guardar
          </Button>
        </div>
      </dialog>
    </form>
  );
}
