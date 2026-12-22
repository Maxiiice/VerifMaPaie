import Link from "next/link";
import { cn } from "cn";

const TABS = [
  { href: "/admin/donnees/bulletins", label: "Bulletins" },
  { href: "/admin/donnees/contrats", label: "Contrats" },
  { href: "/admin/donnees/imports", label: "Imports en attente" },
] as const;

/** Onglets des listes transversales (tous les comptes). */
export function DataTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav aria-label="Listes de données" className="mb-5 flex gap-1 overflow-x-auto border-b">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.href === current ? "page" : undefined}
          className={cn("-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground", t.href === current && "border-foreground text-foreground")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export const DATA_DESCRIPTION = "Vue transversale de tous les comptes. Chaque consultation est inscrite au journal d'audit ; le détail s'ouvre depuis la fiche de l'utilisateur.";
