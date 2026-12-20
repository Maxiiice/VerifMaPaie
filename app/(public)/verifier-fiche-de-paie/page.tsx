import Link from "next/link";
import { Article, JsonLd } from "@/components/marketing/article";
import { SITE } from "@/lib/site";

export const metadata = {
  title: "Vérifier sa fiche de paie : la méthode ligne par ligne",
  description:
    "Heures payées, taux horaire, heures supplémentaires, primes, cotisations, net à payer : comment vérifier sa fiche de paie soi-même, avec ses propres taux, et repérer une erreur.",
  alternates: { canonical: "/verifier-fiche-de-paie" },
};

const STEPS = [
  { name: "Rassembler ses heures", text: "Relevé de pointage, planning ou relevé d'heures de l'agence : le nombre d'heures réellement travaillées du mois, par type (normales, supplémentaires, nuit, dimanche, jours fériés)." },
  { name: "Relever ses taux sur le bulletin", text: "Taux horaire de base, taux de majoration de chaque tranche d'heures supplémentaires, primes, taux de cotisations : ce sont eux qui servent de référence." },
  { name: "Refaire chaque multiplication", text: "Pour chaque ligne, base × taux doit donner le montant affiché, à quelques centimes près." },
  { name: "Comparer les heures payées aux heures travaillées", text: "Les heures figurant sur le bulletin doivent correspondre à vos heures pointées, tranche par tranche." },
  { name: "Contrôler les totaux", text: "La somme des éléments de salaire doit donner le brut ; le brut moins les cotisations, le net ; le net moins l'impôt prélevé à la source, le net payé." },
  { name: "Comparer avec le mois précédent", text: "Un taux qui change sans raison (taux horaire, cotisation) mérite une question à votre employeur." },
];

export default function VerifyPayslipGuide() {
  return (
    <Article
      crumbs={[{ href: "/verifier-fiche-de-paie", label: "Vérifier sa fiche de paie" }]}
      title="Vérifier sa fiche de paie, ligne par ligne"
      lead="Une erreur de paie n'a rien d'exceptionnel : une heure supplémentaire oubliée, une majoration mal appliquée, une prime absente. Voici une méthode simple pour vérifier votre bulletin vous-même."
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "HowTo",
          name: "Vérifier sa fiche de paie",
          description: metadata.description,
          step: STEPS.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: s.text })),
          publisher: { "@type": "Organization", name: SITE.name, url: SITE.url },
        }}
      />
      <h2 id="principe">Le principe : vos taux, vos heures</h2>
      <p>
        Il n&apos;existe pas un taux unique valable pour tout le monde. Le taux horaire, les majorations des heures supplémentaires ou de nuit, les primes et
        une partie des cotisations dépendent de votre contrat, de votre convention collective, de votre entreprise, et évoluent dans le temps. La seule base
        fiable, c&apos;est <strong>ce qui est écrit sur vos documents</strong> : contrat, avenant, bulletin, accord d&apos;entreprise.
      </p>
      <p>
        C&apos;est pour cela que VérifMaPaie ne contient <strong>aucun taux légal codé en dur</strong> : il reprend les taux de votre bulletin (que vous
        validez), puis vérifie que tout s&apos;enchaîne correctement. Un taux que vous laissez vide n&apos;est pas contrôlé, plutôt que d&apos;être deviné.
      </p>

      <h2 id="methode">La méthode en 6 étapes</h2>
      <ol>
        {STEPS.map((s) => (
          <li key={s.name}>
            <strong>{s.name}.</strong> {s.text}
          </li>
        ))}
      </ol>

      <h2 id="lignes">Les lignes à regarder en priorité</h2>
      <h3 id="heures">Heures normales et heures supplémentaires</h3>
      <p>
        Les heures au-delà de la durée prévue au contrat apparaissent sur des lignes distinctes, souvent par tranche, avec chacune son taux de majoration.
        Vérifiez le <em>nombre</em> d&apos;heures de chaque tranche et le <em>taux</em> appliqué : c&apos;est la source d&apos;écart la plus fréquente. À temps
        partiel, on parle d&apos;heures complémentaires.
      </p>
      <h3 id="majorations">Nuit, dimanche, jours fériés, astreintes</h3>
      <p>
        Ces majorations dépendent presque toujours de la convention collective ou d&apos;un accord. Repérez les heures concernées dans votre pointage et
        comparez avec les lignes du bulletin.
      </p>
      <h3 id="fin-contrat">Fin de mission ou de contrat</h3>
      <p>
        En intérim ou en CDD, la dernière paie comporte souvent une indemnité de fin de mission ou de précarité et une indemnité compensatrice de congés
        payés, calculées en pourcentage d&apos;une base. Vérifiez la base retenue et le pourcentage indiqué.
      </p>
      <h3 id="cotisations">Cotisations et net</h3>
      <p>
        Chaque cotisation salariale se lit « base × taux = montant ». Les totaux doivent ensuite tomber juste : brut, net avant impôt, prélèvement à la
        source, net payé.
      </p>

      <h2 id="outil">Ce que fait VérifMaPaie à votre place</h2>
      <ul>
        <li>lit votre bulletin PDF ou photo, et vous laisse corriger chaque ligne ;</li>
        <li>refait toutes les multiplications et tous les totaux ;</li>
        <li>compare les heures payées à vos heures pointées, tranche par tranche ;</li>
        <li>recalcule la paie attendue avec <strong>vos</strong> taux et signale les écarts, les lignes manquantes et les taux qui changent ;</li>
        <li>
          prépare, si besoin, un{" "}
          <Link href="/inscription">courrier de réclamation</Link> chiffré.
        </li>
      </ul>
      <p>
        Pour estimer rapidement un net à partir d&apos;un brut, utilisez le <Link href="/simulateur-brut-net">simulateur brut ↔ net</Link>. Si vous êtes
        intérimaire, lisez aussi notre guide sur le <Link href="/calcul-heures-interim">calcul des heures en intérim</Link>.
      </p>

      <h2 id="erreur">Vous avez trouvé une erreur ?</h2>
      <p>
        Commencez par en parler à votre service paie ou à votre agence, document à l&apos;appui : la plupart des erreurs se règlent sur la paie suivante.
        Gardez une trace écrite. Si le désaccord persiste, les représentants du personnel, l&apos;inspection du travail ou un conseiller peuvent vous
        orienter.
      </p>
    </Article>
  );
}
