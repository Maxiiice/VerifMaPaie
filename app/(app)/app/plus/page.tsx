import Link from "next/link";
import { ArrowRight, Calculator, FolderKanban } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { requireUser } from "@/lib/server/dal";

export const metadata = { title: "Plus" };

const ITEMS = [
  { href: "/app/paie", label: "Paie attendue", text: "Votre bulletin recalculé depuis vos heures et vos taux.", Icon: Calculator },
  { href: "/app/contrats", label: "Contrats et profils de paie", text: "Employeurs, missions, taux versionnés.", Icon: FolderKanban },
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
