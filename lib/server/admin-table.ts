/** Paramètres des tableaux d'administration (pagination serveur, tri, recherche) lus dans l'URL. */
export type TableParams<S extends string> = { page: number; pageSize: number; skip: number; q: string; sort: S; dir: "asc" | "desc"; filters: Record<string, string> };

type SP = Record<string, string | string[] | undefined>;

export function tableParams<S extends string>(sp: SP, opts: { sorts: readonly S[]; defaultSort: S; defaultDir?: "asc" | "desc"; filters?: string[]; pageSize?: number }): TableParams<S> {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const pageSize = opts.pageSize ?? 25;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(one("page"), 10) || 1));
  const sort = (opts.sorts as readonly string[]).includes(one("sort")) ? (one("sort") as S) : opts.defaultSort;
  const dir = one("dir") === "asc" ? "asc" : one("dir") === "desc" ? "desc" : (opts.defaultDir ?? "desc");
  const filters = Object.fromEntries((opts.filters ?? []).map((f) => [f, one(f).slice(0, 60)]).filter(([, v]) => v));
  return { page, pageSize, skip: (page - 1) * pageSize, q: one("q").trim().slice(0, 100), sort, dir, filters };
}

export function tableHref(base: string, p: TableParams<string>, patch: Partial<{ page: number; sort: string; dir: string; q: string }> & Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  const merged: Record<string, string | number | undefined> = { q: p.q, sort: p.sort, dir: p.dir, page: p.page, ...p.filters, ...patch };
  for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) params.set(k, String(v));
  const s = params.toString();
  return s ? `${base}?${s}` : base;
}
