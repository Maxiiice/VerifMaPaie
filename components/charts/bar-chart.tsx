"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * Histogramme d'une seule série (SVG maison, sans dépendance).
 * Barres ≤ 24 px, extrémité arrondie de 4 px et base carrée, grille fine et discrète,
 * infobulle au survol et au focus clavier, vue tableau pour l'accessibilité.
 */
export type BarDatum = { key: string; label: string; short: string; value: number; display: string };

const H = 200;
const PAD = { top: 16, right: 8, bottom: 28, left: 40 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/** Chemin d'une barre : haut arrondi (4 px), base carrée. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function BarChart({ data, title, unit, highlightLast = true }: { data: BarDatum[]; title: string; unit: string; highlightLast?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [table]);
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [0, max / 2, max];
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / Math.max(1, data.length);
  const barW = Math.min(24, band * 0.6);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const a = active != null ? data[active] : null;

  return (
    <figure aria-labelledby={`${id}-t`} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <figcaption id={`${id}-t`} className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{title}</span>
        <button type="button" onClick={() => setTable((t) => !t)} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" aria-expanded={table}>
          {table ? "Voir le graphique" : "Voir les données"}
        </button>
      </figcaption>
      {table ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground uppercase">
              <th scope="col" className="pb-1 font-medium">Mois</th>
              <th scope="col" className="pb-1 text-right font-medium">{unit}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.key} className="border-t">
                <th scope="row" className="py-1.5 text-left font-normal capitalize">{d.label}</th>
                <td className="figures py-1.5 text-right">{d.display}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div ref={box} className="relative min-w-0">
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full max-w-full" role="img" aria-label={`${title} : ${data.map((d) => `${d.label} ${d.display}`).join(", ")}`}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
                <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px]">
                  {Math.round(t).toLocaleString("fr-FR")}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const cx = PAD.left + band * i + band / 2;
              const h = Math.max(0, y(0) - y(d.value));
              const last = highlightLast && i === data.length - 1;
              return (
                <g key={d.key}>
                  {h > 0 && (
                    <path
                      d={barPath(cx - barW / 2, y(d.value), barW, h)}
                      className={active === i ? "fill-foreground" : "fill-foreground/75"}
                    />
                  )}
                  {last && d.value > 0 && (
                    <text x={cx + barW / 2} y={y(d.value) - 6} textAnchor="end" className="fill-foreground text-[11px] font-semibold">
                      {d.display}
                    </text>
                  )}
                  {/* Zone de survol plus large que la barre */}
                  <rect
                    x={cx - band / 2}
                    y={PAD.top}
                    width={band}
                    height={plotH}
                    fill="transparent"
                    tabIndex={0}
                    role="button"
                    aria-label={`${d.label} : ${d.display}`}
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="cursor-default outline-none focus-visible:stroke-ring focus-visible:stroke-2"
                  />
                  {/* Sur petit écran, un mois sur deux (le dernier toujours affiché) */}
                  {(band >= 34 || (data.length - 1 - i) % 2 === 0) && (
                    <text x={cx} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[11px]">
                      {d.short}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {a && (
            <div
              role="status"
              className="pointer-events-none absolute -translate-x-1/2 rounded-xl border bg-popover px-3 py-2 text-sm shadow-lg"
              style={{ left: `${((PAD.left + band * active! + band / 2) / W) * 100}%`, top: 0 }}
            >
              <span className="block text-xs text-muted-foreground capitalize">{a.label}</span>
              <span className="figures font-semibold">{a.display}</span>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
