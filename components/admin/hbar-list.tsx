/**
 * Répartition d'une seule série en barres horizontales (liste ordonnée, valeurs écrites en clair :
 * lisible sans couleur et sans JavaScript).
 */
export function HBarList({ title, items, empty = "Aucune donnée pour l'instant.", format = (n: number) => n.toLocaleString("fr-FR") }: { title: string; items: { label: string; value: number }[]; empty?: string; format?: (n: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((t, i) => t + i.value, 0);
  const id = `hb-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="rounded-3xl border bg-card p-5 shadow-card">
      <h2 id={id} className="font-semibold">
        {title}
      </h2>
      {items.length === 0 || total === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="mt-4 grid gap-2.5">
          {items.map((i) => (
            <li key={i.label} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_4.5rem] items-center gap-3 text-sm">
              <span className="truncate" title={i.label}>
                {i.label}
              </span>
              <span className="h-3 rounded-r-[4px] bg-foreground/75" style={{ width: `${Math.max(i.value ? 1 : 0, (i.value / max) * 100)}%` }} aria-hidden />
              <span className="figures text-right">
                {format(i.value)}
                <span className="sr-only"> sur {format(total)}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
