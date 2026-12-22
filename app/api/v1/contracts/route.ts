import { db } from "@/lib/db";
import { ok, readJson, unauthorized } from "@/lib/server/api";
import { contractView } from "@/lib/server/api-views";
import { getCurrentUser } from "@/lib/server/dal";
import { todayKey } from "@/lib/time/tz";
import { contractSchema } from "@/lib/validation/entries";

/** Création d'un contrat depuis l'application (mêmes règles que le formulaire du site). */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const input = await readJson(req, contractSchema);
  if (!input.ok) return input.res;
  const d = input.data;
  const today = todayKey();
  const created = await db.contract.create({
    data: {
      userId: user.id,
      type: d.type,
      label: d.label,
      employerName: d.employerName,
      clientCompany: d.clientCompany || null,
      startDate: new Date(`${d.startDate}T00:00:00Z`),
      endDate: d.endDate ? new Date(`${d.endDate}T00:00:00Z`) : null,
      weeklyHours: d.weeklyHours,
      holidayRegion: d.holidayRegion,
      status: d.startDate > today ? "PLANNED" : d.endDate && d.endDate < today ? "ENDED" : "ACTIVE",
    },
    include: { missions: true },
  });
  if (!user.onboardedAt) await db.user.update({ where: { id: user.id }, data: { onboardedAt: new Date() } });
  return ok({ contract: contractView(created) }, 201);
}
