import "server-only";
import { db } from "@/lib/db";

export async function contractsForForms(userId: string, includeEnded = false) {
  const contracts = await db.contract.findMany({
    where: { userId, ...(includeEnded ? {} : { status: { not: "ENDED" } }) },
    select: { id: true, label: true, missions: { select: { id: true, label: true }, orderBy: { startDate: "desc" } } },
    orderBy: { startDate: "desc" },
  });
  return contracts;
}
