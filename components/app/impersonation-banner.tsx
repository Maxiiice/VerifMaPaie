import { UserRoundCog } from "lucide-react";
import { getCurrentUser } from "@/lib/server/dal";

/** Bandeau visible quand un administrateur agit dans l'espace d'un utilisateur. */
export async function ImpersonationBanner() {
  const user = await getCurrentUser();
  if (!user?.impersonatedBy) return null;
  return (
    <aside
      role="status"
      className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-gap/50 bg-gap-soft px-4 py-3 text-sm [overflow-wrap:anywhere]"
    >
      <UserRoundCog className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <strong>Mode administrateur</strong> : vous agissez dans l&apos;espace de {user.name ? `${user.name} (${user.email})` : user.email}. Vos
        modifications s&apos;appliquent à son compte.
      </span>
      <form action="/api/incarnation/fin" method="post">
        <button type="submit" className="font-semibold underline underline-offset-4">
          Revenir à l&apos;admin
        </button>
      </form>
    </aside>
  );
}
