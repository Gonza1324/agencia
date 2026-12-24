import { describe, expect, it } from "vitest";

import {
  dailyClosureSchema,
  countSchema,
  reopenBusinessDaySchema,
} from "@/features/daily-closure/validations";

describe("daily closure validations", () => {
  it("rejects negative reported balances", () => {
    expect(
      dailyClosureSchema.safeParse({
        businessDate: "2026-07-30",
        countedCashAmount: "-1",
        reportedBankAmount: "0",
        note: "",
      }).success,
    ).toBe(false);
  });

  it("rejects Sundays and future dates", () => {
    expect(
      dailyClosureSchema.safeParse({
        businessDate: "2026-07-26",
        countedCashAmount: "0",
        reportedBankAmount: "0",
        note: "",
      }).success,
    ).toBe(false);
    expect(
      dailyClosureSchema.safeParse({
        businessDate: "2999-01-01",
        countedCashAmount: "0",
        reportedBankAmount: "0",
        note: "",
      }).success,
    ).toBe(false);
  });

  it("requires a meaningful reopening reason", () => {
    expect(
      reopenBusinessDaySchema.safeParse({
        businessDate: "2026-07-30",
        reason: "x",
      }).success,
    ).toBe(false);
  });
});

describe("arqueo independiente del cierre", () => {
  const count = {
    businessDate: "2025-01-02",
    requestId: "00000000-0000-4000-8000-000000000001",
    countedCashAmount: "10.01",
    reportedBankAmount: "0",
    expectedCash: "10.01",
    expectedBank: "0",
    confirmed: false,
  };
  it("no pide un ajuste si los dos saldos coinciden", () =>
    expect(countSchema.safeParse(count).success).toBe(true));
  it("exige nota y confirmación incluso por un centavo", () => {
    const diff = { ...count, expectedBank: "0.01" };
    expect(
      countSchema.safeParse({ ...diff, confirmed: true, note: "  " }).success,
    ).toBe(false);
    expect(countSchema.safeParse({ ...diff, note: "Diferencia" }).success).toBe(
      false,
    );
    expect(
      countSchema.safeParse({ ...diff, note: "Diferencia", confirmed: true })
        .success,
    ).toBe(true);
  });
  it("exige identificar el conteo y ambos saldos de referencia", () => {
    for (const k of ["requestId", "expectedCash", "expectedBank"])
      expect(countSchema.safeParse({ ...count, [k]: "" }).success).toBe(false);
  });
});
