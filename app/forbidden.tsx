import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <main id="contenu" className="mx-auto grid min-h-dvh max-w-lg content-center px-4">
      <EmptyState
        art="folder"
        title="Accès refusé"
        description="Cet espace est réservé. Si vous pensez qu'il s'agit d'une erreur, contactez le support."
        action={
          <Button asChild>
            <Link href="/app">Retour</Link>
          </Button>
        }
      />
    </main>
  );
}
