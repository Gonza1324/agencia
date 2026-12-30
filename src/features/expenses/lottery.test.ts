import { describe, expect, it } from "vitest";
import { lotteryCategoryId, parseLotteryDeposit } from "./lottery";

const categoryId = "11111111-1111-4111-8111-111111111111";
function deposit(date = "2027-01-01", amount = "125000.50") {
  const form = new FormData();
  form.set("categoryId", categoryId);
  form.set("dueDate", date);
  form.set("amount", amount);
  form.set("description", "Otra obligación");
  form.set("recurrenceMonths", "1");
  return parseLotteryDeposit(form, "2026-12-31");
}

describe("Depósito a Lotería", () => {
  it("preselects a lottery expense even if another expense comes first", () => {
    const other = { id: "other", name: "Otro egreso" };
    expect(
      lotteryCategoryId([
        other,
        { id: categoryId, name: "DEPOSITO A LOTERIA" },
      ]),
    ).toBe(categoryId);
    expect(lotteryCategoryId([other])).toBe("other");
    expect(lotteryCategoryId([{ id: "a", name: "Alquiler" }])).toBe("");
  });
  it("creates only the requested one-off obligation", () => {
    expect(deposit()).toEqual({
      success: true,
      data: {
        description: "Depósito a Lotería",
        categoryId,
        amount: 125000.5,
        dueDate: "2027-01-01",
        recurrenceMonths: undefined,
      },
    });
  });
  it.each(["2026-12-30", "2026-12-31", "2027-02-29", ""])(
    "rejects %s as a future date",
    (date) => {
      expect(deposit(date).success).toBe(false);
    },
  );
  it.each(["0", "-10", "0.001", "1000000000000", ""])(
    "rejects an invalid amount of %s",
    (amount) => {
      expect(deposit(undefined, amount).success).toBe(false);
    },
  );
});
