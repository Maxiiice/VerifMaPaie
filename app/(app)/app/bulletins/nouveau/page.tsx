import { PageHeader } from "@/components/app/page-header";
import { UploadForm } from "@/components/payslips/upload-form";
import { contractsForForms } from "@/lib/server/contracts-for-forms";
import { requireUser } from "@/lib/server/dal";

export const metadata = { title: "Analyser un bulletin" };

export default async function NewPayslipPage({ searchParams }: PageProps<"/app/bulletins/nouveau">) {
  const user = await requireUser();
  const sp = await searchParams;
  const contracts = await contractsForForms(user.id, true);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Bulletins" title="Analyser un bulletin" description="Vous pourrez corriger chaque ligne lue avant le contrôle final." />
      <UploadForm contracts={contracts.map((c) => ({ id: c.id, label: c.label }))} defaultContractId={typeof sp.contrat === "string" ? sp.contrat : undefined} />
    </div>
  );
}
