import type { Metadata } from "next";
import { CalendarCheck, FileSearch, Timer } from "lucide-react";
import { DemoButton } from "@/components/marketing/demo-button";

export const metadata: Metadata = {
  title: "Essayer la démo",
  description: "Explorez VérifMaPaie avec un compte fictif : deux mois de pointages et un bulletin d'intérim contenant une erreur à trouver.",
  alternates: { canonical: "/demo" },
};

const POINTS = [
  { Icon: Timer, text: "Deux mois de pointages d'intérim, avec heures supplémentaires et heures de nuit." },
  { Icon: FileSearch, text: "Un bulletin analysé contenant une erreur volontaire : à vous de la retrouver." },
  { Icon: CalendarCheck, text: "Tout est modifiable. Le compte et ses données disparaissent au bout de 24 h." },
];

export default function DemoPage() {
  return (
    <div className="mx-auto grid max-w-3xl gap-10 px-4 py-16 sm:px-6">
      <header>
        <p className="text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">Démo</p>
        <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">Essayez sans rien saisir</h1>
        <p className="mt-4 text-lg text-muted-foreground">Un espace fictif est créé pour vous en quelques secondes, sans e-mail ni mot de passe.</p>
      </header>
      <ul className="grid gap-4">
        {POINTS.map(({ Icon, text }) => (
          <li key={text} className="flex items-start gap-4 rounded-3xl border bg-card p-5 shadow-card">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-marker text-marker-ink">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="pt-2.5">{text}</span>
          </li>
        ))}
      </ul>
      <div className="max-w-sm">
        <DemoButton />
      </div>
    </div>
  );
}
