export function nextDue(date: string, months: number) {
  if (!date || !months) return null;
  const d = new Date(date + "T12:00:00Z");
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months, 1);
  const end = new Date(d);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  d.setUTCDate(Math.min(day, end.getUTCDate()));
  return d.toISOString().slice(0, 10);
}
