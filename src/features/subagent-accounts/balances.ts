// Input is newest first. Voided entries have no effect on the active ledger.
export function withBalances<
  T extends { amount: number; direction: string; voided_at: string | null },
>(entries: T[], balance: number) {
  let running = Math.round(balance * 100);
  return entries.map((m) => {
    const after = running / 100;
    if (!m.voided_at)
      running -=
        (m.direction === "debit" ? 1 : -1) * Math.round(m.amount * 100);
    return { ...m, after };
  });
}
