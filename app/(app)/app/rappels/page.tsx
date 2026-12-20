import { PageHeader } from "@/components/app/page-header";
import { ReminderSettings } from "@/components/reminders/reminder-settings";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";

export const metadata = { title: "Rappels" };

export default async function RemindersPage() {
  const user = await requireUser();
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { reminderTime: true } });
  return (
    <div className="max-w-2xl">
      <PageHeader eyebrow="Notifications" title="Rappels de pointage" description="Ne plus oublier de noter vos heures, même sans ouvrir l'application." />
      <ReminderSettings reminderTime={u.reminderTime} />
    </div>
  );
}
