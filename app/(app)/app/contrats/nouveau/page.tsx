import { PageHeader } from "@/components/app/page-header";
import { ContractForm } from "@/components/contracts/contract-form";
import { requireUser } from "@/lib/server/dal";

export const metadata = { title: "Nouveau contrat" };

export default async function NewContractPage() {
  await requireUser();
  return (
    <>
      <PageHeader eyebrow="Contrats" title="Nouveau contrat" description="Vous pourrez ensuite saisir les taux de votre bulletin dans le profil de paie." />
      <div className="max-w-2xl rounded-3xl border bg-card p-5 shadow-card sm:p-7">
        <ContractForm submitLabel="Créer le contrat" values={{ startDate: new Date().toISOString().slice(0, 10) }} />
      </div>
    </>
  );
}
