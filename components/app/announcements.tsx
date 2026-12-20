import { connection } from "next/server";
import { Info, Megaphone, TriangleAlert } from "lucide-react";
import { db } from "@/lib/db";
import { cn } from "cn";

/** Annonces in-app actives (gérées depuis /admin/contenu). */
export async function Announcements() {
  await connection();
  const now = new Date();
  const items = await db.announcement
    .findMany({
      where: { active: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      orderBy: { startsAt: "desc" },
      take: 2,
    })
    .catch(() => []);
  if (!items.length) return null;
  return (
    <div className="mb-6 space-y-2">
      {items.map((a) => {
        const Icon = a.level === "WARNING" ? TriangleAlert : a.level === "SUCCESS" ? Megaphone : Info;
        return (
          <aside
            key={a.id}
            className={cn(
              "flex gap-3 rounded-2xl border px-4 py-3 text-sm",
              a.level === "WARNING" && "border-missing/30 bg-missing-soft",
              a.level === "SUCCESS" && "border-ok/30 bg-ok-soft",
              a.level === "INFO" && "bg-card",
            )}
          >
            <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">{a.title}</p>
              <p className="text-muted-foreground">{a.body}</p>
            </div>
          </aside>
        );
      })}
    </div>
  );
}
