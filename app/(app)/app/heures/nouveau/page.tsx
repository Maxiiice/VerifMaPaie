import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { EntryForm } from "@/components/hours/entry-form";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/server/dal";
import { contractsForForms } from "@/lib/server/contracts-for-forms";
import { todayKey } from "@/lib/time/tz";

export const metadata = { title: "Saisie manuelle" };

export default async function NewEntryPage({ searchParams }: PageProps<"/app/heures/nouveau">) {
  const user = await requireUser();
  const sp = await searchParams;
  const date = typeof sp.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.jour) ? sp.jour : todayKey();
  const contracts = await contractsForForms(user.id, true);
  return (
    <>
      <PageHeader eyebrow="Heures" title="Saisie manuelle" description="Pour un oubli de pointage ou une journée passée." />
      {contracts.length === 0 ? (
        <EmptyState art="folder" title="Aucun contrat" action={<Button asChild><Link href="/app/contrats/nouveau">Créer un contrat</Link></Button>} />
      ) : (
        <div className="max-w-xl rounded-3xl border bg-card p-5 shadow-card sm:p-7">
          <EntryForm contracts={contracts} values={{ date, startTime: "08:00", endTime: "16:00", breakMinutes: 0, pauses: [], kind: "NORMAL" }} />
        </div>
      )}
    </>
  );
}
