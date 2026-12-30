"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireOperator } from "@/features/auth/guards";
import type { SubagentAccountFormState } from "@/features/subagent-accounts/state";
import {
  subagentAccountIdSchema,
  subagentAccountMovementSchema,
} from "@/features/subagent-accounts/validations";

export async function createSubagentAccountMovementAction(
  _previousState: SubagentAccountFormState,
  formData: FormData,
): Promise<SubagentAccountFormState> {
  const parsed = subagentAccountMovementSchema.safeParse({
    businessDate: formData.get("businessDate"),
    subagentId: formData.get("subagentId"),
    payoutId: formData.get("payoutId") ?? undefined,
    type: formData.get("type"),
    amount: formData.get("amount"),
    cashAccountId: formData.get("cashAccountId") ?? "",
    notes: formData.get("notes"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisá los campos indicados.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { supabase } = await requireOperator();
  const input = {
    p_business_date: parsed.data.businessDate,
    p_subagent_id: parsed.data.subagentId,
    p_amount: parsed.data.amount,
    p_notes: parsed.data.notes,
  };
  const { data: id, error } =
    parsed.data.type === "credit_payout"
      ? await supabase.rpc("pay_subagent_credit", {
          ...input,
          p_id: parsed.data.payoutId!,
          p_cash_account_id: parsed.data.cashAccountId!,
        })
      : await supabase.rpc("create_subagent_account_movement", {
          ...input,
          p_type: parsed.data.type,
          p_cash_account_id: parsed.data.cashAccountId,
        });

  if (error) {
    if (parsed.data.type === "credit_payout") {
      const messages: Record<string, string> = {
        "23505":
          "El pago ya fue registrado. Actualizá la página antes de continuar.",
        "55000": "La caja está cerrada. Reabrila antes de registrar el pago.",
        P0002: "La cuenta seleccionada no está activa. Actualizá la página.",
        P1001:
          "El importe supera el saldo a favor vigente. Actualizá la página.",
        P1002:
          "Saldo insuficiente en la cuenta de salida. Elegí otra cuenta o reducí el monto.",
        "22023": "Revisá el monto y la fecha operativa del pago.",
      };
      return {
        status: "error",
        message:
          messages[error.code] ??
          "No se pudo registrar el pago. Verificá el historial antes de reintentar.",
      };
    }
    return {
      status: "error",
      message: error.message.includes("día operativo está cerrado")
        ? "El día operativo está cerrado. Reabrilo antes de registrar movimientos."
        : error.message.includes("supera la deuda")
          ? "El importe supera la deuda vigente. No se permiten adelantos."
          : "No se pudo registrar el movimiento.",
    };
  }

  revalidateAccountPaths(parsed.data.subagentId);
  redirect(
    `/subagentes/${parsed.data.subagentId}/cuenta-corriente?created=${id}`,
  );
}

export async function voidSubagentAccountMovementAction(formData: FormData) {
  const movementId = subagentAccountIdSchema.safeParse(
    formData.get("movementId"),
  );
  const subagentId = subagentAccountIdSchema.safeParse(
    formData.get("subagentId"),
  );
  const reason = String(formData.get("reason") ?? "").trim();

  if (!movementId.success || !subagentId.success || !reason) {
    redirect(
      `/subagentes/${String(formData.get("subagentId") ?? "")}/cuenta-corriente?voidError=validation`,
    );
  }

  const { supabase } = await requireOperator();
  const { error } = await supabase.rpc("void_subagent_account_movement", {
    p_movement_id: movementId.data,
    p_reason: reason,
  });

  if (error) {
    redirect(
      `/subagentes/${subagentId.data}/cuenta-corriente?voidError=${
        error.message.includes("día operativo está cerrado")
          ? "closed"
          : "operation"
      }`,
    );
  }

  revalidateAccountPaths(subagentId.data);
  redirect(
    `/subagentes/${subagentId.data}/cuenta-corriente?voided=${movementId.data}`,
  );
}

function revalidateAccountPaths(subagentId: string) {
  revalidatePath(`/subagentes/${subagentId}`);
  revalidatePath(`/subagentes/${subagentId}/cuenta-corriente`);
  revalidatePath("/dashboard");
  revalidatePath("/caja");
  revalidatePath("/mi-cuenta");
  revalidatePath("/reportes");
  revalidatePath("/subagentes");
}
