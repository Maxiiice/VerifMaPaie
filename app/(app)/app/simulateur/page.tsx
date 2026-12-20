import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Simulator } from "@/components/payroll/simulator";
import { Button } from "@/components/ui/button";
import { readProfileParams } from "@/lib/payroll/profile-schema";
import { requireUser } from "@/lib/server/dal";
import { listContracts } from "@/lib/server/hours";

export const metadata = { title: "Simulateur brut ↔ net" };

export default async function AppSimulatorPage() {
  const user = await requireUser();
  const contracts = await listContracts(user.id);
  const profiles = contracts.filter((c) => c.profile && c.params.contributions.length).map((c) => ({ id: c.id, label: c.label, params: readProfileParams(c.profile!.params) }));
  return (
    <>
      <PageHeader
        eyebrow="Outils"
        title="Simulateur brut ↔ net"
        description={profiles.length ? "Calculé avec les cotisations détaillées de votre profil de paie." : "Aucun profil avec cotisations : saisissez un taux global, ou complétez votre profil."}
        actions={
          !profiles.length && (
            <Button asChild variant="outline" size="sm">
              <Link href="/app/contrats">Compléter un profil</Link>
            </Button>
          )
        }
      />
      <Simulator profiles={profiles.length ? profiles : undefined} />
    </>
  );
}
