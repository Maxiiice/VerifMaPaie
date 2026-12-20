import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SITE } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t bg-muted/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">{SITE.disclaimer}</p>
          <ThemeToggle />
        </div>
        <nav aria-label="Guides" className="space-y-2 text-sm">
          <p className="font-semibold">Guides</p>
          <ul className="space-y-2 text-muted-foreground">
            <li><Link className="hover:text-foreground" href="/verifier-fiche-de-paie">Vérifier sa fiche de paie</Link></li>
            <li><Link className="hover:text-foreground" href="/calcul-heures-interim">Calcul des heures en intérim</Link></li>
            <li><Link className="hover:text-foreground" href="/simulateur-brut-net">Simulateur brut ↔ net</Link></li>
            <li><Link className="hover:text-foreground" href="/blog">Blog</Link></li>
          </ul>
        </nav>
        <nav aria-label="Informations" className="space-y-2 text-sm">
          <p className="font-semibold">Informations</p>
          <ul className="space-y-2 text-muted-foreground">
            <li><Link className="hover:text-foreground" href="/faq">Questions fréquentes</Link></li>
            <li><Link className="hover:text-foreground" href="/confidentialite">Confidentialité</Link></li>
            <li><Link className="hover:text-foreground" href="/mentions-legales">Mentions légales</Link></li>
            <li><Link className="hover:text-foreground" href="/demo">Essayer la démo</Link></li>
          </ul>
        </nav>
      </div>
      <p className="border-t py-6 text-center text-xs text-muted-foreground">
        © {SITE.name} — outil d&apos;aide, ne remplace pas un expert paie.
      </p>
    </footer>
  );
}
