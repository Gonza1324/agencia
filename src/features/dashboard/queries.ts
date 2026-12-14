import { allPages } from "@/lib/pages";
import { cache } from "react";

import { requireInternalUser } from "@/features/auth/guards";
import {
  addDaysToDateKey,
  calculateExpenseForecast,
} from "@/features/dashboard/expense-forecast";
import {
  buildHistoricalOverdueAlerts,
  DEFAULT_OVERDUE_LOOKBACK_DAYS,
  getOverdueLookbackStart,
  MAX_OVERDUE_LOOKBACK_DAYS,
} from "@/features/dashboard/overdue-alerts";
import { getArgentinaDateKey, isWorkingDay } from "@/lib/operational-days";
import { canOperate } from "@/lib/permissions";
import type { UserRole } from "@/types/domain";

export const getDailyDashboard = cache(async () => {
  const now = new Date();
  const operationalDate = getArgentinaDateKey(now);
  const workingDay = isWorkingDay(now);
  const { profile, supabase, user } = await requireInternalUser();
  const userCanOperate = canOperate(profile.role as UserRole);
  const expenseHorizonDate = addDaysToDateKey(operationalDate, 7);
  const maximumAlertLookbackStart = getOverdueLookbackStart(
    operationalDate,
    MAX_OVERDUE_LOOKBACK_DAYS,
  );

  let businessDay = null;

  if (workingDay) {
    const { data, error } = userCanOperate
      ? await supabase.rpc("ensure_current_business_day")
      : await supabase
          .from("business_days")
          .select("*")
          .eq("date", operationalDate)
          .limit(1);

    if (error) {
      throw new Error(`No se pudo abrir el día operativo: ${error.message}`);
    }

    businessDay = data[0] ?? null;

    if (!businessDay && userCanOperate) {
      throw new Error("No se pudo obtener el día operativo actual.");
    }
  }

  const [
    cashReceived,
    dashboardResult,
    closureResult,
    expensesResult,
    cashSummaryResult,
    dailyReportResult,
    alertPreferencesResult,
    gapSummaryResult,
    maquinolaDashboardResult,
  ] = await Promise.all([
    supabase
      .rpc("operational_totals", {
        p_kind: "cash",
        p_from: operationalDate,
        p_to: operationalDate,
      })
      .single(),
    supabase.rpc("get_subagent_dashboard", { p_date: operationalDate }),
    businessDay
      ? supabase
          .from("cash_closures")
          .select(
            "id, status, cash_difference, bank_difference, closed_at, reopened_at",
          )
          .eq("business_day_id", businessDay.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    allPages((from, to) =>
      supabase
        .from("expense_obligations")

        .select("id, description, amount, due_date")
        .eq("status", "pending")
        .lte("due_date", expenseHorizonDate)
        .order("due_date")
        .order("id")
        .range(from, to),
    ).catch(() => null),
    supabase.rpc("get_cash_summary"),
    supabase.rpc("get_daily_report", {
      p_date: operationalDate,
    }),
    supabase
      .from("user_alert_preferences")
      .select("overdue_alerts_enabled, overdue_min_days, overdue_lookback_days")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.rpc("get_settlement_gap_summary", {
      p_from: maximumAlertLookbackStart,
      p_to: operationalDate,
    }),
    supabase.rpc("get_maquinola_dashboard", {
      p_date: operationalDate,
      p_from: maximumAlertLookbackStart,
    }),
  ]);

  if (dashboardResult.error) {
    throw new Error(
      `No se pudo cargar el dashboard: ${dashboardResult.error.message}`,
    );
  }

  if (closureResult.error) {
    throw new Error(`No se pudo cargar el estado del cierre diario.`);
  }

  if (
    cashSummaryResult.error ||
    dailyReportResult.error ||
    alertPreferencesResult.error ||
    gapSummaryResult.error ||
    maquinolaDashboardResult.error
  ) {
    throw new Error("No se pudo calcular el resumen financiero diario.");
  }

  const rows = dashboardResult.data;
  const settledToday = rows.filter(
    (row) =>
      row.dashboard_status === "settled" ||
      row.dashboard_status === "settled_with_debt",
  ).length;
  const pendingToday = rows.filter(
    (row) => row.dashboard_status === "pending",
  ).length;
  const alertPreferences = alertPreferencesResult.data ?? {
    overdue_alerts_enabled: true,
    overdue_lookback_days: DEFAULT_OVERDUE_LOOKBACK_DAYS,
    overdue_min_days: 1,
  };
  const alertRows = alertPreferences.overdue_alerts_enabled
    ? buildHistoricalOverdueAlerts(
        rows,
        gapSummaryResult.data,
        alertPreferences,
        operationalDate,
      )
    : [];
  const receivedToday = rows.reduce(
    (total, row) => total + Number(row.received_today),
    0,
  );
  const from = getOverdueLookbackStart(
    operationalDate,
    alertPreferences.overdue_lookback_days,
  );
  const maquinolaRows = maquinolaDashboardResult.data
    .map((row) => {
      const missing_dates = row.missing_dates.filter(
        (day) => day >= from && day < operationalDate,
      );
      return { ...row, missing_dates, delay_days: missing_dates.length };
    })
    .sort((a, b) => b.delay_days - a.delay_days);
  const maquinolaSettledToday = maquinolaRows.filter((row) =>
    ["settled", "settled_with_debt"].includes(row.dashboard_status),
  ).length;
  const maquinolaReceivedToday = maquinolaRows.reduce(
    (total, row) => total + Number(row.received_today),
    0,
  );
  const cashSummary = cashSummaryResult.data[0];
  const dailyFinancial = dailyReportResult.data[0];
  const availableCash = Number(cashSummary?.total_balance ?? 0);
  const expenseForecast = calculateExpenseForecast(
    expensesResult ?? [],
    availableCash,
    operationalDate,
  );

  return {
    alertStart: from,
    alertPreferences,
    expensesUnavailable: expensesResult === null,
    cashReceived: cashReceived.data?.received,
    alertCount: alertRows.length,
    alertRows,
    businessDay,
    cashSummary,
    closure: closureResult.data,
    dailyFinancial,
    expenseForecast,
    expenses: expensesResult ?? [],
    operationalDate,
    pendingToday,
    receivedToday,
    maquinolaReceivedToday,
    maquinolaRows,
    maquinolaSettledToday,
    rows,
    settledToday,
    userCanOperate,
    userIsOwner: profile.role === "owner_admin",
    workingDay,
  };
});
