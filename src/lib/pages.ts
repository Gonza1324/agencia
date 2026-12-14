export function pageNumber(page?: string) {
  return Math.min(1000000, Math.max(1, Number.parseInt(page ?? "") || 1));
}
export async function allPages<T>(
  fetchPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (;;) {
    const page = await fetchPage(rows.length, rows.length + 499);
    if (page.error || !page.data)
      throw new Error("No se pudo completar el historial.");
    rows.push(...page.data);
    if (page.data.length < 500) return rows;
  }
}
