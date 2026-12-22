# VérifMaPaie

Webapp française, pensée d'abord pour le mobile, qui aide les salariés à **pointer leurs heures** (même hors ligne) et à **vérifier leur bulletin de
paie ligne par ligne**. Elle couvre l'intérim, le CDI, le CDD, le temps partiel, le travail saisonnier et l'apprentissage, y compris plusieurs
contrats en parallèle.

> Outil d'aide : il ne remplace pas un expert paie. **Aucun taux légal n'est codé en dur** : l'application utilise les taux que l'utilisateur lit
> sur son bulletin (profil de paie versionné par date d'effet). Une valeur vide signifie « non paramétré » et la ligne n'est pas contrôlée.

## Fonctionnalités

- **Heures** :
  - chrono « Je commence / Je termine » hors ligne, synchronisé au retour du réseau, avec coupure (« je dépointe », « je reprends ») ;
  - saisie manuelle en une ou plusieurs plages (journée coupée), et modèles d'horaires ;
  - calendrier et compteurs : heures normales, HS par tranche, complémentaires, nuit, dimanche, jours fériés, astreintes ;
  - alertes de durée du travail ;
  - frais (paniers, kilomètres).
- **Moteur de paie pur et testé** : paie attendue recalculée à partir des heures et des taux du profil.
- **Analyse de bulletin** :
  - dépôt chiffré (AES-256-GCM) ;
  - lecture du PDF, ou OCR local pour les scans et les photos ;
  - correction manuelle des lignes ;
  - contrôles ligne à ligne, verdict OK / écart / manquant / non paramétré, rapport PDF ;
  - profil de paie prérempli depuis le bulletin ;
  - import initial : bulletins et contrats des mois passés déposés d'un coup (un PDF peut en regrouper plusieurs), contrats, missions d'intérim et profils datés proposés dans un récapitulatif à valider ;
  - alerte quand un taux change.
- **Bonus** :
  - simulateur brut ↔ net ;
  - courrier de réclamation en PDF ;
  - compteurs de congés payés et de RTT ;
  - historique et graphiques ;
  - export des heures en PDF et CSV ;
  - rappels Web Push ;
  - mode démo.
- **Administration `/admin`** :
  - accès SUPER_ADMIN avec 2FA TOTP obligatoire, lien « Administration » depuis son propre compte ;
  - tableau de bord et statistiques détaillées (rétention, plateformes, pointages, lecture des bulletins…) ;
  - listes transversales de tous les comptes : bulletins, contrats, imports en attente ;
  - préparation de l'application mobile : versions minimales, liens des stores, `GET /api/app/config` ;
  - gestion des utilisateurs : recherche, filtres, suspension, réinitialisation, suppression, export CSV ;
  - accès direct à toutes les données des comptes, chaque consultation inscrite automatiquement au journal d'audit inaltérable ;
  - « se connecter en tant que » un utilisateur pour modifier ses données (1 h, début et fin journalisés) ;
  - contenu (pages SEO et blog, FAQ, annonces, e-mails), dictionnaire du parser, feature flags, maintenance, journal des erreurs.
- **RGPD** :
  - export JSON de toutes les données et suppression du compte ;
  - politique de confidentialité qui détaille l'accès administrateur.
- **Application native iOS et Android** (`mobile/`, Expo / React Native) :
  - chrono, heures du mois, saisie des postes et pauses, dépôt et résultat des bulletins, compte ;
  - barre d'onglets du système (iPhone, iPhone Duo, iPad, Android), thème sombre, toutes orientations ;
  - Face ID ou empreinte, rappels en notification, appareil photo, partage du rapport PDF ;
  - connexion « Continuer avec Apple / Google » d'abord, e-mail en option (`GOOGLE_CLIENT_IDS`, `APPLE_AUDIENCES`) ;
  - API JSON `/api/v1` avec jetons Bearer ; aperçu depuis VS Code avec Expo Go.
- **Public** :
  - landing page, guides SEO (`/verifier-fiche-de-paie`, `/calcul-heures-interim`), FAQ, blog ;
  - sitemap, robots, données structurées ;
  - onboarding en 3 étapes.

## Stack

- **Framework** : Next.js 16 (App Router, React Server Components, Server Actions, Cache Components), React 19, TypeScript strict.
- **Interface** : Tailwind CSS v4 et shadcn/ui, avec un design system dans `components/ui` (tokens CSS dans `app/globals.css`) ; Motion pour les
  animations.
- **Données et authentification** : Prisma 7 et MySQL 8, Auth.js v5 (JWT, identifiants), Zod pour la validation.
- **Bulletins** : pdf-parse, tesseract.js et pdf-lib.
- **Tests** : Vitest et Playwright.
- **Déploiement** : VPS avec Apache2, PM2 et MySQL (voir [DEPLOY.md](DEPLOY.md)).

## Démarrer en local

Prérequis : Node.js 24 et MySQL 8.

```bash
npm install
cp .env.example .env          # renseigner DATABASE_URL, AUTH_SECRET, ENCRYPTION_KEY (openssl rand -base64 32)
npm run db:migrate            # applique les migrations
npm run db:seed               # données fictives : 1 admin, intérimaire, CDI, CDD (+ bulletin avec erreur volontaire)
npm run dev                   # http://localhost:3000
```

Comptes créés par le seed. Le mot de passe de tous ces comptes est `SEED_PASSWORD`, par défaut `Demo-verifmapaie-2026`.

| Compte | Profil |
|---|---|
| `interim@verifmapaie.test` | intérimaire : 2 mois de pointages, bulletin dont les heures supplémentaires sont sous-majorées |
| `cdi@verifmapaie.test` | salarié en CDI : 2 mois de pointages |
| `cdd@verifmapaie.test` | salarié en CDD : 2 mois de pointages |
| `admin@verifmapaie.test` | administrateur : la clé TOTP est affichée par le seed, à ajouter dans une application d'authentification |

Pour créer un vrai administrateur : `npm run admin:create -- --email vous@exemple.fr`. Pour donner les droits d'administration à
votre propre compte en gardant son mot de passe : ajoutez `--garder-mot-de-passe`, puis connectez-vous sur `/connexion` avec le code.

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` / `build` / `start` | développement, build de production, serveur |
| `npm run lint` / `typecheck` | ESLint, TypeScript |
| `npm test` | tests unitaires (Vitest) |
| `npm run test:e2e` | tests de bout en bout (Playwright, sur le build de production, port 3100) |
| `npm run db:migrate` / `db:seed` / `db:check` | migrations, données fictives, vérification de la base |
| `npm run admin:create` | création ou réinitialisation d'un SUPER_ADMIN (2FA) |
| `npm run reminders` | envoi des rappels de pointage (cron toutes les 15 min) |
| `npm run maintenance` | purge des démos, jetons et compteurs expirés (cron horaire) |

## Organisation

```
app/(public)     pages publiques (landing, guides, simulateur, FAQ, blog, légal, auth, démo)
app/(app)/app    application connectée (heures, bulletins, contrats, paie, compte, onboarding…)
app/admin        back-office (layout séparé, 2FA)
components/ui    design system
lib/payroll      moteur de paie pur (sans E/S)
lib/payslip      lecture, parsing et contrôles des bulletins
lib/time         calcul des heures, jours fériés, congés, fuseau Europe/Paris
lib/server       accès aux données (DAL), audit, stockage chiffré, contenu, paramètres
prisma           schéma et migrations (triggers d'inaltérabilité du journal d'audit)
tests            unitaires (Vitest) et bout en bout (Playwright)
mobile           application native iOS et Android (Expo, voir mobile/README.md)
```

## Documentation

- [DECISIONS.md](DECISIONS.md) : choix techniques et fonctionnels phase par phase, et limites connues.
- [DEPLOY.md](DEPLOY.md) : installation sur un VPS (Apache2, PM2, MySQL, cron, sauvegardes).
- [mobile/README.md](mobile/README.md) : application iOS et Android (aperçu dans VS Code, builds, publication).
- [docs/lighthouse/](docs/lighthouse/README.md) : rapport Lighthouse.
