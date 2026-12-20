"use client";

import { useEffect } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    fetch("/api/log", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: error.message, digest: error.digest, path: location.pathname }),
    }).catch(() => undefined);
  }, [error]);
  return (
    <main id="contenu" className="mx-auto grid min-h-dvh max-w-lg content-center px-4">
      <EmptyState
        art="inbox"
        title="Une erreur est survenue"
        description={`Nous avons été prévenus. Vous pouvez réessayer.${error.digest ? ` (réf. ${error.digest})` : ""}`}
        action={<Button onClick={reset}>Réessayer</Button>}
      />
    </main>
  );
}
