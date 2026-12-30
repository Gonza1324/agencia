import { getArgentinaDateKey } from "@/lib/operational-days";
import { cache } from "react";

import { requireOperator } from "@/features/auth/guards";

export const getExpensePageData = cache(
  async (status: "paid" | "cancelled" | "pending" = "pending", page = 1) => {
    const { supabase } = await requireOperator();
    const today = getArgentinaDateKey();
    const [totals, obligationsResult, accountsResult, categoriesResult] =
      await Promise.all([
        supabase
          .rpc("operational_totals", {
            p_kind: "expenses",
            p_from: today,
            p_to: today,
          })
          .single(),
        supabase
          .from("expense_obligations")
          .select(
            "*, category:cash_categories(id, name), paid_account:cash_accounts(id, name), payments:cash_movements!cash_movements_related_expense_obligation_id_fkey(amount,account:cash_accounts(name,type))",
            { count: "exact" },
          )
          .eq("status", status)
          .order("due_date")
          .order("id")
          .range((page - 1) * 40, page * 40 - 1),
        supabase
          .from("cash_accounts")
          .select("id, name, type")
          .eq("status", "active")
          .order("name"),
        supabase
          .from("cash_categories")
          .select("id, name")
          .eq("type", "expense")
          .eq("status", "active")
          .order("name"),
      ]);

    if (
      !totals.data ||
      obligationsResult.error ||
      accountsResult.error ||
      categoriesResult.error
    ) {
      throw new Error("No se pudieron cargar los gastos y obligaciones.");
    }

    return {
      summary: totals.data,
      total: obligationsResult.count ?? 0,
      accounts: accountsResult.data,
      categories: categoriesResult.data,
      obligations: obligationsResult.data,
    };
  },
);

export const getExpenseObligationForEdit = cache(async (id: string) => {
  const { supabase } = await requireOperator();
  const { data, error } = await supabase
    .from("expense_obligations")
    .select(
      "id, amount, category_id, description, due_date, notes, recurrence_months, status",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error("No se pudo cargar la obligación.");
  }

  return data;
});
