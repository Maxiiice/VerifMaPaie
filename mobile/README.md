# VérifMaPaie — application mobile (iOS et Android)

Application native écrite avec **Expo SDK 58 / React Native** : vrais écrans natifs (barre d'onglets du
système, en-têtes à grand titre sur iPhone, sélecteurs d'heure natifs, Face ID / empreinte, notifications,
appareil photo). Ce n'est pas le site affiché dans une vue web : l'application parle au serveur par l'API
JSON `/api/v1` (voir `app/api/v1/` à la racine du dépôt), avec un jeton gardé dans le trousseau du téléphone.

| Onglet | Contenu |
| --- | --- |
| Aujourd'hui | Chrono (je commence, pause non payée, je reprends, je termine), postes du jour, premier contrat |
| Heures | Mois par mois : heures, nuit, dimanche, heures sup., paie attendue, alertes ; ajout et correction des postes avec pauses horodatées (postes de nuit compris) |
| Bulletins | Dépôt par photo, photothèque ou PDF ; score, écarts expliqués, lignes lues, rapport PDF à partager |
| Compte | Prénom, contrats, verrouillage Face ID / empreinte, rappels de pointage, déconnexion, suppression du compte |

Tous les téléphones : iPhone (y compris iPhone Duo, plié comme déplié : la barre d'onglets du système se place
d'elle-même), iPad, Android (téléphones et pliables). Toutes orientations, thème clair et sombre, grandes tailles
de texte.

## Voir l'application depuis VS Code

1. Installer l'extension **Expo Tools** (VS Code la propose à l'ouverture du dossier `mobile`).
2. Démarrer le serveur VérifMaPaie à la racine du dépôt (terminal 1) :
   ```bash
   npm run dev          # http://localhost:3000, base MySQL locale démarrée
   ```
3. Démarrer l'application (terminal 2) :
   ```bash
   cd mobile
   npm install          # la première fois
   npm run apercu
   ```
4. **Aperçu dans un téléphone, dans VS Code** : `Ctrl+Maj+P` → « Simple Browser: Show » → `http://localhost:8090`.
   L'application s'affiche dans un cadre d'iPhone ; boutons pour passer en iPhone grand, Android, pliable ouvert ou iPad,
   tourner l'écran et recharger. C'est la version web de l'application : sélecteurs d'heure en champs texte,
   pas de Face ID ni de notifications.
5. **Sur votre téléphone** : installez **Expo Go** (App Store / Play Store, version compatible SDK 58), même Wi-Fi que
   l'ordinateur, puis scannez le QR code affiché dans le terminal (appareil photo sur iPhone, Expo Go sur Android).
   L'application appelle automatiquement le serveur de l'ordinateur (`http://<IP de l'ordinateur>:3000`).
   Si le Wi-Fi bloque : `npx expo start --tunnel`.

Sous PowerShell, si « l'exécution de scripts est désactivée » : `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`
une fois, ou tapez `npm.cmd` / `npx.cmd`.

Le pare-feu Windows doit laisser passer les ports 3000 et 8081 sur le réseau privé.

Pour viser un autre serveur : `mobile/.env.local` avec `EXPO_PUBLIC_API_URL=https://verifmapaie.fr`.

### Ce qu'Expo Go ne fait pas

Face ID et les notifications à distance demandent la **version de développement** de l'application
(une vraie application installée, qui se recharge comme Expo Go) :

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform ios      # ou android
npx expo start --dev-client
```

## Connexion avec Google et Apple

L'écran d'accueil propose « Continuer avec Apple » (iPhone), « Continuer avec Google », puis l'e-mail.
Tant que rien n'est configuré, les boutons affichent un message et renvoient vers l'e-mail.

**Apple** (compte Apple Developer) :

1. Dans Certificates, Identifiers & Profiles, cochez *Sign in with Apple* sur l'identifiant `fr.verifmapaie.app`
   (EAS le fait aussi au premier build).
2. Côté serveur, dans le `.env` : `APPLE_AUDIENCES="fr.verifmapaie.app"`. Pour essayer dans Expo Go sur iPhone,
   ajoutez `,host.exp.Exponent`.

**Google** (Google Cloud Console, *API et services › Identifiants*, écran de consentement en « Externe ») :

1. Créez trois ID client OAuth :
   - **iOS** : identifiant du bundle `fr.verifmapaie.app` ;
   - **Android** : package `fr.verifmapaie.app` et l'empreinte SHA-1 du certificat de signature
     (`npx eas-cli@latest credentials`, une par certificat : développement, Play Store) ;
   - **Web** : il sert à émettre le jeton envoyé au serveur.
2. Dans `mobile/.env.local` (et les variables EAS pour les builds) :
   ```
   EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=xxxx.apps.googleusercontent.com
   EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=yyyy.apps.googleusercontent.com
   ```
3. Côté serveur : `GOOGLE_CLIENT_IDS="<id web>,<id ios>"`.
4. Refaites un build : Google ne fonctionne pas dans Expo Go ni dans l'aperçu (module natif).

Ces identifiants ne sont pas secrets, mais `.env.local` n'est pas versionné.

## Publier sur l'App Store et le Play Store

```bash
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform ios       # App Store Connect
npx eas-cli@latest submit --platform android   # Google Play Console
```

- Identifiant : `fr.verifmapaie.app` (iOS et Android), version dans `app.json`.
- Notifications : clé APNs (`.p8`) et compte de service Firebase côté **serveur** (`APNS_*`, `FCM_SERVICE_ACCOUNT`
  dans le `.env` du serveur) ; `google-services.json` côté application Android, à ne jamais committer.
- Le serveur doit avoir appliqué les migrations `native_push`, `api_tokens` et `oauth_identities` (`npx prisma migrate deploy`).
- Les dossiers `ios/` et `android/` sont générés par Expo (Continuous Native Generation) : on ne les modifie
  pas à la main, tout se règle dans `app.json`.

## Vérifications

```bash
npm run typecheck
npm run lint
npx expo-doctor
```

## Organisation

```
src/app/            écrans (Expo Router) : (auth) connexion/inscription, (tabs) les 4 onglets, modales
src/components/     boutons, champs, listes, sélecteur d'heure, écran de verrouillage
src/lib/            API (jeton Bearer), session, chrono, calcul des postes et pauses, notifications, fichiers
src/constants/      couleurs (reprises du site, clair et sombre)
```
