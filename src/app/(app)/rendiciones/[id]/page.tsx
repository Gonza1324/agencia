import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { getSettlementById } from "@/features/settlements/queries";
import { VoidSettlementForm } from "@/features/settlements/void-settlement-form";
import { formatDateKey } from "@/lib/formatters";
import { Receipt } from "@/components/ui/receipt";
import { cn } from "@/lib/utils";

type SettlementDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    created?: string;
    filters?: string;
    updated?: string;
    voided?: string;
  }>;
};

export default async function SettlementDetailPage({
  params,
  searchParams,
}: SettlementDetailPageProps) {
  const { id } = await params;
  const notices = await searchParams;
  const settlement = await getSettlementById(id);

  if (!settlement) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <Link
            href={
              notices.filters
                ? "/rendiciones?" + new URLSearchParams(notices.filters)
                : "/rendiciones"
            }
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← Volver a rendiciones
          </Link>
          <h1 className="mt-2 text-3xl font-semibold">
            {settlement.subagent.name}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {formatDateKey(settlement.settlement_date)} · Máquina{" "}
            {settlement.subagent.machine_code}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge
            variant={
              settlement.status === "settled"
                ? "success"
                : settlement.status === "voided"
                  ? "muted"
                  : "warning"
            }
          >
            {settlement.status === "settled"
              ? "Rendida"
              : settlement.status === "settled_with_debt"
                ? "Rendida con deuda"
                : "Anulada"}
          </Badge>
          {settlement.status !== "voided" ? (
            <Link
              href={`/rendiciones/${settlement.id}/editar`}
              className={cn(buttonVariants({ variant: "secondary" }))}
            >
              Corregir
            </Link>
          ) : null}
        </div>
      </header>

      {notices.created || notices.updated || notices.voided ? (
        <p
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {notices.created
            ? "La rendición se registró correctamente."
            : notices.updated
              ? "La corrección se guardó."
              : "La rendición y sus movimientos fueron anulados."}
        </p>
      ) : null}

      <Receipt data={settlement} />
      <div className="flex flex-wrap gap-4">
        <Link
          className="text-primary underline"
          href={`/subagentes/${settlement.subagent_id}/cuenta-corriente`}
        >
          Cuenta corriente
        </Link>
        <Link className="text-primary underline" href="/rendiciones/nueva">
          Cargar otra rendición
        </Link>
      </div>
      {settlement.status !== "voided" ? (
        <VoidSettlementForm id={settlement.id} />
      ) : (
        <section className="rounded-lg border bg-muted p-5">
          <h2 className="font-semibold">Rendición anulada</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Motivo: {settlement.void_reason}
          </p>
        </section>
      )}
    </div>
  );
}

export const metadata = { title: "Detalle de rendición" };
