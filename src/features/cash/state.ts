export type CashFormState = {
  status: "idle" | "error" | "saved";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

export const initialCashFormState: CashFormState = { status: "idle" };
