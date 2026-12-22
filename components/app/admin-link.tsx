import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getSessionUser } from "@/lib/server/dal";
import { cn } from "cn";

/** Raccourci vers l'administration, visible seulement pour un compte SUPER_ADMIN (hors « se connecter en tant que »). */
export async function AdminLink({ compact = false }: { compact?: boolean }) {
  const user = await getSessionUser();
  if (user?.role !== "SUPER_ADMIN") return null;
  return (
    <Link
      href="/admin"
      aria-label={compact ? "Administration" : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-muted",
        compact ? "size-9 justify-center" : "h-10 border px-3",
      )}
    >
      <ShieldCheck className="size-4" aria-hidden />
      {!compact && "Administration"}
    </Link>
  );
}
