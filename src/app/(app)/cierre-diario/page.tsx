import { redirect } from "next/navigation";
export default async function LegacyClosurePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  redirect(
    "/caja?view=arqueo" + (date ? "&date=" + encodeURIComponent(date) : ""),
  );
}
