import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Hors ligne", robots: { index: false } };

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <EmptyState
        art="clock"
        title="Vous êtes hors ligne"
        description="Le pointage reste disponible depuis l'écran « Aujourd'hui » : vos heures seront synchronisées dès le retour du réseau."
        action={
          <Button asChild>
            <Link href="/app">Ouvrir mon pointage</Link>
          </Button>
        }
      />
    </div>
  );
}
