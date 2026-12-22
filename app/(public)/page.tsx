import Link from "next/link";
import { ArrowRight, CalendarClock, FileSearch, ShieldCheck, SlidersHorizontal, WifiOff, Workflow } from "lucide-react";
import { AnnotatedPayslip } from "@/components/marketing/annotated-payslip";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

export const metadata = {
  title: { absolute: "VérifMaPaie — vérifier sa fiche de paie et calculer ses heures" },
  alternates: { canonical: "/" },
};

const steps = [
  {
    n: "01",
    title: "Pointez",
    text: "« Je commence », « Je termine ». Même sans réseau : la synchronisation se fait au retour de la connexion.",
  },
  {
    n: "02",
    title: "Déposez votre bulletin",
    text: "PDF ou photo. Les lignes sont lues automatiquement, et vous pouvez tout corriger à la main.",
  },
  {
    n: "03",
    title: "Lisez le verdict",
    text: "Chaque ligne passe en OK, écart, manquant ou non paramétré, avec une explication en français simple.",
  },
];

const features = [
  { Icon: CalendarClock, title: "Toutes vos heures", text: "Normales, HS par tranche, complémentaires, nuit, dimanche, férié, astreinte. Les jours fériés sont détectés automatiquement." },
  { Icon: SlidersHorizontal, title: "Vos taux, pas les nôtres", text: "Aucun taux légal codé en dur : vous saisissez (ou validez) les taux de votre bulletin. Une valeur vide n'est jamais contrôlée." },
  { Icon: FileSearch, title: "Contrôles ligne à ligne", text: "Base × taux = montant, total brut et net, heures payées contre heures pointées, majorations, lignes manquantes." },
  { Icon: Workflow, title: "Multi-contrats", text: "Intérim, CDI, CDD, temps partiel, saisonnier, apprenti — et plusieurs employeurs en même temps." },
  { Icon: WifiOff, title: "Hors ligne", text: "Application installable. Le pointage fonctionne en cave, en entrepôt ou en chantier." },
  { Icon: ShieldCheck, title: "Bulletins chiffrés", text: "Vos fichiers sont chiffrés (AES-256-GCM). Chaque accès par un administrateur est journalisé automatiquement." },
];

export default function HomePage() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-10 pb-16 sm:px-6 md:pt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-8">
        <div className="space-y-7">
          <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-ok" aria-hidden /> Intérim · CDI · CDD · temps partiel · saisonnier · apprenti
          </p>
          <h1 className="text-[2.6rem] leading-[1.02] font-semibold sm:text-6xl lg:text-[4.1rem]">
            Votre fiche de paie, <span className="marker">vérifiée</span> ligne par ligne.
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            Pointez vos heures en un geste, déposez votre bulletin : VérifMaPaie recalcule ce que vous auriez dû
            toucher, avec <strong className="font-semibold text-foreground">vos propres taux</strong>, et vous montre où ça coince.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/inscription">
                Créer mon espace gratuit <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/demo">Voir la démo</Link>
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">Sans carte bancaire. Vos données restent les vôtres : export et suppression en un clic.</p>
        </div>
        <AnnotatedPayslip className="animate-rise" />
      </section>

      <section aria-labelledby="etapes" className="border-y bg-card/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 id="etapes" className="text-3xl font-semibold sm:text-4xl">Trois gestes, pas un de plus.</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <li key={s.n} className="relative rounded-3xl border bg-background p-6">
                <span className="figures text-sm text-muted-foreground">{s.n}</span>
                <h3 className="mt-3 text-2xl font-semibold">{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="fonctions" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <h2 id="fonctions" className="text-3xl font-semibold sm:text-4xl">
            Conçu pour celles et ceux qui <span className="marker">comptent leurs heures</span>.
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Préparateurs, caristes, soignantes, serveurs, saisonniers, apprentis : quand on cumule les missions et les
            horaires décalés, une erreur de paie passe vite inaperçue.
          </p>
        </div>
        <ul className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ Icon, title, text }) => (
            <li key={title} className="space-y-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-marker text-marker-ink">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="font-sans text-lg font-semibold tracking-normal">{title}</h3>
              <p className="text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-14 text-paper sm:px-12 dark:bg-card dark:text-foreground">
          <h2 className="max-w-2xl text-3xl font-semibold sm:text-5xl">
            Un doute sur votre paie de ce mois-ci&nbsp;?
          </h2>
          <p className="mt-4 max-w-xl text-lg opacity-80">
            Créez votre espace en 30 secondes, pointez dès aujourd&apos;hui, vérifiez à la fin du mois.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="marker">
              <Link href="/inscription">Je commence</Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="text-inherit hover:bg-white/10">
              <Link href="/verifier-fiche-de-paie">Comment ça marche ?</Link>
            </Button>
          </div>
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-muted-foreground">{SITE.disclaimer}</p>
      </section>
    </>
  );
}
