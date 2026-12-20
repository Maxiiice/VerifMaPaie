import { cn } from "cn";

type Art = "clock" | "payslip" | "folder" | "chart" | "inbox";

/** Illustrations d'état vide, dessinées dans la grammaire de la marque (encre + surligneur). */
function Illustration({ art }: { art: Art }) {
  const common = { fill: "none", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-auto" aria-hidden focusable="false">
      <ellipse cx="80" cy="108" rx="54" ry="6" className="fill-muted" />
      {art === "clock" && (
        <g {...common} className="stroke-foreground">
          <circle cx="80" cy="56" r="38" className="fill-card" />
          <path d="M58 66h44" className="stroke-marker" strokeWidth={14} opacity={0.9} />
          <path d="M80 34v22l14 9" />
          <path d="M68 12h24M80 12v6" />
          <path d="M120 30l6-6M40 30l-6-6" />
        </g>
      )}
      {art === "payslip" && (
        <g {...common} className="stroke-foreground">
          <rect x="46" y="10" width="68" height="90" rx="8" className="fill-card" />
          <path d="M58 26h30M58 40h44M58 54h44M58 68h26" />
          <path d="M56 54h48" className="stroke-marker" strokeWidth={10} opacity={0.85} />
          <path d="M58 54h44" />
          <circle cx="112" cy="86" r="16" className="fill-background" />
          <path d="m104 86 6 6 10-12" />
        </g>
      )}
      {art === "folder" && (
        <g {...common} className="stroke-foreground">
          <path d="M30 36a6 6 0 0 1 6-6h28l8 10h52a6 6 0 0 1 6 6v48a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6Z" className="fill-card" />
          <path d="M46 66h68" className="stroke-marker" strokeWidth={12} opacity={0.85} />
          <path d="M80 54v26M67 67h26" />
        </g>
      )}
      {art === "chart" && (
        <g {...common} className="stroke-foreground">
          <rect x="28" y="14" width="104" height="84" rx="10" className="fill-card" />
          <path d="M44 80V62M64 80V48M84 80V56M104 80V34" strokeWidth={10} className="stroke-marker" />
          <path d="M42 86h78" />
        </g>
      )}
      {art === "inbox" && (
        <g {...common} className="stroke-foreground">
          <path d="M34 60 48 22h64l14 38v32a6 6 0 0 1-6 6H40a6 6 0 0 1-6-6Z" className="fill-card" />
          <path d="M34 60h28l6 12h24l6-12h28" />
          <path d="M60 40h40" className="stroke-marker" strokeWidth={8} />
        </g>
      )}
    </svg>
  );
}

export function EmptyState({
  art,
  title,
  description,
  action,
  className,
}: {
  art: Art;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-3xl border border-dashed bg-card/60 px-6 py-10 text-center", className)}>
      <Illustration art={art} />
      <h2 className="mt-4 text-xl font-semibold">{title}</h2>
      {description && <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
