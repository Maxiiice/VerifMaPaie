import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export const metadata = { title: { default: "Administration", template: "%s · Admin VérifMaPaie" }, robots: { index: false, follow: false } };

/** Espace d'administration : mise en page séparée, chaque page vérifie le rôle SUPER_ADMIN. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="bg-ink px-4 py-5 text-paper lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-8 dark:bg-card dark:text-foreground">
        <Link href="/admin" className="mb-4 flex items-center gap-2.5 px-2 lg:mb-0">
          <LogoMark className="size-8" />
          <span className="text-sm leading-tight font-semibold">
            VérifMaPaie
            <span className="flex items-center gap-1 text-xs font-normal opacity-70">
              <ShieldCheck className="size-3" aria-hidden /> Administration
            </span>
          </span>
        </Link>
        <AdminNav />
        <Link href="/app" className="mt-3 flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-paper/70 transition-colors hover:bg-paper/10 hover:text-paper lg:mt-auto dark:text-foreground/70 dark:hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Mon espace
        </Link>
        <div className="hidden lg:block">
          <ThemeToggle />
        </div>
      </aside>
      <main id="contenu" className="min-w-0 overflow-x-clip px-4 py-6 sm:px-8 lg:py-10">
        {children}
      </main>
    </div>
  );
}
