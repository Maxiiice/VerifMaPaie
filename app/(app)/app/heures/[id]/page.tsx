import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { EntryForm } from "@/components/hours/entry-form";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { contractsForForms } from "@/lib/server/contracts-for-forms";
import { breakMinutesOf, readBreaks, toPauseInputs } from "@/lib/time/breaks";
import { dayKey, timeOfDay } from "@/lib/time/tz";

export const metadata = { title: "Modifier un pointage" };

export default async function EditEntryPage({ params }: PageProps<"/app/heures/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const [entry, contracts] = await Promise.all([db.timeEntry.findFirst({ where: { id, userId: user.id } }), contractsForForms(user.id, true)]);
  if (!entry) notFound();
  const breaks = readBreaks(entry.breaks);
  return (
    <>
      <PageHeader eyebrow="Heures" title="Modifier le pointage" />
      <div className="max-w-xl rounded-3xl border bg-card p-5 shadow-card sm:p-7">
        <EntryForm
          contracts={contracts}
          values={{
            clientId: entry.clientId,
            contractId: entry.contractId,
            missionId: entry.missionId,
            date: dayKey(entry.start),
            startTime: timeOfDay(entry.start),
            endTime: entry.end ? timeOfDay(entry.end) : timeOfDay(new Date()),
            pauses: toPauseInputs(breaks),
            breakMinutes: Math.max(0, entry.breakMinutes - breakMinutesOf(breaks)),
            kind: entry.kind,
            note: entry.note,
          }}
        />
      </div>
    </>
  );
}
