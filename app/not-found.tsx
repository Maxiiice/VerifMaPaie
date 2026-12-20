import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="contenu" className="mx-auto grid min-h-dvh max-w-lg content-center px-4">
      <EmptyState
        art="inbox"
        title="Page introuvable"
        description="Cette ligne ne figure pas sur notre bulletin. Vérifiez l'adresse ou revenez à l'accueil."
        action={
          <Button asChild>
            <Link href="/">Retour à l&apos;accueil</Link>
          </Button>
        }
      />
    </main>
  );
}
