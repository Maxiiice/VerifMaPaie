import Link from "next/link";
import { formatDuration, minutesToDecimalHours } from "@/lib/format";
import type { PeriodCounters } from "@/lib/time/compute";
import { cn } from "cn";

function Row({ label, minutes, accent, hint }: { label: string; minutes: number; accent?: boolean; hint?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 py-2.5", Math.round(minutes) === 0 && "text-muted-foreground")}>
      <dt className="text-sm">
        {accent && Math.round(minutes) > 0 ? <span className="marker">{label}</span> : label}
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </dt>
      <dd className="figures text-right">
        <span className="font-semibold">{formatDuration(minutes)}</span>
        <span className="ml-2 text-xs text-muted-foreground">{minutesToDecimalHours(minutes).toLocaleString("fr-FR")} h</span>
      </dd>
    </div>
  );
}

export function CountersPanel({ counters, title, profileHref }: { counters: PeriodCounters; title?: string; profileHref?: string }) {
  return (
    <section className="rounded-3xl border bg-card p-5 shadow-card" aria-label={title ?? "Compteurs"}>
      {title && <h3 className="mb-2 font-display text-lg font-semibold">{title}</h3>}
      <div className="flex items-end justify-between border-b pb-3">
        <span className="text-sm text-muted-foreground">Temps de travail effectif</span>
        <span className="figures text-3xl font-semibold">{formatDuration(counters.workedMinutes)}</span>
      </div>
      <dl className="divide-y">
        <Row label="Heures normales" minutes={counters.normalMinutes} />
        {counters.complementary.map((c) => (
          <Row key={`c${c.index}`} label={c.label} minutes={c.minutes} accent />
        ))}
        {counters.overtime.map((o) => (
          <Row key={`o${o.index}`} label={o.label} minutes={o.minutes} accent />
        ))}
        {counters.overtimeUnconfigured && (
          <p className="py-2.5 text-xs text-muted-foreground">
            Heures supplémentaires non classées : saisissez les seuils dans le profil de paie du contrat.
          </p>
        )}
        <Row label="Dont heures de nuit" minutes={counters.nightMinutes} />
        {counters.nightUnconfigured && (
          <p className="py-2.5 text-xs text-muted-foreground">
            Plage de nuit non paramétrée : les heures de nuit ne sont pas comptées automatiquement (seuls les pointages marqués « Nuit »).{" "}
            {profileHref ? (
              <Link href={profileHref} className="font-medium text-foreground underline underline-offset-4">
                Renseigner la plage de nuit
              </Link>
            ) : (
              "Renseignez-la dans le profil de paie du contrat."
            )}
          </p>
        )}
        <Row label="Dont dimanche" minutes={counters.sundayMinutes} />
        <Row label="Dont jours fériés" minutes={counters.holidayMinutes} />
        <Row label="Astreinte" minutes={counters.onCallMinutes} hint="hors temps de travail effectif" />
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">{counters.daysWorked} jour(s) travaillé(s)</p>
    </section>
  );
}
