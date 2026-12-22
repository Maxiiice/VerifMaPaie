"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Moon, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { saveOps } from "@/lib/offline/save";
import { ENTRY_KIND_LABELS } from "@/lib/site";

export type EntryRow = {
  id: string;
  clientId: string;
  start: string;
  end: string | null;
  breakMinutes: number;
  /** Pauses avec horaire (ISO) */
  breaks?: { start: string; end: string }[] | null;
  kind: keyof typeof ENTRY_KIND_LABELS;
  note: string | null;
  contractLabel: string;
  missionLabel: string | null;
};

const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

function duration(e: EntryRow) {
  if (!e.end) return "en cours";
  const min = (Date.parse(e.end) - Date.parse(e.start)) / 60000 - e.breakMinutes;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h} h ${String(m).padStart(2, "0")}`;
}

export function EntryList({ entries, empty }: { entries: EntryRow[]; empty?: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!entries.length) return <>{empty}</>;

  function remove(e: EntryRow) {
    if (!confirm("Supprimer ce pointage ?")) return;
    start(async () => {
      const r = await saveOps([{ type: "deleteEntry", clientId: e.clientId }]);
      toast.success(r.status === "queued" ? "Suppression enregistrée (hors ligne)" : "Pointage supprimé");
      router.refresh();
    });
  }

  return (
    <ul className="divide-y rounded-3xl border bg-card shadow-card" aria-busy={pending}>
      {entries.map((e) => (
        <li key={e.id} className="flex items-center gap-3 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="figures text-base font-semibold">
              {time(e.start)} – {e.end ? time(e.end) : "…"}
              <span className="ml-2 text-sm font-normal text-muted-foreground">{duration(e)}</span>
            </p>
            <p className="truncate text-sm text-muted-foreground">
              {e.contractLabel}
              {e.missionLabel ? ` · ${e.missionLabel}` : ""}
              {e.breakMinutes ? ` · pause ${e.breakMinutes} min` : ""}
              {e.breaks?.length ? ` (${e.breaks.map((b) => `${time(b.start)}–${time(b.end)}`).join(", ")})` : ""}
              {e.note ? ` · ${e.note}` : ""}
            </p>
          </div>
          {e.kind !== "NORMAL" && (
            <Badge variant={e.kind === "ON_CALL" ? "unset" : "marker"}>
              {e.kind === "NIGHT" && <Moon aria-hidden />}
              {ENTRY_KIND_LABELS[e.kind]}
            </Badge>
          )}
          <Button asChild variant="ghost" size="icon-sm" aria-label="Modifier le pointage">
            <Link href={`/app/heures/${e.id}`}>
              <Pencil aria-hidden />
            </Link>
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Supprimer le pointage" onClick={() => remove(e)} disabled={pending}>
            <Trash2 aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
  );
}
