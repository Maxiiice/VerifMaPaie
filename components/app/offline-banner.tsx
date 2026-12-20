"use client";

import { CloudOff, RefreshCw } from "lucide-react";
import { useOffline } from "next/offline";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { flush, onQueueChange, pendingCount } from "@/lib/offline/queue";

/** Bandeau de connectivité + synchronisation automatique au retour du réseau. */
export function OfflineBanner() {
  const offline = useOffline();
  const router = useRouter();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const refresh = () => pendingCount().then(setCount).catch(() => undefined);
    refresh();
    const off = onQueueChange(refresh);
    const sync = async () => {
      const r = await flush();
      if (r.synced > 0) {
        toast.success(`${r.synced} pointage${r.synced > 1 ? "s" : ""} synchronisé${r.synced > 1 ? "s" : ""}`);
        router.refresh();
      }
    };
    sync();
    window.addEventListener("online", sync);
    const onMsg = (e: MessageEvent) => e.data?.type === "vmp-synced" && sync();
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => {
      off();
      window.removeEventListener("online", sync);
      navigator.serviceWorker?.removeEventListener("message", onMsg);
    };
  }, [router]);

  if (!offline && count === 0) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-ink px-4 py-2 text-sm text-paper dark:bg-marker dark:text-marker-ink">
      {offline ? <CloudOff className="size-4" aria-hidden /> : <RefreshCw className="size-4 animate-spin" aria-hidden />}
      {offline
        ? `Hors ligne — ${count ? `${count} action${count > 1 ? "s" : ""} en attente, ` : ""}vos pointages sont gardés sur l'appareil.`
        : `Synchronisation de ${count} action${count > 1 ? "s" : ""}…`}
    </div>
  );
}
