import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tableHref, type TableParams } from "@/lib/server/admin-table";
import { cn } from "cn";

export type Column = { key: string; label: string; sortable?: boolean; align?: "right"; className?: string };

/** Tableau d'administration : recherche, tri et pagination côté serveur (liens GET, sans JavaScript). */
export function DataTable({
  base,
  params,
  columns,
  rows,
  total,
  searchPlaceholder,
  filters,
  caption,
}: {
  base: string;
  params: TableParams<string>;
  columns: Column[];
  rows: { id: string; cells: React.ReactNode[] }[];
  total: number;
  searchPlaceholder?: string;
  filters?: { name: string; label: string; options: { value: string; label: string }[] }[];
  caption: string;
}) {
  const pages = Math.max(1, Math.ceil(total / params.pageSize));
  return (
    <div className="grid gap-4">
      <form method="get" action={base} className="flex flex-wrap items-end gap-2" role="search">
        {searchPlaceholder && (
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={params.q} placeholder={searchPlaceholder} aria-label="Rechercher" className="h-10 pl-9 md:h-10" />
          </div>
        )}
        {filters?.map((f) => (
          <select key={f.name} name={f.name} defaultValue={params.filters[f.name] ?? ""} aria-label={f.label} className="h-10 rounded-xl border border-input bg-card px-3 text-sm">
            <option value="">{f.label} : tous</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ))}
        <input type="hidden" name="sort" value={params.sort} />
        <input type="hidden" name="dir" value={params.dir} />
        <Button type="submit" variant="outline" size="sm" className="h-10">
          Filtrer
        </Button>
      </form>
      <div className="overflow-x-auto rounded-2xl border bg-card">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-muted/60">
            <tr>
              {columns.map((c) => {
                const active = params.sort === c.key;
                const nextDir = active && params.dir === "desc" ? "asc" : "desc";
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (params.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase", c.align === "right" && "text-right", c.className)}
                  >
                    {c.sortable ? (
                      <Link href={tableHref(base, params, { sort: c.key, dir: nextDir, page: 1 })} className="inline-flex items-center gap-1 hover:text-foreground">
                        {c.label}
                        {active && (params.dir === "asc" ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />)}
                      </Link>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-8 text-center text-muted-foreground">
                  Aucun résultat.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-t align-top hover:bg-muted/30">
                  {r.cells.map((cell, i) => (
                    <td key={columns[i].key} className={cn("px-3 py-2.5", columns[i].align === "right" && "figures text-right", columns[i].className)}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <nav aria-label="Pagination" className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          {total.toLocaleString("fr-FR")} résultat(s) · page {params.page} / {pages}
        </span>
        <span className="flex gap-1">
          {params.page > 1 ? (
            <Button asChild variant="outline" size="icon-sm" aria-label="Page précédente">
              <Link href={tableHref(base, params, { page: params.page - 1 })}>
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
          ) : null}
          {params.page < pages ? (
            <Button asChild variant="outline" size="icon-sm" aria-label="Page suivante">
              <Link href={tableHref(base, params, { page: params.page + 1 })}>
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          ) : null}
        </span>
      </nav>
    </div>
  );
}
