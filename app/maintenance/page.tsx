import { EmptyState } from "@/components/app/empty-state";

export const metadata = { title: "Maintenance", robots: { index: false } };

export default function MaintenancePage() {
  return (
    <main id="contenu" className="mx-auto grid min-h-dvh max-w-lg content-center px-4">
      <EmptyState
        art="clock"
        title="Petite pause technique"
        description="VérifMaPaie est en maintenance pour quelques minutes. Vos données sont en sécurité ; les pointages hors ligne seront synchronisés au retour."
      />
    </main>
  );
}
