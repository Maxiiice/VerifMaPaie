import Link from "next/link";
import { Article } from "@/components/marketing/article";
import { legalInfo } from "@/lib/legal";
import { SITE } from "@/lib/site";

export const metadata = {
  title: "Politique de confidentialité",
  description: "Quelles données VérifMaPaie conserve, pourquoi, combien de temps, qui peut y accéder (y compris les administrateurs, avec motif et journal) et comment exercer vos droits.",
  alternates: { canonical: "/confidentialite" },
};

export default function PrivacyPage() {
  const legal = legalInfo();
  return (
    <Article crumbs={[{ href: "/confidentialite", label: "Confidentialité" }]} title="Politique de confidentialité" lead="Vos heures et vos bulletins sont des données sensibles. Voici exactement ce que nous en faisons." cta={false}>
      <h2 id="responsable">Responsable du traitement</h2>
      <p>
        {legal.publisher}, {legal.address}. Contact pour toute question sur vos données : <a href={`mailto:${legal.contact}`}>{legal.contact}</a>.
      </p>

      <h2 id="donnees">Données traitées et finalités</h2>
      <ul>
        <li>
          <strong>Compte</strong> : adresse e-mail, prénom facultatif, mot de passe (stocké sous forme d&apos;empreinte bcrypt, jamais en clair). Finalité :
          vous identifier.
        </li>
        <li>
          <strong>Contrats, profils de paie, missions, pointages, frais, congés</strong> : ce que vous saisissez. Finalité : calculer vos heures et la paie
          attendue.
        </li>
        <li>
          <strong>Bulletins de paie</strong> : le fichier déposé, chiffré (AES-256-GCM) sur notre serveur, le texte extrait (chiffré lui aussi), les lignes
          lues et les rapports de contrôle. Finalité : vérifier votre paie. La lecture (y compris l&apos;OCR) se fait sur notre serveur : le document
          n&apos;est transmis à aucun service tiers.
        </li>
        <li>
          <strong>Données techniques</strong> : jours d&apos;activité (une date, sans heure), abonnement aux notifications si vous l&apos;activez, journaux
          d&apos;erreurs. Finalité : sécurité, statistiques agrégées et bon fonctionnement.
        </li>
      </ul>
      <p>
        Base légale : l&apos;exécution du service que vous demandez en créant un compte. Aucune donnée n&apos;est vendue, louée ni utilisée à des fins
        publicitaires. Aucun traceur publicitaire ni outil de mesure d&apos;audience tiers n&apos;est utilisé ; seuls des cookies strictement nécessaires
        (session, préférence de thème) sont déposés.
      </p>

      <h2 id="acces-admin">Accès par un administrateur</h2>
      <p>
        Les administrateurs de {SITE.name} disposent d&apos;un espace protégé par une double authentification. Par défaut, ils ne voient de votre compte que
        des informations générales (adresse e-mail, date d&apos;inscription, nombre de contrats et de bulletins). <strong>Pour consulter vos contrats, vos
        pointages, vos bulletins ou vos rapports, un administrateur doit saisir un motif</strong> (par exemple : votre demande d&apos;assistance). Cet accès
        dure 30 minutes au plus.
      </p>
      <p>
        Chaque accès est inscrit dans un <strong>journal d&apos;audit horodaté</strong> : qui, quoi, quand, pourquoi. Ce journal ne peut être ni modifié ni
        effacé, y compris par les administrateurs. Les accès à vos données figurent dans l&apos;export de vos données, et leur nombre est affiché dans
        « Mon compte ».
      </p>

      <h2 id="duree">Durées de conservation</h2>
      <ul>
        <li>Vos données sont conservées tant que votre compte existe, et supprimées immédiatement quand vous le supprimez.</li>
        <li>Les comptes de démonstration et leurs données fictives sont supprimés au bout de 24 heures.</li>
        <li>Les liens de réinitialisation de mot de passe expirent au bout d&apos;une heure (24 heures s&apos;ils sont envoyés par un administrateur).</li>
        <li>
          Le journal d&apos;audit est conservé pour la traçabilité des accès ; il ne contient pas le contenu de vos documents, seulement l&apos;identifiant
          de votre compte, l&apos;action et le motif.
        </li>
      </ul>

      <h2 id="droits">Vos droits</h2>
      <p>
        Vous pouvez à tout moment <strong>exporter</strong> toutes vos données (format JSON) et <strong>supprimer</strong> votre compte depuis{" "}
        <Link href="/app/compte">Mon compte</Link>. Vous disposez aussi des droits d&apos;accès, de rectification, d&apos;opposition et de limitation : écrivez
        à <a href={`mailto:${legal.contact}`}>{legal.contact}</a>. Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir la CNIL.
      </p>

      <h2 id="securite">Sécurité</h2>
      <p>
        Connexions chiffrées (HTTPS), fichiers et textes de bulletins chiffrés au repos, mots de passe hachés, limitation du nombre de tentatives,
        protections contre les requêtes intersites, en-têtes de sécurité stricts. Aucun système n&apos;étant infaillible, nous vous informerons en cas de
        violation de données vous concernant, comme la loi l&apos;exige.
      </p>

      <h2 id="avertissement">Avertissement</h2>
      <p>{SITE.disclaimer}</p>
    </Article>
  );
}
