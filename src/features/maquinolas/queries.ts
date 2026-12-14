import { cache } from "react";

import {
  requireInternalUser,
  requireOperator,
  requireOwnerAdmin,
} from "@/features/auth/guards";
import { maquinolaIdSchema } from "@/features/maquinolas/validations";

export const getMaquinolas = cache(async () => {
  const { supabase } = await requireOperator();
  const { data, error } = await supabase
    .from("maquinolas")
    .select("*, subagent:subagents(id, name, machine_code, status)")
    .order("status")
    .order("number");
  if (error)
    throw new Error(`No se pudieron cargar las Maquinolas: ${error.message}`);
  return data;
});

export const getMaquinolaById = cache(async (id: string) => {
  const parsed = maquinolaIdSchema.safeParse(id);
  if (!parsed.success) return null;
  const { supabase } = await requireOperator();
  const { data, error } = await supabase
    .from("maquinolas")
    .select("*, subagent:subagents(id, name, machine_code, status)")
    .eq("id", parsed.data)
    .maybeSingle();
  if (error)
    throw new Error(`No se pudo cargar la Maquinola: ${error.message}`);
  return data;
});

export const getActiveSubagentsForMaquinola = cache(async () => {
  const { supabase } = await requireOperator();
  const { data, error } = await supabase
    .from("subagents")
    .select("id, name, machine_code")
    .eq("status", "active")
    .order("name");
  if (error) throw new Error("No se pudieron cargar los Subagentes.");
  return data;
});

export const getUnitGaps = cache(async (from: string, today: string) => {
  const { supabase } = await requireOperator();
  const { data, error } = await supabase.rpc("get_maquinola_dashboard", {
    p_from: from,
    p_date: today,
  });
  if (error) throw new Error("No se pudieron consultar los faltantes");
  return data;
});
export async function getMaquinolaSettlements(
  page: number,
  ids?: string[],
  from = "0001-01-01",
  to = "9999-12-31",
  status = "all",
) {
  const { supabase } = await requireOperator();
  let q = supabase
    .from("maquinola_settlements")
    .select(
      "id,maquinola_id,sales_amount,prizes_paid_amount,settlement_date,received_amount,status,maquinola:maquinolas(number),subagent:subagents(name)",
      { count: "exact" },
    )
    .gte("settlement_date", from)
    .lte("settlement_date", to);
  if (ids) q = q.in("maquinola_id", ids);
  if (status === "active") q = q.neq("status", "voided");
  else if (status === "voided") q = q.eq("status", "voided");
  const [r, t] = await Promise.all([
    q
      .order("settlement_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range((page - 1) * 40, page * 40 - 1),
    supabase
      .rpc("operational_totals", {
        p_kind: "unit",
        p_from: from,
        p_to: to,
        p_status: status,
        p_ids: ids,
      })
      .single(),
  ]);
  if (!r.data || !t.data) throw new Error("No se pudieron cargar los cierres.");
  return { items: r.data, total: r.count ?? 0, summary: t.data };
}
export const getMaquinolaSettlementById = cache(async (id: string) => {
  const parsed = maquinolaIdSchema.safeParse(id);
  if (!parsed.success) return null;
  const { profile, supabase } = await requireInternalUser();
  const { data, error } = await supabase
    .from("maquinola_settlements")
    .select(
      "*, maquinola:maquinolas(id, number), subagent:subagents(id, name), payments:maquinola_settlement_payments(*)",
    )
    .eq("id", parsed.data)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar el cierre: ${error.message}`);
  return { settlement: data, userIsOwner: profile.role === "owner_admin" };
});

export const getMaquinolasForSettlement = cache(async () => {
  const { supabase } = await requireOperator();
  const { data, error } = await supabase
    .from("maquinolas")
    .select("id, number, subagent:subagents(id, name, status)")
    .eq("status", "active")
    .order("number");
  if (error) throw new Error("No se pudieron cargar las Maquinolas activas.");
  return data.filter((item) => item.subagent.status === "active");
});

export const getMaquinolaSettlementForEdit = cache(async (id: string) => {
  await requireOwnerAdmin();
  return getMaquinolaSettlementById(id);
});
