import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { getCurrentUser } from "@/lib/server/dal";

/** Bandeau du mode démo : données fictives, compte supprimé sous 24 h. */
export async function DemoBanner() {
  const user = await getCurrentUser();
  if (!user?.isDemo) return null;
  return (
    <aside className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-marker bg-marker/30 px-4 py-3 text-sm">
      <FlaskConical className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">
        <strong>Mode démo</strong> : données fictives, supprimées au bout de 24 h. Un bulletin contient une erreur volontaire : ouvrez « Bulletins ».
      </span>
      <Link href="/inscription" className="font-semibold underline underline-offset-4">
        Créer mon vrai compte
      </Link>
    </aside>
  );
}
