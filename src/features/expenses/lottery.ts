import { expenseObligationSchema } from "./validations";

export const lotteryLabel = "Depósito a Lotería";

export function lotteryCategoryId(categories: { id: string; name: string }[]) {
  const names = categories.map(({ id, name }) => ({
    id,
    key: name
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/\s+/g, " "),
  }));
  for (const key of [
    "deposito a loteria",
    "deposito loteria",
    "deposito de loteria",
    "loteria",
    "otro egreso",
  ]) {
    const match = names.find((category) => category.key === key);
    if (match) return match.id;
  }
  return "";
}

export function parseLotteryDeposit(form: FormData, today: string) {
  return expenseObligationSchema
    .extend({
      dueDate: expenseObligationSchema.shape.dueDate
        .date("Seleccioná una fecha válida")
        .refine((date) => date > today, "Elegí una fecha posterior a hoy"),
      amount: expenseObligationSchema.shape.amount.refine(
        (amount) => amount < 1e12 && Number(amount.toFixed(2)) === amount,
        "Ingresá un monto válido con hasta dos decimales",
      ),
    })
    .safeParse({
      description: lotteryLabel,
      categoryId: form.get("categoryId"),
      amount: form.get("amount"),
      dueDate: form.get("dueDate"),
      recurrenceMonths: "",
    });
}
