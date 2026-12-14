import { expect, it } from "vitest";
import { formatMoney } from "./formatters";
import { calculateSettlementAmounts } from "./commissions";
import { dailyClosureSchema } from "@/features/daily-closure/validations";
import { withBalances } from "@/features/subagent-accounts/balances";
import { nextDue } from "@/features/expenses/next-date";
import { allPages } from "./pages";
import { settlementSchema } from "@/features/settlements/validations";
it("muestra centavos y no oculta diferencias pequeñas", () => {
  expect(formatMoney(124547.5)).toContain("124.547,50");
  expect(formatMoney(0.01)).toContain("0,01");
  expect(calculateSettlementAmounts(265000, 14, 103352.5).expectedAmount).toBe(
    124547.5,
  );
  expect(calculateSettlementAmounts(10.05, 10, 0).commissionAmount).toBe(1.01);
});
it("distingue arqueos vacíos de cero", () => {
  const data = {
    businessDate: "2025-01-02",
    countedCashAmount: "0",
    reportedBankAmount: "0",
  };
  expect(dailyClosureSchema.safeParse(data).success).toBe(true);
  for (const n of ["", null, " ", "0.001"])
    expect(
      dailyClosureSchema.safeParse({ ...data, countedCashAmount: n }).success,
    ).toBe(false);
});
it("suma los pagos mixtos sin excedentes flotantes", () => {
  expect(
    settlementSchema.safeParse({
      settlementDate: "2025-01-02",
      subagentId: "00000000-0000-4000-8000-000000000001",
      salesAmount: 0.3,
      prizesPaidAmount: 0,
      expectedAmount: 0.3,
      cashAmount: 0.1,
      bankAmount: 0.2,
      paymentMethod: "mixed",
    }).success,
  ).toBe(true);
});
it("no suma anulados en saldos históricos", () => {
  expect(
    withBalances(
      [
        { amount: 0.1, direction: "credit", voided_at: null },
        { amount: 50, direction: "credit", voided_at: "void" },
        { amount: 0.3, direction: "debit", voided_at: null },
      ],
      0.2,
    ).map((m) => m.after),
  ).toEqual([0.2, 0.3, 0.3]);
});
it("ajusta el vencimiento al último día del mes", () => {
  expect(nextDue("2027-01-31", 1)).toBe("2027-02-28");
  expect(nextDue("2028-01-31", 1)).toBe("2028-02-29");
});
it("recorre más de mil registros sin recortar", async () => {
  const data = Array.from({ length: 1103 }, (_, i) => i);
  expect(
    await allPages(async (a, b) => ({
      data: data.slice(a, b + 1),
      error: null,
    })),
  ).toEqual(data);
});
