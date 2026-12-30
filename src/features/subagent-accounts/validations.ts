import { z } from "zod";

export const manualAccountMovementTypes = [
  "debt_payment",
  "credit_payout",
  "positive_adjustment",
  "negative_adjustment",
  "compensation",
] as const;

export const subagentAccountMovementSchema = z
  .object({
    businessDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Seleccioná una fecha válida")
      .refine(
        (value) => new Date(`${value}T12:00:00Z`).getUTCDay() !== 0,
        "El domingo no es un día operativo",
      ),
    subagentId: z.string().uuid("Subagente inválido"),
    payoutId: z.string().uuid().optional(),
    type: z.enum(manualAccountMovementTypes),
    amount: z.preprocess(
      (value) => Number(value),
      z.number().finite().positive("El monto debe ser mayor a cero"),
    ),
    cashAccountId: z
      .string()
      .optional()
      .transform((value) => value || undefined),
    notes: z
      .string()
      .trim()
      .max(500, "La nota puede tener hasta 500 caracteres")
      .optional()
      .transform((value) => value || undefined),
  })
  .superRefine((value, context) => {
    const payout = value.type === "credit_payout";
    const movesCash = payout || value.type === "debt_payment";
    if (payout && !value.payoutId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Actualizá la página antes de pagar",
        path: ["type"],
      });
    }
    if (
      payout &&
      (!Number.isSafeInteger(Math.round(value.amount * 100)) ||
        value.amount >= 1e12 ||
        Number(value.amount.toFixed(2)) !== value.amount)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Ingresá un monto válido con hasta dos decimales",
        path: ["amount"],
      });
    }
    if (
      movesCash &&
      !z.string().uuid().safeParse(value.cashAccountId).success
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: payout
          ? "Seleccioná de dónde sale el pago"
          : "Seleccioná la cuenta donde ingresó el pago",
        path: ["cashAccountId"],
      });
    }

    if (!movesCash && !value.notes) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "El ajuste o compensación requiere una nota",
        path: ["notes"],
      });
    }
  });

export const subagentAccountIdSchema = z.string().uuid();

export type SubagentAccountMovementInput = z.infer<
  typeof subagentAccountMovementSchema
>;
