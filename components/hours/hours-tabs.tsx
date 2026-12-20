"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const TABS = [
  { href: "/app/heures", label: "Calendrier" },
  { href: "/app/heures/nouveau", label: "Saisie" },
  { href: "/app/heures/frais", label: "Frais" },
  { href: "/app/heures/modeles", label: "Modèles" },
  { href: "/app/heures/export", label: "Export" },
];

export function HoursTabs() {
  return (
    <Suspense fallback={<TabsView pathname="" />}>
      <TabsLive />
    </Suspense>
  );
}

function TabsLive() {
  return <TabsView pathname={usePathname()} />;
}

function TabsView({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Rubriques des heures" className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 rounded-2xl bg-muted p-1">
        {TABS.map((t) => {
          const active = pathname === t.href;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className="flex h-10 items-center rounded-xl px-4 text-sm font-medium text-muted-foreground transition-colors aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-card"
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
