import type { Metadata } from "next";
import Link from "next/link";
import { Simulator } from "@/components/payroll/simulator";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Simulateur salaire brut ↔ net avec vos propres taux",
  description: "Convertissez un salaire brut en net (et inversement) avec le taux de cotisations et le taux de prélèvement à la source lus sur votre bulletin. Gratuit, sans inscription.",
  alternates: { canonical: "/simulateur-brut-net" },
};

export default function PublicSimulatorPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <header className="mb-10 max-w-2xl">
        <p className="text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">Simulateur</p>
        <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">Brut ↔ net, avec vos taux à vous</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Les simulateurs génériques appliquent un taux moyen. Ici, vous recopiez celui de votre bulletin : le résultat correspond à votre situation, pas à une moyenne.
        </p>
      </header>
      <Simulator />
      <section className="mt-14 grid gap-8 md:grid-cols-2" aria-labelledby="how">
        <div>
          <h2 id="how" className="text-2xl font-semibold">
            Où trouver mon taux de cotisations ?
          </h2>
          <p className="mt-3 text-muted-foreground">
            En bas du bloc des cotisations, votre bulletin indique le total des cotisations salariales. Divisez-le par le salaire brut et multipliez par 100 : c&apos;est
            votre taux global. Le taux de prélèvement à la source figure sur la ligne « Impôt sur le revenu prélevé à la source ».
          </p>
        </div>
        <div className="rounded-3xl bg-marker/40 p-6">
          <h2 className="text-2xl font-semibold">Aller plus loin</h2>
          <p className="mt-3">Avec un compte, le simulateur utilise le détail de vos cotisations (plafonds, CSG…) et vos bulletins sont vérifiés ligne par ligne.</p>
          <Button asChild variant="default" className="mt-4">
            <Link href="/inscription">Créer mon espace gratuit</Link>
          </Button>
        </div>
      </section>
      <p className="mt-10 text-xs text-muted-foreground">{SITE.disclaimer}</p>
    </div>
  );
}
