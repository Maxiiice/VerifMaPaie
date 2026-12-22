"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CheckCircle2, FileQuestion, FileUp, Loader2, XCircle } from "lucide-react";
import { importFileAction } from "@/app/(app)/app/import/actions";
import { cn } from "cn";

type Row = { name: string; state: "waiting" | "reading" | "done" | "error"; detail?: string; kind?: string };

const MAX_FILES = 60;

/** Dépôt groupé : les fichiers partent un par un (une action par fichier) avec leur progression. */
export function ImportUploader() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  async function send(list: FileList | File[]) {
    const files = [...list].slice(0, MAX_FILES);
    if (!files.length || busy) return;
    setBusy(true);
    const offset = rows.length;
    setRows((r) => [...r, ...files.map((f) => ({ name: f.name, state: "waiting" as const }))]);
    const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === offset + i ? { ...x, ...patch } : x)));
    for (const [i, f] of files.entries()) {
      set(i, { state: "reading" });
      const fd = new FormData();
      fd.set("file", f);
      try {
        const r = await importFileAction(fd);
        if (r.ok) set(i, { state: "done", detail: r.file.detail, kind: r.file.kind });
        else set(i, { state: "error", detail: r.error });
      } catch {
        set(i, { state: "error", detail: "Envoi interrompu : réessayez ce fichier." });
      }
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  const done = rows.filter((r) => r.state === "done" || r.state === "error").length;

  return (
    <div className="grid gap-4">
      <label
        htmlFor="import-files"
        onDragOver={(ev) => {
          ev.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(ev) => {
          ev.preventDefault();
          setDrag(false);
          void send(ev.dataTransfer.files);
        }}
        className={cn(
          "perforated flex cursor-pointer flex-col items-center gap-3 rounded-3xl border-2 border-dashed bg-card px-6 py-10 text-center transition-colors focus-within:ring-3 focus-within:ring-ring/50",
          drag ? "border-marker bg-marker/10" : "border-border hover:border-foreground/40",
          busy && "pointer-events-none opacity-70",
        )}
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-marker text-marker-ink">
          <FileUp className="size-6" aria-hidden />
        </span>
        <span className="text-lg font-semibold">Déposez vos bulletins et contrats</span>
        <span className="text-sm text-muted-foreground">Plusieurs fichiers à la fois · PDF, photo ou scan · 10 Mo par fichier, {MAX_FILES} par envoi</span>
        <input
          ref={input}
          id="import-files"
          name="files"
          type="file"
          multiple
          accept="application/pdf,image/png,image/jpeg,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(ev) => ev.target.files && void send(ev.target.files)}
        />
      </label>

      {rows.length > 0 && (
        <div aria-live="polite" className="grid gap-2">
          <p className="text-sm font-medium">
            {busy ? `Lecture en cours : ${done} / ${rows.length}` : `${done} fichier(s) traité(s)`}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full bg-foreground transition-[width]" style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} />
          </div>
          <ul className="grid gap-1.5 text-sm">
            {rows.map((r, i) => (
              <li key={`${r.name}-${i}`} className="flex items-start gap-2 rounded-xl border bg-card px-3 py-2">
                {r.state === "reading" || r.state === "waiting" ? (
                  <Loader2 className={cn("mt-0.5 size-4 shrink-0", r.state === "reading" && "animate-spin")} aria-hidden />
                ) : r.state === "error" ? (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-gap" aria-hidden />
                ) : r.kind === "UNKNOWN" ? (
                  <FileQuestion className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
                )}
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-medium">{r.name}</span>
                  <span className="block text-muted-foreground">{r.state === "waiting" ? "En attente" : r.state === "reading" ? "Lecture…" : r.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
