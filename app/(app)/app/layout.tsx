import Link from "next/link";
import { Suspense } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { AdminLink } from "@/components/app/admin-link";
import { Announcements } from "@/components/app/announcements";
import { BottomNav, RailNav, SideNav } from "@/components/app/bottom-nav";
import { DemoBanner } from "@/components/app/demo-banner";
import { ImpersonationBanner } from "@/components/app/impersonation-banner";
import { OfflineBanner } from "@/components/app/offline-banner";
import { PageTransition } from "@/components/app/page-transition";
import { SwRegister } from "@/components/app/sw-register";
import { UserChip } from "@/components/app/user-chip";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <TooltipProvider delayDuration={300}>
      <div className="app-shell min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
        <aside className="app-aside sticky top-0 hidden h-dvh flex-col gap-8 border-r bg-card/50 px-4 py-6 lg:flex">
          <Link
            href="/app"
            aria-label="Accueil de l'application"
            className="px-2"
          >
            <Logo />
          </Link>
          <SideNav />
          <div className="mt-auto space-y-4">
            <Suspense fallback={null}>
              <AdminLink />
            </Suspense>
            <Suspense fallback={<div className="h-14" />}>
              <UserChip />
            </Suspense>
            <ThemeToggle />
          </div>
        </aside>
        {/* Barre latérale compacte des écrans larges et bas (paysage, écran extérieur de l'iPhone Duo) */}
        <div className="app-compact-only fixed inset-y-0 left-0 z-40 hidden w-[calc(5rem+env(safe-area-inset-left))] flex-col items-center gap-3 border-r bg-background/90 pt-[max(env(safe-area-inset-top),0.75rem)] pb-[max(env(safe-area-inset-bottom),0.75rem)] pl-[env(safe-area-inset-left)] backdrop-blur-lg rail:flex">
          <Link href="/app" aria-label="Accueil de l'application">
            <LogoMark className="size-8" />
          </Link>
          <RailNav />
          <div className="mt-auto grid justify-items-center gap-1">
            <Suspense fallback={null}>
              <AdminLink compact />
            </Suspense>
            <Suspense fallback={<div className="h-9" />}>
              <UserChip compact />
            </Suspense>
          </div>
        </div>
        <div className="app-content min-w-0 rail:pl-[calc(5rem+env(safe-area-inset-left))]">
          <header className="app-compact-only pt-safe sticky top-0 z-30 flex items-center justify-between border-b bg-background/85 px-4 py-2.5 backdrop-blur-lg lg:hidden rail:hidden">
            <Link href="/app" aria-label="Accueil de l'application">
              <LogoMark className="size-8" />
            </Link>
            <div className="flex items-center gap-1">
              <Suspense fallback={null}>
                <AdminLink compact />
              </Suspense>
              <Suspense fallback={<div className="h-9" />}>
                <UserChip compact />
              </Suspense>
            </div>
          </header>
          <OfflineBanner />
          <main
            id="contenu"
            className="mx-auto w-full max-w-5xl px-4 pt-5 pb-32 sm:px-6 lg:pt-10 lg:pb-16 rail:pt-[max(env(safe-area-inset-top),1.25rem)] rail:pr-[max(1.5rem,env(safe-area-inset-right))] rail:pb-12"
          >
            <Suspense fallback={null}>
              <ImpersonationBanner />
            </Suspense>
            <Suspense fallback={null}>
              <DemoBanner />
            </Suspense>
            <Suspense fallback={null}>
              <Announcements />
            </Suspense>
            <PageTransition>{children}</PageTransition>
          </main>
        </div>
        <BottomNav />
        <SwRegister />
      </div>
      {/* Notifications et infobulles : chargées seulement dans l'application, pas sur les pages publiques */}
      <Toaster />
    </TooltipProvider>
  );
}
