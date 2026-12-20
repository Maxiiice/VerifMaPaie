import Link from "next/link";
import { getCurrentUser } from "@/lib/server/dal";

export async function UserChip({ compact = false }: { compact?: boolean }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const initials = (user.name ?? user.email).slice(0, 2).toUpperCase();
  return (
    <Link
      href="/app/compte"
      className="flex items-center gap-3 rounded-2xl p-1.5 transition-colors hover:bg-muted"
      aria-label={`Mon compte (${user.name ?? user.email})`}
    >
      <span className="grid size-9 place-items-center rounded-full bg-ink text-xs font-bold text-paper dark:bg-marker dark:text-marker-ink">
        {initials}
      </span>
      {!compact && (
        <span className="min-w-0 text-sm">
          <span className="block truncate font-medium">{user.name ?? "Mon compte"}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.isDemo ? "Mode démo" : user.email}</span>
        </span>
      )}
    </Link>
  );
}
