import Link from "next/link";
import { Check, FileUp, PenLine, Play, Smartphone, Square, Files as FilesIcon } from "lucide-react";
import { ContractForm } from "@/components/contracts/contract-form";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { cn } from "cn";
import { finishOnboardingAction } from "./actions";

export const metadata = { title: "Bienvenue" };

const STEPS = ["Votre contrat", "Vos taux", "Pointer"] as const;

function Stepper({ current }: { current: number }) {
  return (
    <ol className="mb-8 grid grid-cols-3 gap-2" aria-label="Étapes de démarrage">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "current" : "todo";
        return (
          <li key={label} aria-current={state === "current" ? "step" : undefined} className="grid gap-2">
            <span className={cn("h-1.5 rounded-full", state === "todo" ? "bg-muted" : "bg-foreground")} aria-hidden />
            <span className={cn("flex items-center gap-1.5 text-xs font-medium sm:text-sm", state === "todo" && "text-muted-foreground")}>
              {state === "done" ? <Check className="size-3.5" aria-hidden /> : <span className="figures">{n}.</span>}
              {label}
              <span className="sr-only">{state === "done" ? " (terminée)" : state === "current" ? " (en cours)" : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Skip() {
  return (
    <form action={finishOnboardingAction} className="mt-6 text-center">
      <button type="submit" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        Passer et aller à l&apos;application
      </button>
    </form>
  );
}

/** Onboarding en 3 étapes : contrat, taux (préremplis depuis un bulletin ou saisis), pointage. */
export default async function WelcomePage({ searchParams }: PageProps<"/app/bienvenue">) {
  const user = await requireUser();
  const sp = await searchParams;
  const contract = await db.contract.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { id: true, label: true } });
  const asked = Number(sp.etape) || 1;
  const step = !contract ? 1 : Math.min(3, Math.max(2, asked));

  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-sm font-medium text-muted-foreground">Bienvenue{user.name ? `, ${user.name}` : ""} 👋</p>
      <h1 className="mt-1 mb-6 text-3xl font-semibold sm:text-4xl">
        {step === 1 ? "Pour commencer, votre contrat" : step === 2 ? "Les taux de votre bulletin" : "Pointer en un geste"}
      </h1>
      <Stepper current={step} />

      {step === 1 && (
        <Link
          href="/app/import"
          className="group mb-4 flex items-center gap-4 rounded-3xl border-2 border-marker bg-card p-5 shadow-card transition-transform hover:-translate-y-0.5"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-marker text-marker-ink">
            <FilesIcon className="size-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold">J&apos;ai déjà des bulletins : tout importer d&apos;un coup</span>
            <span className="block text-sm text-muted-foreground">
              Recommandé. Déposez vos bulletins et contrats des mois passés : contrats et taux sont remplis automatiquement, vous validez un
              récapitulatif.
            </span>
          </span>
        </Link>
      )}
      {step === 1 && (
        <div className="rounded-3xl border bg-card p-5 shadow-card sm:p-7">
          <p className="mb-5 text-muted-foreground">
            Ou créez votre contrat à la main. Intérim, CDI, CDD… Vous pourrez en ajouter d&apos;autres ensuite si vous cumulez plusieurs employeurs.
          </p>
          <ContractForm submitLabel="Continuer" next="/app/bienvenue?etape=2" values={{ startDate: new Date().toISOString().slice(0, 10) }} />
        </div>
      )}

      {step === 2 && contract && (
        <div className="grid gap-4">
          <p className="text-muted-foreground">
            VérifMaPaie ne connaît aucun taux à l&apos;avance : il utilise <strong className="text-foreground">ceux de votre bulletin</strong> (taux horaire,
            majorations, cotisations…). Une valeur laissée vide n&apos;est simplement pas contrôlée.
          </p>
          <Link href="/app/bulletins/nouveau" className="group flex items-center gap-4 rounded-3xl border bg-card p-5 shadow-card transition-transform hover:-translate-y-0.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-marker text-marker-ink">
              <FileUp className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">Déposer mon dernier bulletin</span>
              <span className="block text-sm text-muted-foreground">Recommandé : les taux sont lus puis proposés pour le profil « {contract.label} », vous validez.</span>
            </span>
          </Link>
          <Link href={`/app/contrats/${contract.id}/profil`} className="group flex items-center gap-4 rounded-3xl border bg-card p-5 shadow-card transition-transform hover:-translate-y-0.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-muted">
              <PenLine className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">Saisir mes taux à la main</span>
              <span className="block text-sm text-muted-foreground">Bulletin sous les yeux, en quelques minutes.</span>
            </span>
          </Link>
          <Button asChild variant="outline" className="w-fit">
            <Link href="/app/bienvenue?etape=3">Plus tard, continuer</Link>
          </Button>
        </div>
      )}

      {step === 3 && (
        <div className="grid gap-4">
          <ul className="grid gap-3">
            <li className="flex gap-4 rounded-3xl border bg-card p-5">
              <Play className="mt-0.5 size-5 shrink-0" aria-hidden />
              <p>
                <strong>« Je commence »</strong> en arrivant, <strong>« Je termine »</strong> en partant. Les pauses se déduisent, les heures de nuit, de dimanche
                et de jours fériés se repèrent toutes seules.
              </p>
            </li>
            <li className="flex gap-4 rounded-3xl border bg-card p-5">
              <Square className="mt-0.5 size-5 shrink-0" aria-hidden />
              <p>Oublié de pointer ? Ajoutez la journée après coup, ou utilisez un modèle d&apos;horaires.</p>
            </li>
            <li className="flex gap-4 rounded-3xl border bg-card p-5">
              <Smartphone className="mt-0.5 size-5 shrink-0" aria-hidden />
              <p>
                Installez l&apos;application sur votre écran d&apos;accueil (menu du navigateur → « Ajouter à l&apos;écran d&apos;accueil ») : le pointage marche même
                sans réseau. Vous pouvez aussi activer un{" "}
                <Link href="/app/rappels" className="underline underline-offset-4">
                  rappel quotidien
                </Link>
                .
              </p>
            </li>
          </ul>
          <form action={finishOnboardingAction}>
            <Button type="submit" size="lg">
              C&apos;est parti
            </Button>
          </form>
        </div>
      )}

      {step < 3 && <Skip />}
    </div>
  );
}
