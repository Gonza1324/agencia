import { describe, expect, it } from "vitest";

import { subagentAccountMovementSchema } from "@/features/subagent-accounts/validations";

const baseMovement = {
  businessDate: "2026-07-30",
  subagentId: "11111111-1111-4111-8111-111111111111",
  amount: "100",
};

describe("subagentAccountMovementSchema", () => {
  const payout = {
    ...baseMovement,
    type: "credit_payout",
    payoutId: "22222222-2222-4222-8222-222222222222",
    cashAccountId: "33333333-3333-4333-8333-333333333333",
    amount: "2285055.78",
    notes: "",
  };

  it("accepts a payout with cents and no note", () => {
    expect(subagentAccountMovementSchema.parse(payout).amount).toBe(2285055.78);
  });

  it.each([
    { payoutId: undefined },
    { cashAccountId: "" },
    { cashAccountId: "invalida" },
    { amount: "0" },
    { amount: "-1" },
    { amount: "1.111" },
    { businessDate: "2026-12-20" },
  ])("rejects invalid payout fields %j", (override) => {
    expect(
      subagentAccountMovementSchema.safeParse({ ...payout, ...override })
        .success,
    ).toBe(false);
  });

  it("requires a cash account for debt payments", () => {
    expect(
      subagentAccountMovementSchema.safeParse({
        ...baseMovement,
        type: "debt_payment",
        cashAccountId: "",
        notes: "",
      }).success,
    ).toBe(false);
  });

  it("requires a reason for compensations and adjustments", () => {
    expect(
      subagentAccountMovementSchema.safeParse({
        ...baseMovement,
        type: "compensation",
        cashAccountId: "",
        notes: "",
      }).success,
    ).toBe(false);
  });

  it("accepts a documented adjustment", () => {
    expect(
      subagentAccountMovementSchema.safeParse({
        ...baseMovement,
        type: "positive_adjustment",
        cashAccountId: "",
        notes: "Corrección autorizada",
      }).success,
    ).toBe(true);
  });
});
