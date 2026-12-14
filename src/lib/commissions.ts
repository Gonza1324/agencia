export function calculateSettlementAmounts(
  salesAmount: number | null,
  commissionPercentage: number,
  prizesPaidAmount: number | null,
) {
  if (salesAmount === null || !Number.isFinite(salesAmount)) {
    return {
      commissionAmount: null,
      creditBalanceAmount: 0,
      expectedAmount: null,
    };
  }

  // Round half up once, in cents, as numeric(14,2) does in PostgreSQL.
  const sales = Math.round(salesAmount * 100);
  const rate = Math.round(commissionPercentage * 100);
  const fee =
    Math.floor(sales / 10000) * rate +
    Math.round(((sales % 10000) * rate) / 10000);
  const commissionAmount = fee / 100;
  const netAmount =
    (sales - fee - Math.round((prizesPaidAmount ?? 0) * 100)) / 100;
  const expectedAmount = Math.max(netAmount, 0);
  const creditBalanceAmount = Math.max(-netAmount, 0);

  return { commissionAmount, creditBalanceAmount, expectedAmount };
}

export function calculateRemainingPayment(
  expectedAmount: number,
  otherPaymentAmount: number,
) {
  return (
    Math.round(
      (Math.max(expectedAmount - otherPaymentAmount, 0) + Number.EPSILON) * 100,
    ) / 100
  );
}
