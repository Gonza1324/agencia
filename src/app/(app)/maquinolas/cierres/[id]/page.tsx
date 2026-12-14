import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { getMaquinolaSettlementById } from "@/features/maquinolas/queries";
import { VoidMaquinolaSettlementForm } from "@/features/maquinolas/void-maquinola-settlement-form";
import { formatDateKey } from "@/lib/formatters";
import { Receipt } from "@/components/ui/receipt";
import { cn } from "@/lib/utils";

export default async function MaquinolaSettlementDetailPage({
  params,
  searchParams,
}: {
  searchParams: Promise<{
    created?: string;
    filters?: string;
    updated?: string;
    voided?: string;
  }>;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getMaquinolaSettlementById(id);
  const settlement = result?.settlement;
  if (!settlement) notFound();
  const notices = await searchParams;
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:justify-between">
        <div>
          <Link
            href={
              notices.filters
                ? "/maquinolas?" + new URLSearchParams(notices.filters)
                : "/maquinolas?view=historial"
            }
            className="text-sm text-muted-foreground"
          >
            ← Volver a Maquinolas
          </Link>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-3xl font-semibold">
              Cierre {settlement.maquinola.number}
            </h1>
            <Badge
              variant={
                settlement.status === "voided"
                  ? "muted"
                  : settlement.status === "settled_with_debt"
                    ? "warning"
                    : "success"
              }
            >
              {settlement.status === "voided"
                ? "Anulado"
                : settlement.status === "settled_with_debt"
                  ? "Con deuda"
                  : "Rendido"}
            </Badge>
          </div>
          <p className="mt-2 text-muted-foreground">
            {formatDateKey(settlement.settlement_date)} ·{" "}
            {settlement.subagent.name}
          </p>
        </div>
        {result.userIsOwner && settlement.status !== "voided" ? (
          <Link
            href={`/maquinolas/cierres/${id}/editar`}
            className={cn(buttonVariants())}
          >
            Corregir cierre
          </Link>
        ) : null}
      </header>
      {(notices.created || notices.updated || notices.voided) && (
        <p role="status">
          {notices.voided
            ? "Cierre anulado"
            : notices.updated
              ? "Corrección guardada"
              : "Cierre registrado"}{" "}
          · {settlement.maquinola.number} ·{" "}
          {formatDateKey(settlement.settlement_date)}
        </p>
      )}
      <Receipt data={settlement} />
      <div className="flex flex-wrap gap-4">
        <Link
          className="text-primary underline"
          href={`/subagentes/${settlement.subagent_id}/cuenta-corriente`}
        >
          Cuenta corriente
        </Link>
        <Link
          className="text-primary underline"
          href="/maquinolas/cierres/nuevo"
        >
          Cargar otro cierre
        </Link>
      </div>
      {result.userIsOwner && settlement.status !== "voided" ? (
        <VoidMaquinolaSettlementForm id={settlement.id} />
      ) : null}
    </div>
  );
}

export const metadata = { title: "Detalle de cierre" };
