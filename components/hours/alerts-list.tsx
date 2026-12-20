import { TriangleAlert } from "lucide-react";
import { fmt } from "@/lib/format";
import type { TimeAlert } from "@/lib/time/alerts";

const TITLES = { DAILY_MAX: "Journée trop longue", WEEKLY_MAX: "Semaine trop chargée", DAILY_REST: "Repos trop court" } as const;

export function AlertsList({ alerts }: { alerts: TimeAlert[] }) {
  if (!alerts.length) return null;
  return (
    <section aria-label="Alertes de durée du travail" className="space-y-2">
      {alerts.map((a, i) => (
        <div key={`${a.kind}-${a.date}-${i}`} className="flex gap-3 rounded-2xl border border-missing/30 bg-missing-soft px-4 py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-missing" aria-hidden />
          <p>
            <strong className="font-semibold">{TITLES[a.kind]}</strong>
            {" — "}
            {a.kind === "WEEKLY_MAX" ? `semaine du ${fmt.dayKey(a.date)}` : fmt.dayKey(a.date)} : {a.message}
          </p>
        </div>
      ))}
    </section>
  );
}
