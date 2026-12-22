# Application iOS et Android

L'application est une coquille native (Capacitor 9) qui affiche le site VérifMaPaie et lui ajoute ce qu'un navigateur ne sait pas faire :

| Fonction | Détail |
| --- | --- |
| Notifications | Rappels de pointage par APNs (iOS) et FCM (Android), activés dans « Rappels » |
| Verrouillage | Face ID, Touch ID, empreinte ou code de l'appareil, réglé dans « Mon compte » |
| Fichiers | Rapports, exports et bulletins ouverts dans la feuille de partage (Fichiers, Drive, e-mail…) |
| Navigation | Bouton retour Android, balayage depuis le bord gauche sur iOS, liens externes dans le navigateur intégré |
| Retour haptique | Au début, à la pause et à la fin du pointage |
| Mises à jour | Version minimale et dernière version réglées dans Admin › Application mobile |
| Hors ligne | Page embarquée qui se recharge quand le réseau revient ; le pointage hors ligne du site continue de marcher |

Toutes les tailles d'écran sont gérées par la mise en page du site :
- **Portrait** : barre d'onglets en bas.
- **Téléphone en paysage et écran extérieur de l'iPhone Duo** (écran large et bas) : onglets sur le côté.
- **Écran intérieur de l'iPhone Duo, pliables ouverts et tablettes** : mise en page large.
- **Écran plié en deux segments** : navigation d'un côté, contenu de l'autre, rien sous la charnière.

Le site détecte l'application grâce à son agent utilisateur (`VerifMaPaieApp/ios/1.0.0`). Le code côté site est dans `lib/native/` et `components/native/`.

## Ce qu'il faut avant de publier

- **Android** : un compte Google Play Console (25 $ une fois). Pour les notifications, un projet Firebase (gratuit).
- **iOS** : un compte Apple Developer Program (99 $ par an). La compilation se fait sur un Mac, ou sur le Mac de GitHub Actions (voir plus bas) : pas besoin d'en posséder un.

## Construire

Le dossier `mobile/` a ses propres dépendances.

```bash
cd mobile
npm ci
VMP_APP_URL=https://votre-domaine.fr npm run sync   # prépare www/ puis synchronise android/ et ios/
npm run android                                      # ouvre Android Studio
npm run ios                                          # ouvre Xcode (Mac)
```

- **Icônes et écrans de lancement** : `npm run assets` les régénère à partir du logo.
- **Version** : elle se lit dans `package.json` (`version`). Le numéro de build croissant est fourni par la CI.
- **Windows** : `cap sync ios` échoue sur la création d'un lien symbolique, sauf en mode développeur. Synchronisez iOS sur le Mac ou laissez la CI le faire.

### Avec GitHub Actions (sans Mac)

Le workflow `.github/workflows/mobile.yml` se lance depuis l'onglet Actions (« Applications mobiles ») ou avec un tag `mobile-v1.0.0`.

Sans aucun secret, il produit :
- un **APK de test**, installable directement sur un téléphone Android (artefact `verifmapaie-android-test-apk`) ;
- une **compilation iOS** pour simulateur, qui vérifie que tout compile.

Avec les secrets listés en tête du fichier, il produit en plus :
- le **bundle Google Play signé** (`.aab`) ;
- une **build iOS envoyée sur TestFlight**.

Une seule variable est obligatoire : `VMP_APP_URL`.

## Notifications

**Android (FCM)**
1. Créez un projet Firebase et ajoutez une application Android `fr.verifmapaie.app`.
2. Téléchargez `google-services.json` dans `mobile/android/app/` (ou le secret `GOOGLE_SERVICES_JSON_BASE64` pour la CI).
3. Côté serveur : Paramètres du projet › Comptes de service › Générer une clé privée. Collez le JSON dans `FCM_SERVICE_ACCOUNT` (dans `.env`, tel quel ou encodé en base64).

**iOS (APNs)**
1. Dans Apple Developer › Keys, créez une clé avec « Apple Push Notifications service ».
2. Côté serveur, renseignez :
   - `APNS_KEY_ID`, `APNS_TEAM_ID` ;
   - `APNS_PRIVATE_KEY` : le contenu du `.p8`, les retours à la ligne remplacés par `\n`.
3. Mettez `APNS_ENV=sandbox` seulement pour une app lancée depuis Xcode.

Les rappels partent avec le script planifié habituel (`npm run reminders`). Aucune donnée personnelle n'est envoyée à Apple ou Google : un titre, un texte générique et le lien `/app`.

## Publication

- **Google Play** :
  1. Créez l'application.
  2. Envoyez le `.aab` en test interne, remplissez la fiche (captures, politique de confidentialité : `/confidentialite`) et la section « Sécurité des données ».
  3. Passez en production.
- **App Store** :
  1. Créez l'app `fr.verifmapaie.app` dans App Store Connect.
  2. La CI envoie la build sur TestFlight. Testez-la, puis soumettez-la avec la fiche, les captures et les détails de confidentialité.
  3. Indiquez un compte de démonstration à l'équipe de revue (bouton « Essayer la démo » du site).
- **Après la mise en ligne** : collez les liens des stores dans Admin › Application mobile. C'est là aussi qu'on fixe la version minimale qui force la mise à jour.
