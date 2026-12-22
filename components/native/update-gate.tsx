"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

type ClientInfo = { version: string | null; updateRequired: boolean; updateAvailable: boolean; storeUrl: string | null };
type Config = { client: ClientInfo | null; updateMessage: string | null };

const DISMISS_KEY = "vmp_update_dismissed";

function openStore(url: string | null) {
  if (!url) return;
  // Adresse externe : l'application la confie au système, qui ouvre l'App Store ou Google Play
  location.assign(url);
}

/**
 * Version de l'application trop ancienne (réglée dans Admin › Application mobile) : écran bloquant avec le lien du store.
 * Nouvelle version disponible : bandeau discret, masqué pour la session si on le ferme.
 */
export function UpdateGate() {
  const [info, setInfo] = useState<Config | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let alive = true;
    // L'agent utilisateur de l'application porte sa version : le serveur répond pour cette version
    fetch("/api/app/config", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Config>) : null))
      .then((c) => {
        if (!alive || !c) return;
        setInfo(c);
        setDismissed(sessionStorage.getItem(DISMISS_KEY) === c.client?.version);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const client = info?.client;
  if (!client) return null;

  if (client.updateRequired) {
    return (
      <div role="dialog" aria-modal="true" aria-labelledby="update-title" className="pt-safe pb-safe fixed inset-0 z-[110] grid place-items-center bg-background px-6">
        <div className="grid max-w-sm justify-items-center gap-4 text-center">
          <LogoMark className="size-14" />
          <h1 id="update-title" className="font-display text-2xl">
            Mise à jour nécessaire
          </h1>
          <p className="text-muted-foreground">
            {info.updateMessage || "Cette version de VérifMaPaie n'est plus prise en charge. Installez la dernière version pour continuer."}
          </p>
          {client.storeUrl ? (
            <Button variant="marker" size="lg" onClick={() => openStore(client.storeUrl)}>
              <Download aria-hidden /> Mettre à jour
            </Button>
          ) : (
            <p className="text-sm">Ouvrez l&apos;App Store ou Google Play pour mettre l&apos;application à jour.</p>
          )}
        </div>
      </div>
    );
  }

  if (!client.updateAvailable || dismissed || !client.storeUrl) return null;
  return (
    <div role="status" className="pb-safe fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl border bg-card p-3 pl-4 shadow-card rail:bottom-3 max-lg:not-rail:bottom-[calc(5.5rem+env(safe-area-inset-bottom))]">
      <p className="min-w-0 flex-1 text-sm">Une nouvelle version de l&apos;application est disponible.</p>
      <Button size="sm" variant="marker" onClick={() => openStore(client.storeUrl)}>
        Mettre à jour
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Plus tard"
        onClick={() => {
          sessionStorage.setItem(DISMISS_KEY, client.version ?? "");
          setDismissed(true);
        }}
      >
        <X aria-hidden />
      </Button>
    </div>
  );
}
