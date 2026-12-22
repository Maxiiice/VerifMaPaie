"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { ChartColumn, Database, FileText, Gauge, ScrollText, ServerCog, Smartphone, SpellCheck, Users } from "lucide-react";
import { cn } from "cn";

type Item = { href: string; label: string; Icon: typeof Gauge; exact?: boolean; match?: string };

const ITEMS: Item[] = [
  { href: "/admin", label: "Tableau de bord", Icon: Gauge, exact: true },
  { href: "/admin/statistiques", label: "Statistiques", Icon: ChartColumn },
  { href: "/admin/utilisateurs", label: "Utilisateurs", Icon: Users },
  { href: "/admin/donnees/bulletins", match: "/admin/donnees", label: "Données", Icon: Database },
  { href: "/admin/audit", label: "Journal d'audit", Icon: ScrollText },
  { href: "/admin/contenu", label: "Contenu", Icon: FileText },
  { href: "/admin/parser", label: "Parser", Icon: SpellCheck },
  { href: "/admin/application", label: "Application mobile", Icon: Smartphone },
  { href: "/admin/systeme", label: "Système", Icon: ServerCog },
];

function View({ pathname }: { pathname: string }) {
  return (
    <ul className="flex gap-1 overflow-x-auto lg:flex-col">
      {ITEMS.map(({ href, label, Icon, exact, match }) => {
        const active = exact ? pathname === href : pathname.startsWith(match ?? href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium whitespace-nowrap text-paper/70 transition-colors hover:bg-paper/10 hover:text-paper",
                active && "bg-paper/15 text-paper",
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Live() {
  return <View pathname={usePathname()} />;
}

export function AdminNav() {
  return (
    <nav aria-label="Administration">
      <Suspense fallback={<View pathname="" />}>
        <Live />
      </Suspense>
    </nav>
  );
}
