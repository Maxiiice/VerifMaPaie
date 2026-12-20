import Link from "next/link";
import { Article } from "@/components/marketing/article";
import { legalInfo } from "@/lib/legal";
import { SITE } from "@/lib/site";

export const metadata = {
  title: "Mentions légales",
  description: `Éditeur, hébergeur et conditions d'utilisation de ${SITE.name}.`,
  alternates: { canonical: "/mentions-legales" },
};

export default function LegalPage() {
  const legal = legalInfo();
  return (
    <Article crumbs={[{ href: "/mentions-legales", label: "Mentions légales" }]} title="Mentions légales" cta={false}>
      <h2 id="editeur">Éditeur</h2>
      <p>
        {legal.publisher}
        <br />
        {legal.address}
        <br />
        Contact : <a href={`mailto:${legal.contact}`}>{legal.contact}</a>
        <br />
        {legal.director}
      </p>
      <h2 id="hebergeur">Hébergement</h2>
      <p>{legal.host}</p>
      <h2 id="utilisation">Nature du service</h2>
      <p>
        {SITE.name} est un outil d&apos;aide à la vérification des heures et des bulletins de paie. Les calculs reposent sur les taux et informations saisis
        par l&apos;utilisateur. Les résultats sont indicatifs : ils ne constituent ni un conseil juridique ni un avis d&apos;expert paie et ne remplacent pas
        les documents officiels de votre employeur.
      </p>
      <h2 id="donnees">Données personnelles</h2>
      <p>
        Voir la <Link href="/confidentialite">politique de confidentialité</Link>.
      </p>
    </Article>
  );
}
