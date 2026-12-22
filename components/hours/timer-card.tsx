"use client";

import { AnimatePresence, LazyMotion, domAnimation, m, useReducedMotion } from "motion/react";
import { Coffee, Play, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { haptic } from "@/lib/native/platform";
import { getLocalPause, getLocalTimer, newClientId, setLocalPause, setLocalTimer } from "@/lib/offline/queue";
import { saveOps } from "@/lib/offline/save";
import { ENTRY_KIND_LABELS } from "@/lib/site";
import { cn } from "cn";

type Kind = keyof typeof ENTRY_KIND_LABELS;
export type TimerContract = { id: string; label: string; missions: { id: string; label: string }[] };
/** breakMinutes : pauses non payées déjà prises pendant ce pointage. */
export type RunningTimer = { clientId: string; start: string; contractId: string; missionId: string | null; kind: Kind; breakMinutes?: number; breaks?: { start: string; end: string }[] };
/**
 * Pause non payée : le pointage reste ouvert ; à la reprise, la durée de la pause s'ajoute à sa pause
 * (déduite du temps de travail). Gardée sur l'appareil.
 */
type Pause = { since: string; timer: RunningTimer };

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

const BREAK_CHOICES = [0, 15, 30, 45, 60];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function elapsedParts(startIso: string, now: number, breakMinutes = 0) {
  const s = Math.max(0, Math.floor((now - Date.parse(startIso)) / 1000) - breakMinutes * 60);
  return { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60, total: s };
}

export function TimerCard({ contracts, running: serverRunning }: { contracts: TimerContract[]; running: RunningTimer | null }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [running, setRunning] = useState<RunningTimer | null>(serverRunning);
  const [contractId, setContractId] = useState(serverRunning?.contractId ?? contracts[0]?.id ?? "");
  const [missionId, setMissionId] = useState<string | null>(serverRunning?.missionId ?? null);
  const [kind, setKind] = useState<Kind>(serverRunning?.kind ?? "NORMAL");
  const [now, setNow] = useState(() => Date.now());
  const [askBreak, setAskBreak] = useState(false);
  const [pause, setPause] = useState<Pause | null>(null);
  const [pending, startTransition] = useTransition();

  // Un chrono démarré hors ligne (ou une pause en cours) n'existe que localement : on le restaure.
  useEffect(() => {
    if (serverRunning) {
      getLocalPause<Pause>()
        .then((p) => {
          if (p?.timer?.clientId !== serverRunning.clientId) return setLocalPause(null);
          setRunning(null);
          setPause(p);
        })
        .catch(() => undefined);
      return;
    }
    getLocalTimer<RunningTimer>()
      .then(async (t) => {
        if (t) return setRunning(t);
        const p = await getLocalPause<Pause>();
        // En ligne, le serveur ne connaît plus ce pointage : il a été terminé ailleurs.
        if (p?.timer && !navigator.onLine) setPause(p);
        else if (p) await setLocalPause(null);
      })
      .catch(() => undefined);
  }, [serverRunning]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const missions = useMemo(() => contracts.find((c) => c.id === contractId)?.missions ?? [], [contracts, contractId]);
  const t = running ? elapsedParts(running.start, now, running.breakMinutes) : null;
  const progress = t ? Math.min(1, t.total / (10 * 3600)) : 0;

  function save(op: RunningTimer & { end: string | null; breakMinutes: number }, ok: string, offline: string) {
    return saveOps([{ type: "upsertEntry", ...op, breaks: op.breaks ?? [], source: "TIMER" }])
      .then((r) => {
        if (r.status === "queued") toast(offline);
        else toast.success(ok);
      })
      .catch((e: Error) => toast.error(e.message))
      .finally(() => router.refresh());
  }

  function start() {
    if (!contractId) return toast.error("Créez d'abord un contrat.");
    const timer: RunningTimer = { clientId: newClientId(), start: new Date().toISOString(), contractId, missionId, kind, breakMinutes: 0 };
    void haptic("success");
    setRunning(timer);
    setNow(Date.now());
    startTransition(async () => {
      await setLocalTimer(timer);
      await save({ ...timer, end: null, breakMinutes: 0 }, "C'est parti. Bon courage !", "Hors ligne : début enregistré sur l'appareil.");
    });
  }

  /** Pause non payée : le chrono s'arrête, le pointage reste ouvert. */
  function pauseNow() {
    if (!running) return;
    void haptic("light");
    const p: Pause = { since: new Date().toISOString(), timer: running };
    setRunning(null);
    setPause(p);
    startTransition(async () => {
      await setLocalTimer(null);
      await setLocalPause(p);
      toast("Pause : ce temps ne sera pas payé. Appuyez sur « Je reprends » au retour.");
    });
  }

  const pausedMinutes = (p: Pause, at = Date.now()) => Math.max(0, Math.round((at - Date.parse(p.since)) / 60000));

  /** Reprise : la durée de la pause s'ajoute à la pause du pointage. */
  function resume(p: Pause) {
    void haptic("light");
    const at = new Date().toISOString();
    // La pause garde ses vraies heures : retirée exactement de la nuit, du dimanche…
    const timer: RunningTimer = {
      ...p.timer,
      breakMinutes: Math.min(720, (p.timer.breakMinutes ?? 0) + pausedMinutes(p)),
      breaks: pausedMinutes(p) > 0 ? [...(p.timer.breaks ?? []), { start: p.since, end: at }] : p.timer.breaks,
    };
    setRunning(timer);
    setPause(null);
    setNow(Date.now());
    startTransition(async () => {
      await setLocalPause(null);
      await setLocalTimer(timer);
      await save({ ...timer, end: null, breakMinutes: timer.breakMinutes ?? 0 }, `Reprise : ${pausedMinutes(p)} min de pause déduites.`, "Hors ligne : reprise enregistrée sur l'appareil.");
    });
  }

  /** Fin de journée pendant une pause : le pointage se termine au début de la pause. */
  function endDuringPause(p: Pause) {
    setPause(null);
    startTransition(async () => {
      await setLocalPause(null);
      const brk = Math.min(p.timer.breakMinutes ?? 0, Math.max(0, Math.floor((Date.parse(p.since) - Date.parse(p.timer.start)) / 60000) - 1));
      await save({ ...p.timer, end: p.since, breakMinutes: brk }, "Journée enregistrée.", "Hors ligne : fin enregistrée, synchronisation au retour du réseau.");
    });
  }

  /** Fin de journée : pauses déjà prises + pause indiquée maintenant. */
  function stop(extraBreak: number) {
    if (!running) return;
    void haptic("success");
    const end = new Date();
    const duration = (end.getTime() - Date.parse(running.start)) / 60000;
    const brk = Math.min((running.breakMinutes ?? 0) + extraBreak, 720, Math.max(0, Math.floor(duration) - 1));
    setAskBreak(false);
    setRunning(null);
    startTransition(async () => {
      await setLocalTimer(null);
      await save({ ...running, end: end.toISOString(), breakMinutes: brk }, "Journée enregistrée.", "Hors ligne : fin enregistrée, synchronisation au retour du réseau.");
    });
  }

  if (!contracts.length) return null;

  return (
    <LazyMotion features={domAnimation} strict>
      <section aria-labelledby="timer-title" className="relative overflow-hidden rounded-[2rem] border bg-card p-5 shadow-card sm:p-7">
        <h2 id="timer-title" className="sr-only">
          Pointage
        </h2>

        {!running && !pause && (
          <div className="mb-6 grid gap-4">
            {contracts.length > 1 && (
              <div role="radiogroup" aria-label="Contrat" className="flex gap-2 overflow-x-auto pb-1">
                {contracts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={contractId === c.id}
                    onClick={() => {
                      setContractId(c.id);
                      setMissionId(null);
                    }}
                    className="h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
            {missions.length > 0 && (
              <label className="grid gap-1 text-sm">
                <span className="text-muted-foreground">Mission</span>
                <select
                  className="h-11 rounded-xl border bg-card px-3"
                  value={missionId ?? ""}
                  onChange={(e) => setMissionId(e.target.value || null)}
                >
                  <option value="">Sans mission précise</option>
                  {missions.map((mi) => (
                    <option key={mi.id} value={mi.id}>
                      {mi.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div role="radiogroup" aria-label="Type d'heures" className="flex flex-wrap gap-2">
              {(Object.keys(ENTRY_KIND_LABELS) as Kind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => setKind(k)}
                  className="h-9 rounded-full bg-muted px-3.5 text-sm transition-colors aria-checked:bg-marker aria-checked:font-semibold aria-checked:text-marker-ink"
                >
                  {ENTRY_KIND_LABELS[k]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col items-center gap-5 py-2">
          <div className="relative grid size-56 place-items-center sm:size-64">
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="50" cy="50" r="46" fill="none" strokeWidth="3" className="stroke-muted" />
              <circle
                cx="50"
                cy="50"
                r="46"
                fill="none"
                strokeWidth="3"
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset={1 - progress}
                className={cn("stroke-foreground transition-[stroke-dashoffset] duration-1000 ease-linear", !running && "opacity-0")}
              />
            </svg>
            <m.button
              type="button"
              onClick={() => (running ? setAskBreak(true) : pause ? resume(pause) : start())}
              disabled={pending}
              whileTap={reduce ? undefined : { scale: 0.94 }}
              aria-label={running ? "Je termine" : pause ? "Je reprends" : "Je commence"}
              className={cn(
                "relative grid size-44 place-items-center rounded-full font-display text-2xl font-semibold shadow-float outline-none transition-colors duration-300 focus-visible:ring-4 focus-visible:ring-ring/40 sm:size-52",
                running ? "bg-foreground text-background" : "bg-marker text-marker-ink",
              )}
            >
              {!running && !reduce && (
                <span className="absolute inset-0 animate-ping rounded-full bg-marker opacity-20 [animation-duration:2.4s]" aria-hidden />
              )}
              <AnimatePresence mode="popLayout" initial={false}>
                <m.span
                  key={running ? "stop" : pause ? "resume" : "start"}
                  initial={reduce ? false : { opacity: 0, y: 12, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={reduce ? undefined : { opacity: 0, y: -12, filter: "blur(4px)" }}
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  className="flex flex-col items-center gap-1.5"
                >
                  {running ? <Square className="size-6 fill-current" aria-hidden /> : <Play className="size-7 fill-current" aria-hidden />}
                  {running ? "Je termine" : pause ? "Je reprends" : "Je commence"}
                </m.span>
              </AnimatePresence>
            </m.button>
          </div>

          <div aria-live="polite" className="text-center">
            {running && t ? (
              <>
                <p className="figures text-5xl font-semibold tracking-tight">
                  {pad(t.h)}:{pad(t.m)}
                  <span className="text-2xl text-muted-foreground">:{pad(t.s)}</span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Depuis {new Date(running.start).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} ·{" "}
                  {running.breakMinutes ? `${running.breakMinutes} min de pause · ` : ""}
                  {contracts.find((c) => c.id === running.contractId)?.label} · {ENTRY_KIND_LABELS[running.kind]}
                </p>
              </>
            ) : pause ? (
              <>
                <p className="flex items-center justify-center gap-2 text-lg font-semibold">
                  <Coffee className="size-5" aria-hidden /> En pause depuis {hhmm(pause.since)}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {contracts.find((c) => c.id === pause.timer.contractId)?.label} · pause non payée, retirée du temps de travail.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Un appui pour démarrer. Fonctionne même sans réseau.</p>
            )}
          </div>

          {running && (
            <Button variant="outline" size="lg" className="w-full max-w-xs" disabled={pending} onClick={pauseNow}>
              <Coffee aria-hidden /> Pause non payée (je dépointe)
            </Button>
          )}
          {pause && !running && (
            <Button
              variant="ghost"
              className="w-full max-w-xs"
              disabled={pending}
              onClick={() => endDuringPause(pause)}
            >
              Ma journée est finie (fin à {hhmm(pause.since)})
            </Button>
          )}
        </div>

        <AnimatePresence>
          {askBreak && (
            <m.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="break-title"
              initial={reduce ? false : { y: "100%" }}
              animate={{ y: 0 }}
              exit={reduce ? undefined : { y: "100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 38 }}
              className="absolute inset-x-0 bottom-0 z-10 rounded-t-[2rem] border-t bg-popover p-5 shadow-float"
              onKeyDown={(e) => e.key === "Escape" && setAskBreak(false)}
            >
              <h3 id="break-title" className="text-xl font-semibold">
                {running?.breakMinutes ? "Une autre pause ?" : "Combien de pause ?"}
              </h3>
              <p className="text-sm text-muted-foreground">
                Pause non payée, déduite du temps travaillé{running?.breakMinutes ? ` (en plus des ${running.breakMinutes} min déjà prises)` : ""}.
              </p>
              <div className="mt-4 grid grid-cols-5 gap-2">
                {BREAK_CHOICES.map((b, i) => (
                  <Button key={b} variant={b === 0 ? "outline" : "secondary"} size="lg" className="px-0" autoFocus={i === 0} onClick={() => stop(b)}>
                    {b === 0 ? "Aucune" : `${b} min`}
                  </Button>
                ))}
              </div>
              <Button variant="ghost" className="mt-3 w-full" onClick={() => setAskBreak(false)}>
                Annuler, je continue
              </Button>
            </m.div>
          )}
        </AnimatePresence>
      </section>
    </LazyMotion>
  );
}
