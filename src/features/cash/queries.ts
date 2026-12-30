import { pageNumber } from "@/lib/pages";
import { cache } from "react";

import { requireOperator, requireOwnerAdmin } from "@/features/auth/guards";

export const getCashPageData = cache(
  async (params: Record<string, string> = {}) => {
    const { supabase } = await requireOperator();
    const page = pageNumber(params.page);
    let query = supabase
      .from("cash_movements")
      .select(
        "*,business_day:business_days!inner(date),settlement:daily_settlements(settlement_date,subagent:subagents(name,machine_code)),unit:maquinola_settlements(settlement_date),account:cash_accounts(id,name,type),category:cash_categories(id,name,type)",
        { count: "exact" },
      );
    if (params.account && /^[a-f0-9-]{36}$/.test(params.account))
      query = query.eq("cash_account_id", params.account);
    if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date))
      query = query.eq("business_day.date", params.date);
    if (params.origin === "settlements")
      query = query
        .or(
          "related_settlement_id.not.is.null,related_maquinola_settlement_id.not.is.null",
        )
        .is("voided_at", null);
    if (params.origin === "counts")
      query = query.not("cash_count_id", "is", null);
    if (params.origin === "manual")
      query = query
        .is("cash_count_id", null)
        .is("related_settlement_id", null)
        .is("related_maquinola_settlement_id", null)
        .is("related_expense_obligation_id", null)
        .is("related_subagent_account_movement_id", null);
    if (params.origin === "expenses")
      query = query.not("related_expense_obligation_id", "is", null);
    if (
      [
        "income",
        "expense",
        "adjustment",
        "withdrawal",
        "transfer",
        "credit_payout",
      ].includes(params.type)
    )
      query = query.eq(
        "type",
        params.type as
          | "income"
          | "expense"
          | "adjustment"
          | "withdrawal"
          | "transfer"
          | "credit_payout",
      );
    const [balances, movementsResult] = await Promise.all([
      getCashBalances(),
      query
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * 40, page * 40 - 1),
    ]);

    if (movementsResult.error) {
      throw new Error(
        `No se pudieron cargar los movimientos: ${movementsResult.error.message}`,
      );
    }

    return {
      ...balances,
      page,
      total: movementsResult.count ?? 0,
      movements: movementsResult.data,
    };
  },
);

export const getCashCategories = cache(async () => {
  const { supabase } = await requireOwnerAdmin();
  const { data, error } = await supabase
    .from("cash_categories")
    .select("*")
    .order("type")
    .order("name");

  if (error) {
    throw new Error(`No se pudieron cargar las categorías: ${error.message}`);
  }

  return data;
});

export const getCashMovementOptions = cache(async () => {
  const { supabase } = await requireOperator();
  const [accounts, categories] = await Promise.all([
    supabase
      .from("cash_accounts")
      .select("id, name, type")
      .eq("status", "active")
      .order("name"),
    supabase
      .from("cash_categories")
      .select("id, name, type")
      .eq("status", "active")
      .order("type")
      .order("name"),
  ]);
  if (accounts.error || categories.error)
    throw new Error("No se pudo cargar la configuración de Caja.");
  return { accounts: accounts.data, categories: categories.data };
});

export const getCashBalances = cache(async () => {
  const { supabase, profile } = await requireOperator();
  const [{ data, error }, options] = await Promise.all([
    supabase.rpc("get_cash_summary").single(),
    getCashMovementOptions(),
  ]);
  if (error) throw new Error("No se pudieron calcular los saldos de Caja.");
  return { ...options, summary: data, owner: profile.role === "owner_admin" };
});
