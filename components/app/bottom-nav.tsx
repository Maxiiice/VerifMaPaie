"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "cn";
import { NAV_ITEMS } from "./nav-items";

function isActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function BottomNavView({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Navigation de l'application" className="app-compact-only pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur-lg lg:hidden rail:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-1.5">
        {NAV_ITEMS.map(({ href, label, Icon, ...rest }) => {
          const active = isActive(pathname, href, "exact" in rest ? rest.exact : false);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="group touch-target flex flex-col items-center justify-center gap-1 rounded-2xl text-[0.7rem] font-medium text-muted-foreground aria-[current=page]:text-foreground"
              >
                <span
                  className={cn(
                    "grid h-8 w-14 place-items-center rounded-full transition-[background-color,transform] duration-300 ease-(--ease-spring)",
                    active ? "scale-100 bg-marker text-marker-ink" : "scale-90 group-active:scale-85",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SideNavView({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Navigation de l'application" className="grid gap-1">
      {NAV_ITEMS.map(({ href, label, Icon, ...rest }) => {
        const active = isActive(pathname, href, "exact" in rest ? rest.exact : false);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-marker aria-[current=page]:text-marker-ink"
          >
            <Icon className="size-[1.15rem]" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Onglets sur le côté (écrans larges et bas) : symbole et libellé, ordre identique à la barre du bas. */
function RailNavView({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Navigation de l'application" className="w-full">
      <ul className="grid gap-1 px-1.5">
        {NAV_ITEMS.map(({ href, label, Icon, ...rest }) => {
          const active = isActive(pathname, href, "exact" in rest ? rest.exact : false);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="group flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-2xl text-[0.68rem] leading-tight font-medium text-muted-foreground aria-[current=page]:text-foreground"
              >
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-marker text-marker-ink")}>
                  <Icon className="size-[1.15rem]" aria-hidden />
                </span>
                <span className="max-w-full truncate px-0.5">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function RailNavLive() {
  return <RailNavView pathname={usePathname()} />;
}

export function RailNav() {
  return (
    <Suspense fallback={<RailNavView pathname="" />}>
      <RailNavLive />
    </Suspense>
  );
}

function BottomNavLive() {
  return <BottomNavView pathname={usePathname()} />;
}

function SideNavLive() {
  return <SideNavView pathname={usePathname()} />;
}

/** Barre de navigation basse, zone du pouce (mobile). Le repli statique évite tout saut de mise en page. */
export function BottomNav() {
  return (
    <Suspense fallback={<BottomNavView pathname="" />}>
      <BottomNavLive />
    </Suspense>
  );
}

export function SideNav() {
  return (
    <Suspense fallback={<SideNavView pathname="" />}>
      <SideNavLive />
    </Suspense>
  );
}
