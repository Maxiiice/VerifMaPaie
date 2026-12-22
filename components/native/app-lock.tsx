"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { biometryLabel, LOCK_EVENT, lockEnabled, verifyOwner } from "@/lib/native/lock";

/** Retour dans l'application en moins de 30 s : pas de nouvelle vérification. */
const GRACE_MS = 30_000;

/**
 * Verrouillage par Face ID, Touch ID ou empreinte (réglage de l'appareil, dans Compte).
 * L'écran se couvre dès que l'application passe en arrière-plan : le contenu n'apparaît pas
 * dans le sélecteur d'applications.
 */
export function AppLock() {
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [label, setLabel] = useState("Face ID");
  const [failed, setFailed] = useState(false);
  const enabledRef = useRef(false);
  /** Une vérification est due (ouverture à froid, échec, absence de plus de 30 s). */
  const verified = useRef(false);
  const leftAt = useRef(0);
  const prompting = useRef(false);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    setFailed(false);
    try {
      const ok = await verifyOwner();
      verified.current = ok;
      setLocked(!ok);
      setFailed(!ok);
    } finally {
      prompting.current = false;
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    const handles: { remove: () => Promise<void> }[] = [];
    const apply = (on: boolean) => {
      enabledRef.current = on;
      setEnabled(on);
    };
    void (async () => {
      const on = await lockEnabled();
      if (disposed) return;
      apply(on);
      setLocked(on);
      if (on) setLabel(await biometryLabel());
      // L'écran de lancement reste affiché jusqu'ici : rien n'apparaît avant le verrou
      void import("@capacitor/splash-screen").then(({ SplashScreen }) => SplashScreen.hide());
      if (on) void unlock();
      const { App } = await import("@capacitor/app");
      handles.push(
        await App.addListener("pause", () => {
          leftAt.current = Date.now();
          if (enabledRef.current) setLocked(true);
        }),
        await App.addListener("resume", () => {
          if (!enabledRef.current) return;
          if (verified.current && Date.now() - leftAt.current < GRACE_MS) setLocked(false);
          else {
            verified.current = false;
            void unlock();
          }
        }),
      );
      if (disposed) handles.forEach((h) => void h.remove());
    })();
    // Réglage changé dans Compte : l'appareil vient d'être vérifié, pas de verrou immédiat
    const onChange = (e: Event) => {
      verified.current = true;
      apply((e as CustomEvent<boolean>).detail);
    };
    window.addEventListener(LOCK_EVENT, onChange);
    return () => {
      disposed = true;
      handles.forEach((h) => void h.remove());
      window.removeEventListener(LOCK_EVENT, onChange);
    };
  }, [unlock]);

  if (!enabled || !locked) return null;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="app-lock-title" className="pt-safe pb-safe fixed inset-0 z-[100] grid place-items-center bg-background px-6">
      <div className="grid max-w-sm justify-items-center gap-4 text-center">
        <LogoMark className="size-14" />
        <h1 id="app-lock-title" className="font-display text-2xl">
          VérifMaPaie est verrouillée
        </h1>
        <p className="text-muted-foreground">Vos heures et vos bulletins restent masqués tant que vous n&apos;avez pas confirmé que c&apos;est bien vous.</p>
        {failed && (
          <p role="alert" className="text-sm font-medium">
            Vérification non aboutie. Réessayez.
          </p>
        )}
        <Button variant="marker" size="lg" onClick={() => void unlock()}>
          <LockKeyhole aria-hidden /> Déverrouiller avec {label}
        </Button>
      </div>
    </div>
  );
}
