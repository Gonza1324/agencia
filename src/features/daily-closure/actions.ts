"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireOperator } from "@/features/auth/guards";
import type { DailyClosureFormState } from "@/features/daily-closure/state";
import {
  cashSnapshotSchema,
  countSchema,
  reopenBusinessDaySchema,
} from "@/features/daily-closure/validations";

function staleError(code: string) {
  return {
    status: "error" as const,
    message:
      code === "40001" || code === "23505"
        ? "Los saldos cambiaron o ya se guardó este arqueo. Actualizá la página y revisá los importes."
        : code === "55000"
          ? "La caja ya está cerrada. Actualizá la página."
          : "No se pudo guardar. Verificá la fecha, los importes y el estado de la caja.",
  };
}

export async function recordCashCountAction(
  _: DailyClosureFormState,
  formData: FormData,
): Promise<DailyClosureFormState> {
  const parsed = countSchema.safeParse({
    ...Object.fromEntries(formData),
    confirmed: formData.get("confirmed") === "yes",
  });
  if (!parsed.success)
    return {
      status: "error",
      message: "Revisá los importes, la nota y la confirmación.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  const x = parsed.data;
  const { supabase, profile } = await requireOperator();
  if (
    (x.countedCashAmount !== x.expectedCash ||
      x.reportedBankAmount !== x.expectedBank) &&
    profile.role !== "owner_admin"
  )
    return {
      status: "error",
      message: "Solo un dueño puede confirmar diferencias.",
    };
  const { data: id, error } = await supabase.rpc("record_cash_count", {
    p_id: x.requestId,
    p_date: x.businessDate,
    p_expected_cash: x.expectedCash,
    p_expected_bank: x.expectedBank,
    p_cash: x.countedCashAmount,
    p_bank: x.reportedBankAmount,
    p_note: x.note ?? "",
    p_confirm: x.confirmed,
  });
  if (error) return staleError(error.code);
  revalidateClosurePaths();
  redirect("/caja?view=arqueo&date=" + x.businessDate + "&saved=" + id);
}

export async function closeBusinessDayAction(
  _: DailyClosureFormState,
  formData: FormData,
): Promise<DailyClosureFormState> {
  const parsed = cashSnapshotSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success || formData.get("finish") !== "yes")
    return { status: "error", message: "Confirmá el cierre de jornada." };
  const x = parsed.data;
  const { supabase } = await requireOperator();
  const { data: id, error } = await supabase.rpc("finish_cash_day", {
    p_date: x.businessDate,
    p_expected_cash: x.expectedCash,
    p_expected_bank: x.expectedBank,
  });
  if (error) return staleError(error.code);
  revalidateClosurePaths();
  redirect("/caja?view=cierre&date=" + x.businessDate + "&closed=" + id);
}

export async function reopenBusinessDayAction(
  _previousState: DailyClosureFormState,
  formData: FormData,
): Promise<DailyClosureFormState> {
  const parsed = reopenBusinessDaySchema.safeParse({
    businessDate: formData.get("businessDate"),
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
  const { data: id, error } = await supabase.rpc("reopen_business_day", {
    p_business_date: parsed.data.businessDate,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return {
      status: "error",
      message: "No se pudo reabrir el día.",
    };
  }

  revalidateClosurePaths();
  redirect(`/caja?view=cierre&date=${parsed.data.businessDate}&reopened=${id}`);
}

function revalidateClosurePaths() {
  revalidatePath("/cierre-diario");
  revalidatePath("/dashboard");
  revalidatePath("/reportes");
  revalidatePath("/maquinolas");
  revalidatePath("/caja");
  revalidatePath("/rendiciones");
}
