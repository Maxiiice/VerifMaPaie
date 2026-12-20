import { cn } from "cn";

/** Tampon de verdict — animation « coup de tampon » (désactivée si mouvement réduit). */
export function Stamp({
  tone,
  children,
  className,
}: {
  tone: "ok" | "gap" | "missing" | "unset";
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    ok: "text-ok border-ok",
    gap: "text-gap border-gap",
    missing: "text-missing border-missing",
    unset: "text-unset border-unset",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex -rotate-8 animate-stamp items-center rounded-lg border-[3px] border-double px-3 py-1 font-display text-sm font-bold tracking-[0.18em] uppercase opacity-90 mix-blend-multiply dark:mix-blend-screen",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
