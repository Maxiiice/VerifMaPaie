"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { FileText, Gauge, ScrollText, ServerCog, SpellCheck, Users } from "lucide-react";
import { cn } from "cn";

const ITEMS = [
  { href: "/admin", label: "Tableau de bord", Icon: Gauge, exact: true },
  { href: "/admin/utilisateurs", label: "Utilisateurs", Icon: Users },
  { href: "/admin/audit", label: "Journal d'audit", Icon: ScrollText },
  { href: "/admin/contenu", label: "Contenu", Icon: FileText },
  { href: "/admin/parser", label: "Parser", Icon: SpellCheck },
  { href: "/admin/systeme", label: "Système", Icon: ServerCog },
];

function View({ pathname }: { pathname: string }) {
  return (
    <ul className="flex gap-1 overflow-x-auto lg:flex-col">
      {ITEMS.map(({ href, label, Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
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
