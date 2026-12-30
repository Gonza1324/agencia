import { describe, expect, it } from "vitest";

import {
  cancelExpenseObligationSchema,
  expenseObligationSchema,
  payExpenseSchema,
} from "@/features/expenses/validations";

describe("expenseObligationSchema", () => {
  it("accepts a recurring expense", () => {
    expect(
      expenseObligationSchema.safeParse({
        description: "Alquiler",
        categoryId: "11111111-1111-4111-8111-111111111111",
        amount: "250000",
        dueDate: "2026-08-10",
        recurrenceMonths: "1",
        notes: "",
      }).success,
    ).toBe(true);
  });
});

describe("payExpenseSchema", () => {
  const split = {
    obligationId: "11111111-1111-4111-8111-111111111111",
    businessDate: "2026-08-03",
    cashAccountId: "22222222-2222-4222-8222-222222222222",
    bankAccountId: "33333333-3333-4333-8333-333333333333",
    cashAmount: "55000.12",
    bankAmount: "44999.88",
  };
  it.each([
    split,
    { ...split, bankAmount: "0", bankAccountId: undefined },
    { ...split, cashAmount: "0", cashAccountId: undefined },
  ])("accepts payment with the matching accounts: %o", (payment) => {
    expect(payExpenseSchema.safeParse(payment).success).toBe(true);
  });
  it.each([
    { businessDate: "2026-08-02" },
    { bankAmount: "-1" },
    { cashAmount: "1.234" },
    { cashAccountId: undefined },
    { bankAccountId: undefined },
    { bankAccountId: split.cashAccountId },
    { cashAmount: "0" },
    {
      cashAmount: "0",
      bankAmount: "0",
      cashAccountId: undefined,
      bankAccountId: undefined,
    },
  ])("rejects invalid payments: %o", (changes) => {
    expect(payExpenseSchema.safeParse({ ...split, ...changes }).success).toBe(
      false,
    );
  });
});

describe("cancelExpenseObligationSchema", () => {
  it("requires a meaningful cancellation reason", () => {
    expect(
      cancelExpenseObligationSchema.safeParse({
        obligationId: "11111111-1111-4111-8111-111111111111",
        reason: "  ",
      }).success,
    ).toBe(false);
    expect(
      cancelExpenseObligationSchema.safeParse({
        obligationId: "11111111-1111-4111-8111-111111111111",
        reason: "Se rescindió el servicio",
      }).success,
    ).toBe(true);
  });
});
