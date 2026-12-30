"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireOperator } from "@/features/auth/guards";
import { getArgentinaDateKey } from "@/lib/operational-days";
import { parseLotteryDeposit } from "./lottery";
import type { ExpenseFormState } from "@/features/expenses/state";
import {
  cancelExpenseObligationSchema,
  expenseObligationIdSchema,
  expenseObligationSchema,
  payExpenseSchema,
} from "@/features/expenses/validations";

function parseExpenseForm(formData: FormData) {
  return expenseObligationSchema.safeParse({
    description: formData.get("description"),
    categoryId: formData.get("categoryId"),
    amount: formData.get("amount"),
    dueDate: formData.get("dueDate"),
    recurrenceMonths: formData.get("recurrenceMonths"),
    notes: formData.get("notes"),
  });
}

export async function createExpenseObligationAction(
  _previousState: ExpenseFormState,
  formData: FormData,
): Promise<ExpenseFormState> {
  const lottery = formData.get("preset") === "lottery";
  const parsed = lottery
    ? parseLotteryDeposit(formData, getArgentinaDateKey())
    : parseExpenseForm(formData);

  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisá los campos indicados.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { supabase } = await requireOperator();
  const { data: id, error } = await supabase.rpc("create_expense_obligation", {
    p_description: parsed.data.description,
    p_category_id: parsed.data.categoryId,
    p_amount: parsed.data.amount,
    p_due_date: parsed.data.dueDate,
    p_recurrence_months: parsed.data.recurrenceMonths ?? undefined,
    p_notes: parsed.data.notes ?? undefined,
  });

  if (error) {
    return {
      status: "error",
      message: "No se pudo guardar el gasto. Intentá nuevamente.",
    };
  }

  revalidatePath("/gastos");
  revalidatePath("/dashboard");
  redirect(`/gastos?created=${id}${lottery ? "&preset=lottery" : ""}`);
}

export async function updateExpenseObligationAction(
  _previousState: ExpenseFormState,
  formData: FormData,
): Promise<ExpenseFormState> {
  const parsedId = expenseObligationIdSchema.safeParse(
    formData.get("obligationId"),
  );
  const parsed = parseExpenseForm(formData);

  if (!parsedId.success || !parsed.success) {
    return {
      status: "error",
      message: "Revisá los campos indicados.",
      fieldErrors: parsed.success
        ? undefined
        : parsed.error.flatten().fieldErrors,
    };
  }

  const { supabase } = await requireOperator();
  const { data: id, error } = await supabase.rpc("update_expense_obligation", {
    p_obligation_id: parsedId.data,
    p_description: parsed.data.description,
    p_category_id: parsed.data.categoryId,
    p_amount: parsed.data.amount,
    p_due_date: parsed.data.dueDate,
    p_recurrence_months: parsed.data.recurrenceMonths ?? undefined,
    p_notes: parsed.data.notes ?? undefined,
  });

  if (error) {
    return {
      status: "error",
      message: error.message.includes("pendientes")
        ? "La obligación ya no está pendiente y no se puede modificar."
        : "No se pudo actualizar el gasto. Intentá nuevamente.",
    };
  }

  revalidatePath("/gastos");
  revalidatePath("/dashboard");
  redirect(`/gastos?updated=${id}`);
}

export async function cancelExpenseObligationAction(
  _previousState: ExpenseFormState,
  formData: FormData,
): Promise<ExpenseFormState> {
  const parsed = cancelExpenseObligationSchema.safeParse({
    obligationId: formData.get("obligationId"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Ingresá un motivo válido.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { supabase } = await requireOperator();
  const { data: id, error } = await supabase.rpc("cancel_expense_obligation", {
    p_obligation_id: parsed.data.obligationId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return {
      status: "error",
      message: error.message.includes("pendientes")
        ? "La obligación ya no está pendiente."
        : "No se pudo cancelar la obligación. Intentá nuevamente.",
    };
  }

  revalidatePath("/gastos");
  revalidatePath("/dashboard");
  redirect(`/gastos?cancelled=${id}`);
}

export async function payExpenseObligationAction(
  _previous: string,
  formData: FormData,
): Promise<string> {
  const parsed = payExpenseSchema.safeParse({
    obligationId: formData.get("obligationId"),
    businessDate: formData.get("businessDate"),
    cashAccountId: formData.get("cashAccountId") || undefined,
    bankAccountId: formData.get("bankAccountId") || undefined,
    cashAmount: formData.get("cashAmount"),
    bankAmount: formData.get("bankAmount"),
  });

  if (!parsed.success) {
    return "Revisá las cuentas y los importes. Los domingos no se registran pagos.";
  }

  const { supabase } = await requireOperator();
  const { error } = await supabase.rpc("pay_expense_by_method", {
    p_obligation_id: parsed.data.obligationId,
    p_business_date: parsed.data.businessDate,
    p_cash_account_id: parsed.data.cashAccountId,
    p_bank_account_id: parsed.data.bankAccountId,
    p_cash_amount: parsed.data.cashAmount,
    p_bank_amount: parsed.data.bankAmount,
  });

  if (error) {
    const messages: Record<string, string> = {
      P2001: "La fecha de pago no es válida. Actualizá la página.",
      P2002: "La obligación ya no está pendiente. Actualizá la página.",
      P2003: "El total cambió. Actualizá la página para revisar el importe.",
      P2004: "La cuenta ya no está disponible. Actualizá la página.",
      P2005: "No hay suficiente efectivo. Revisá la distribución del pago.",
      P2006: "El saldo del banco no alcanza para la transferencia.",
      "55000": "La caja de hoy está cerrada. Reabrila antes de pagar.",
    };
    return (
      messages[error.code] ??
      "No pudimos confirmar el pago. Revisá el historial antes de repetirlo."
    );
  }

  revalidatePath("/gastos");
  revalidatePath("/caja");
  revalidatePath("/reportes");
  revalidatePath("/dashboard");
  redirect(`/gastos?paid=${parsed.data.obligationId}`);
}
