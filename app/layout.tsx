import type { Metadata, Viewport } from "next";
import { Fraunces, Geist_Mono, Schibsted_Grotesk } from "next/font/google";
import { NativeBridge } from "@/components/native/native-bridge";
import { ThemeScript } from "@/components/theme/theme-script";
import { SITE } from "@/lib/site";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display-serif",
  axes: ["opsz"],
  display: "swap",
});

const ui = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-ui",
  // « optional » : le texte (souvent l'élément LCP) s'affiche tout de suite avec un repli aux métriques ajustées.
  display: "optional",
});

const figures = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-figures",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — vérifiez votre fiche de paie`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  openGraph: { type: "website", locale: "fr_FR", siteName: SITE.name },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf8f1" },
    { media: "(prefers-color-scheme: dark)", color: "#151a2b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      data-theme="light"
      suppressHydrationWarning
      className={`${display.variable} ${ui.variable} ${figures.variable}`}
    >
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-dvh">
        <a
          href="#contenu"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Aller au contenu
        </a>
        {children}
        <NativeBridge />
      </body>
    </html>
  );
}
