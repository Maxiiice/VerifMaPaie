import Link from "next/link";
import { ArrowRight, BarChart3, Bell, Calculator, FolderKanban, Palmtree, Scale, UserRound } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { requireUser } from "@/lib/server/dal";

export const metadata = { title: "Plus" };

const ITEMS = [
  { href: "/app/paie", label: "Paie attendue", text: "Votre bulletin recalculé depuis vos heures et vos taux.", Icon: Calculator },
  { href: "/app/contrats", label: "Contrats et profils de paie", text: "Employeurs, missions, taux versionnés.", Icon: FolderKanban },
  { href: "/app/historique", label: "Historique", text: "Heures et bulletins sur 12 mois.", Icon: BarChart3 },
  { href: "/app/simulateur", label: "Simulateur brut ↔ net", text: "Avec les cotisations de votre profil.", Icon: Scale },
  { href: "/app/conges", label: "Congés et RTT", text: "Jours acquis, pris et restants.", Icon: Palmtree },
  { href: "/app/rappels", label: "Rappels", text: "Une notification si vous oubliez de pointer.", Icon: Bell },
  { href: "/app/compte", label: "Mon compte", text: "Export de vos données, mot de passe, suppression.", Icon: UserRound },
];

export default async function MorePage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Plus" />
      <ul className="grid gap-3 sm:grid-cols-2">
        {ITEMS.map(({ href, label, text, Icon }) => (
          <li key={href}>
            <Link href={href} className="group flex h-full items-center gap-4 rounded-3xl border bg-card p-5 shadow-card transition-transform duration-300 hover:-translate-y-0.5">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-marker text-marker-ink">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-muted-foreground">{text}</span>
              </span>
              <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
