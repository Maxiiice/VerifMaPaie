import { cn } from "cn";

/** Marque : une souche de bulletin, une ligne surlignée et une coche. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden focusable="false">
      <rect x="6" y="3" width="26" height="34" rx="5" className="fill-card stroke-foreground" strokeWidth="2.2" />
      <rect x="10" y="17" width="18" height="6" rx="2" className="fill-marker" />
      <path d="M11 10h11M11 29h8" className="stroke-foreground" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="30" cy="30" r="8" className="fill-foreground" />
      <path d="m26.3 30.2 2.5 2.4 4.6-5" className="stroke-background" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight">
        Vérif<span className="marker">Ma</span>Paie
      </span>
    </span>
  );
}
