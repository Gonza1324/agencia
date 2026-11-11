type MaquinolaSettlementPrefillParams = {
  date?: string | string[];
  maquinola?: string | string[];
};

const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/;

function isValidOperationalDate(value: unknown, today: string) {
  if (typeof value !== "string" || !dateKeyPattern.test(value)) {
    return false;
  }

  const date = new Date(`${value}T12:00:00Z`);

  return (
    date.toISOString().slice(0, 10) === value &&
    date.getUTCDay() !== 0 &&
    value <= today
  );
}

export function resolveMaquinolaSettlementPrefill(
  params: MaquinolaSettlementPrefillParams,
  activeMaquinolaIds: string[],
  today: string,
) {
  const maquinolaId =
    typeof params.maquinola === "string" &&
    activeMaquinolaIds.includes(params.maquinola)
      ? params.maquinola
      : undefined;
  const settlementDate = isValidOperationalDate(params.date, today)
    ? (params.date as string)
    : undefined;

  return { maquinolaId, settlementDate };
}
