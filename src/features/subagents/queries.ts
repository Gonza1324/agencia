import { getArgentinaDateKey } from "@/lib/operational-days";
import { getOverdueLookbackStart } from "@/features/dashboard/overdue-alerts";
import { getUnitGaps } from "@/features/maquinolas/queries";
import { getSettlementGapSummary } from "@/features/settlements/queries";
import { cache } from "react";
import { requireOperator } from "@/features/auth/guards";
import { subagentIdSchema } from "@/features/subagents/validations";
import type { Tables } from "@/types/database";

export type Subagent = Tables<"subagents">;

export const getSubagents = cache(async () => {
  const { supabase } = await requireOperator();
  const { data, error } = await supabase
    .from("subagents")
    .select("*")
    .order("status", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`No se pudieron cargar los Subagentes: ${error.message}`);
  }

  return data;
});

export const getSubagentById = cache(async (id: string) => {
  const parsedId = subagentIdSchema.safeParse(id);

  if (!parsedId.success) {
    return null;
  }

  const { supabase } = await requireOperator();
  const { data, error } = await supabase
    .from("subagents")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo cargar el Subagente: ${error.message}`);
  }

  return data;
});

export const getSubagentAuditLog = cache(async (id: string) => {
  const parsedId = subagentIdSchema.safeParse(id);

  if (!parsedId.success) {
    return [];
  }

  const { supabase } = await requireOperator();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, action, created_at, old_values, new_values")
    .eq("entity_type", "subagent")
    .eq("entity_id", parsedId.data)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    throw new Error(`No se pudo cargar la auditoría: ${error.message}`);
  }

  return data;
});

export const getTracking = cache(async () => {
  const { supabase } = await requireOperator();
  const today = getArgentinaDateKey(),
    from = getOverdueLookbackStart(today, 45);
  const [gaps, units, balances] = await Promise.all([
    getSettlementGapSummary(from, today),
    getUnitGaps(from, today),
    supabase.rpc("get_subagent_dashboard", { p_date: today }),
  ]);
  if (!balances.data) throw new Error("Saldos no disponibles");
  const result = new Map(
    balances.data.map((r) => {
      const dates =
        gaps.find((g) => g.subagent_id === r.subagent_id)?.missing_dates ?? [];
      const machines = units.filter((u) => u.subagent_id === r.subagent_id);
      return [
        r.subagent_id,
        {
          dates,
          machines,
          balance: r.known_balance,
          count: dates.length + machines.reduce((n, u) => n + u.delay_days, 0),
        },
      ] as const;
    }),
  );
  return result;
});
