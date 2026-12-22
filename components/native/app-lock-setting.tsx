"use client";

import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { nativePlatform } from "@/lib/native/platform";
import { lockAvailability, lockEnabled, setLockEnabled } from "@/lib/native/lock";

/** Réglage « Verrouiller l'application » : affiché seulement dans l'application iOS / Android. */
export function AppLockSetting() {
  const [state, setState] = useState<{ label: string | null; on: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!nativePlatform()) return;
    void Promise.all([lockAvailability(), lockEnabled()]).then(([label, on]) => setState({ label, on }));
  }, []);

  if (!state) return null;
  return (
    <section aria-labelledby="lock-title" className="rounded-3xl border bg-card p-5 shadow-card">
      <h2 id="lock-title" className="mb-3 text-xl font-semibold">
        Verrouillage de l&apos;application
      </h2>
      {state.label ? (
        <div className="flex items-start justify-between gap-4">
          <label htmlFor="app-lock" className="text-sm">
            <span className="block font-medium">Demander {state.label} à l&apos;ouverture</span>
            <span className="mt-1 block text-muted-foreground">Après 30 secondes hors de l&apos;application. Réglage propre à cet appareil.</span>
          </label>
          <Switch
            id="app-lock"
            checked={state.on}
            disabled={busy}
            onCheckedChange={async (on) => {
              setBusy(true);
              setError(null);
              const ok = await setLockEnabled(on);
              setBusy(false);
              if (ok) setState({ ...state, on });
              else setError("Vérification non aboutie : le verrouillage n'a pas été activé.");
            }}
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Aucun Face ID, Touch ID, empreinte ni code n&apos;est configuré sur cet appareil. Configurez-en un dans les réglages du téléphone pour verrouiller
          l&apos;application.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium">
          {error}
        </p>
      )}
    </section>
  );
}
