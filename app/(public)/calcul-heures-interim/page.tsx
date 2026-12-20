import Link from "next/link";
import { Article, JsonLd } from "@/components/marketing/article";
import { SITE } from "@/lib/site";

export const metadata = {
  title: "Calcul des heures en intérim : pointer, compter, vérifier",
  description:
    "Intérimaire : comment compter vos heures de mission (pauses, heures supplémentaires, nuit, dimanche, jours fériés), les comparer à votre relevé d'heures et à votre paie.",
  alternates: { canonical: "/calcul-heures-interim" },
};

const QA = [
  {
    q: "Les pauses sont-elles comptées ?",
    a: "Cela dépend de votre mission : une pause pendant laquelle vous restez à disposition peut être du temps de travail. Notez vos pauses réelles ; le relevé d'heures de l'entreprise utilisatrice fait foi pour l'agence.",
  },
  {
    q: "À partir de quand une heure est-elle « supplémentaire » ?",
    a: "Au-delà de la durée de travail de référence applicable à la mission, généralement appréciée à la semaine. Le seuil et les taux de majoration figurent dans votre contrat de mission ou votre bulletin : c'est eux qu'il faut utiliser.",
  },
  {
    q: "J'ai plusieurs missions dans le même mois, comment faire ?",
    a: "Comptez les heures mission par mission : chaque contrat de mission a ses propres conditions, et une agence peut établir un bulletin par mission ou un bulletin regroupé.",
  },
];

export default function InterimHoursGuide() {
  return (
    <Article
      crumbs={[{ href: "/calcul-heures-interim", label: "Calcul des heures en intérim" }]}
      title="Calcul des heures en intérim"
      lead="En intérim, votre paie dépend directement du relevé d'heures transmis par l'entreprise utilisatrice à l'agence. Garder votre propre décompte est le meilleur moyen de repérer un oubli."
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: QA.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
          publisher: { "@type": "Organization", name: SITE.name, url: SITE.url },
        }}
      />
      <h2 id="pointer">1. Pointer chaque jour</h2>
      <p>
        Notez l&apos;heure d&apos;arrivée, l&apos;heure de départ et la durée des pauses, <strong>le jour même</strong>. Un décompte reconstitué en fin de
        semaine est rarement exact. Avec VérifMaPaie, deux boutons suffisent — « Je commence », « Je termine » — y compris sans réseau, dans un entrepôt ou
        sur un chantier.
      </p>

      <h2 id="compter">2. Compter les heures par catégorie</h2>
      <ul>
        <li>
          <strong>Heures normales</strong> : jusqu&apos;à la durée de référence de la mission.
        </li>
        <li>
          <strong>Heures supplémentaires</strong> : au-delà, souvent par tranches, chacune avec son taux de majoration.
        </li>
        <li>
          <strong>Heures de nuit, du dimanche, des jours fériés</strong> : elles peuvent donner lieu à une majoration prévue par la convention collective
          ou l&apos;entreprise utilisatrice.
        </li>
        <li>
          <strong>Astreintes, paniers, déplacements</strong> : à noter à part, ils apparaissent sur des lignes spécifiques.
        </li>
      </ul>
      <p>
        VérifMaPaie fait ce découpage automatiquement à partir de vos pointages (jours fériés compris) et applique les seuils et majorations que vous avez
        saisis pour chaque contrat.
      </p>

      <h2 id="fin-mission">3. Fin de mission : les indemnités</h2>
      <p>
        À la fin d&apos;une mission, la paie comporte en général une <strong>indemnité de fin de mission</strong> et une{" "}
        <strong>indemnité compensatrice de congés payés</strong>, calculées en pourcentage d&apos;une base de rémunération. Le pourcentage figure sur le
        bulletin : vérifiez surtout que la base inclut bien toutes les sommes de la mission, heures supplémentaires comprises.
      </p>

      <h2 id="comparer">4. Comparer avec le relevé et le bulletin</h2>
      <p>
        Comparez votre décompte avec le relevé d&apos;heures validé, puis avec les heures payées sur le bulletin. En cas d&apos;écart, signalez-le
        rapidement à l&apos;agence, avec votre relevé : un export PDF ou tableur de vos heures se fait en un clic depuis l&apos;application.
      </p>

      <h2 id="questions">Questions fréquentes</h2>
      {QA.map((x) => (
        <div key={x.q}>
          <h3>{x.q}</h3>
          <p>{x.a}</p>
        </div>
      ))}
      <p>
        Pour aller plus loin : <Link href="/verifier-fiche-de-paie">vérifier sa fiche de paie ligne par ligne</Link>.
      </p>
    </Article>
  );
}
