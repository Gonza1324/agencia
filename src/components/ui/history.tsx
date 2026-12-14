import Link from "next/link";
import { formatDateKey } from "@/lib/formatters";
import { buttonVariants } from "./button";
export function MissingDates({
  dates,
  href,
  preview = 2,
}: {
  dates: string[];
  href?: string;
  preview?: number;
}) {
  if (!dates.length) return null;
  const links = (list: string[]) => (
    <div className="flex flex-wrap gap-2">
      {list.map((d) =>
        href ? (
          <Link
            key={d}
            className="inline-flex min-h-11 items-center rounded-md border bg-card px-3 text-sm font-medium text-primary hover:underline"
            href={href + "&date=" + d}
            prefetch={false}
          >
            Cargar {formatDateKey(d)}
          </Link>
        ) : (
          <span key={d}>{formatDateKey(d)}</span>
        ),
      )}
    </div>
  );
  const sorted = [...dates].sort();
  const remaining = sorted.length - preview;
  return (
    <div>
      {links(sorted.slice(0, preview))}
      {remaining > 0 && (
        <details>
          <summary>
            Ver {remaining} {remaining === 1 ? "fecha" : "fechas"} más
          </summary>
          {links(sorted.slice(preview))}
        </details>
      )}
    </div>
  );
}
export function Pager({
  page,
  total,
  base,
  size = 40,
}: {
  page: number;
  total: number;
  base: string;
  size?: number;
}) {
  const url = (n: number) => {
    const [path, query] = base.split("?");
    const params = new URLSearchParams(query);
    params.set("page", String(n));
    return path + "?" + params;
  };
  if (total <= size && page === 1) return null;
  return (
    <nav
      aria-label="Páginas"
      className="flex flex-wrap items-center justify-between gap-2 p-3"
    >
      {page > 1 && (
        <Link
          className={buttonVariants({ variant: "secondary" })}
          href={url(page - 1)}
        >
          Anterior
        </Link>
      )}
      <span>
        {total} registros · Página {page}
      </span>
      {page * size < total && (
        <Link
          className={buttonVariants({ variant: "secondary" })}
          href={url(page + 1)}
        >
          Siguiente
        </Link>
      )}
    </nav>
  );
}
