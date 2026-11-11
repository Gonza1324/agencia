import { describe, expect, it } from "vitest";

import { resolveMaquinolaSettlementPrefill } from "@/features/maquinolas/prefill";

describe("maquinola settlement prefill", () => {
  const activeMaquinolaIds = ["11111111-1111-4111-8111-111111111111"];

  it("accepts an active Maquinola and a past operational date", () => {
    expect(
      resolveMaquinolaSettlementPrefill(
        {
          date: "2026-09-24",
          maquinola: "11111111-1111-4111-8111-111111111111",
        },
        activeMaquinolaIds,
        "2026-10-08",
      ),
    ).toEqual({
      maquinolaId: "11111111-1111-4111-8111-111111111111",
      settlementDate: "2026-09-24",
    });
  });

  it("ignores inactive Maquinolas and invalid dates", () => {
    expect(
      resolveMaquinolaSettlementPrefill(
        {
          date: "2026-10-11",
          maquinola: "22222222-2222-4222-8222-222222222222",
        },
        activeMaquinolaIds,
        "2026-10-08",
      ),
    ).toEqual({ maquinolaId: undefined, settlementDate: undefined });
  });

  it("rejects future dates", () => {
    expect(
      resolveMaquinolaSettlementPrefill(
        { date: "2026-10-09" },
        activeMaquinolaIds,
        "2026-10-08",
      ).settlementDate,
    ).toBeUndefined();
  });
});
