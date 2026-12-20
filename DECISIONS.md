# Décisions techniques — VérifMaPaie

Ce fichier consigne les choix faits en autonomie, phase par phase, avec leur justification.
Les limites connues sont regroupées à la fin.

## Phase 0 — Socle

### Versions (vérifiées le 2026-12-20 sur npm)

| Outil | Version | Remarque |
|---|---|---|
| Next.js | 16.5.3 | App Router, RSC, Server Actions, **Cache Components** + Partial Prefetching activés |
| React | 19.3.1 | `<ViewTransition>` utilisé pour les transitions de page |
| TypeScript | **6.0.3** | La 7.1 (portage natif) existe et Next la supporte via `tsc`, mais `typescript-eslint` (requis par `eslint-config-next`) exige `<6.1`. On garde donc la dernière version dotée de l'API JS. |
| Tailwind CSS | 4.3.5 | config CSS-first (`@theme`), pas de `tailwind.config` |
| shadcn/ui | CLI 4.24.1, style `radix-nova` | composants copiés dans `components/ui` puis restylés avec nos tokens ; `cn` vient du paquet officiel `cn` (shadcn) |
| Motion | 15.0.3 | micro-animations côté client uniquement |
| Prisma | **7.10.1** | le tag `latest` pointe sur une 8.0.0-rc : on prend la dernière stable. Driver adapter `@prisma/adapter-mariadb` (compatible MySQL 8) |
| Auth.js | `next-auth@5.0.0-beta.32` | la ligne v5 est « Auth.js » pour l'App Router ; elle reste publiée sous tag `beta` |
| Zod | 4.6.7 | |
| Vitest | 5.1.2 | ⚠️ l'option `test.env` fait planter Vitest 5 sur Windows : non utilisée |
| Playwright | 1.66.1 | |
| MySQL | 8.4 LTS | testé localement avec MySQL 8.4.10 |

### Architecture

- **Cache Components** : le shell de chaque page est prérendu statiquement ; tout ce qui lit la session
  (cookies) est rendu derrière un `<Suspense>` (souvent via `loading.tsx`, qui sert aussi de squelette).
  Le layout de `/app` ne lit jamais la session au premier niveau.
- **Sessions JWT** (Credentials). Pour pouvoir **suspendre** un compte ou **forcer la déconnexion**
  après un reset de mot de passe, le jeton porte une `sessionVersion` comparée en base à chaque lecture
  (`lib/server/dal.ts`). Pas d'adapter Prisma Auth.js : inutile sans fournisseur OAuth.
- **Data Access Layer** unique (`lib/server/dal.ts`) : toute lecture de données vérifie l'utilisateur
  au plus près des données. Le `proxy.ts` (ex-middleware) ne fait qu'une redirection rapide si aucun
  cookie n'est présent, plus le mode maintenance.
- **Paramètres de paie en JSON validé par Zod** (`PayProfile.params`) plutôt qu'en colonnes : les
  cotisations et primes sont des listes de longueur variable, propres à chaque bulletin. Le schéma
  (`lib/payroll/profile-schema.ts`) est la seule source de vérité ; toutes les valeurs sont nullables
  (`null` = non paramétré).
- **Journal d'audit inaltérable** : en plus de l'absence de tout chemin de code de modification, deux
  triggers MySQL refusent `UPDATE` et `DELETE` sur `AuditLog` (migration `init`).
- **Rate limiting en base** (`RateLimit`, une requête `INSERT … ON DUPLICATE KEY UPDATE`) pour rester
  correct avec plusieurs processus PM2.
- **Thème** : script inline anti-flash + attribut `data-theme` (pas de `next-themes`, pas de cookie
  qui casserait le rendu statique). Préférence stockée dans `localStorage`.
- **CSP sans nonce** : un nonce forcerait le rendu dynamique de toutes les pages. `'unsafe-inline'`
  est accepté pour les scripts d'amorçage ; aucune origine externe n'est autorisée.
- **Erreurs** : `instrumentation.ts` (`onRequestError`) et `/api/log` (client) écrivent dans `ErrorLog`,
  consultable depuis l'admin.

### Design

- Direction artistique « **le bulletin annoté** » : encre bleu-noir sur papier chaud, **surligneur
  fluo** pour ce qui compte (motif signature `.marker`), **tampons** pour les verdicts, bord perforé
  façon souche.
- Typographies variables via `next/font` (auto-hébergées) : **Fraunces** (titres, axes `opsz` et `SOFT`),
  **Schibsted Grotesk** (interface), **Geist Mono** (montants, chiffres tabulaires).
- Tokens en OKLCH dans `app/globals.css` ; les statuts de contrôle ont chacun une paire texte/fond
  (`ok`, `gap`, `missing`, `unset`) contrastée AA en clair comme en sombre.
- Mobile : barre de navigation basse, cibles de 48 px minimum, boutons `lg`/`xl` pour l'action principale.
- `prefers-reduced-motion` coupe animations et View Transitions.

## Phase 1 — Heures

- **Un seul chemin d'écriture pour les pointages** (`/api/sync` + `lib/server/entries.ts`) : chrono,
  saisie manuelle et file hors ligne envoient les mêmes opérations idempotentes (`clientId` UUID généré
  côté client). En ligne : envoi direct (délai max 8 s) ; sinon : file IndexedDB, rejouée au retour du
  réseau (événement `online`, Background Sync si le navigateur le supporte, ou ouverture de l'app).
  On n'utilise pas les Server Actions pour le pointage : avec `experimental.useOffline`, Next met en
  attente les actions hors ligne au lieu d'échouer, ce qui bloquerait l'interface.
- **Règle anti-course** : une opération « chrono en cours » (`end = null`) n'efface jamais une fin déjà
  enregistrée (cas d'un « début » rejoué après le « fin »).
- **Temps de calcul en heure de Paris** (Intl, sans dépendance) ; stockage en UTC. Les postes de nuit
  sont découpés à minuit ; la pause est répartie au prorata de chaque morceau.
- **Heures supplémentaires chronologiques** : les minutes au-delà du seuil hebdomadaire sont affectées
  au jour où elles sont effectuées. Une semaine à cheval sur deux mois répartit donc naturellement ses
  HS entre les deux bulletins. (Certaines entreprises rattachent toute la semaine au mois de fin :
  c'est une limite connue, signalée par l'explication du contrôle.)
- **Seuils HS, tranches d'heures complémentaires et plage de nuit viennent du profil de paie** (saisis
  par l'utilisateur). Sans seuil : aucune heure n'est classée en HS et le compteur l'indique.
- **Majorations cumulables** : nuit, dimanche et férié sont des compteurs « dont », indépendants du
  classement normal/HS. L'astreinte est comptée à part et n'entre pas dans le temps de travail effectif.
- **Dimanches et jours fériés détectés automatiquement** (calcul de Pâques, calendrier Alsace-Moselle
  en option par contrat), en plus du type choisi par l'utilisateur.
- **Seuils d'alerte** (10 h/jour, 48 h/semaine, 11 h de repos) : valeurs par défaut du cahier des
  charges, réglables par utilisateur ; appréciés tous contrats confondus. Le repos quotidien n'est
  évalué qu'entre deux journées différentes (une pause déjeuner ne déclenche rien).
- **Duplication de semaine** en heures locales (les changements d'heure sont respectés) ; refusée si
  la semaine cible contient déjà des pointages. **Modèles** : les jours déjà pointés sont ignorés.
- **Frais** : saisis en quantité (paniers, km) et valorisés avec les montants du profil de paie ;
  « autre frais » en montant libre. Les frais passent par des Server Actions (pas hors ligne).

## Phase 2 — Moteur de paie (`lib/payroll/`)

- **Pur et déterministe** : `computePayroll(input)` ne lit ni base ni horloge ; il reçoit les compteurs
  d'heures, le profil, les frais et l'indication « fin de contrat dans la période ». Couvert par
  `tests/unit/payroll-engine.test.ts` (HS, intérim, CDD, temps partiel, mois à cheval, multi-contrats,
  paramètres manquants, cotisations plafonnées, PAS, simulateur).
- **Arrondi au centime ligne par ligne** (demi vers le haut, corrigé des erreurs binaires), comme un
  bulletin ; les taux dérivés (taux horaire majoré) sont arrondis à 4 décimales.
- **Rien n'est deviné** : un taux absent donne une ligne `UNCONFIGURED` (montant `null`), le brut est
  alors marqué « incomplet » et le net payé n'est pas affiché si le taux de PAS manque.
- **Lignes attendues selon le contrat** : l'IFM est attendue pour l'intérim et la précarité pour le CDD
  (signalées « non paramétrées » si le taux manque). Pour les autres contrats, elles n'apparaissent que
  si l'utilisateur saisit un taux (ex. saisonnier ou CDD d'usage : à lui de juger).
- **Indemnités de fin de contrat** : versement « chaque mois » ou « à la fin » (réglage du profil,
  « à la fin » par défaut). Dans le second cas, l'assiette cumule les rémunérations des mois
  précédents, recalculées depuis les pointages (`lib/server/payroll.ts`). L'ICCP porte sur
  rémunération + IFM + précarité.
- **Majorations nuit/dimanche/férié** : seule la majoration est ajoutée (les heures elles-mêmes sont
  déjà dans les heures normales ou supplémentaires).
- **Cotisations** : 4 types d'assiette (brut, plafonné, au-delà du plafond, % du brut) ; le plafond
  et les pourcentages sont saisis. Une cotisation « non déductible » est réintégrée au net imposable.
  Seule la part salariale entre dans le net ; la part patronale est affichée à titre indicatif.
- **Mensualisés** : si un salaire mensuel est saisi, il remplace les heures normales ; le taux des HS
  est alors déduit de salaire ÷ heures mensuelles (sauf taux horaire saisi explicitement).
- **Multi-contrats** : un calcul par contrat (chaque employeur émet son bulletin) ; `combine()` donne
  les totaux. Le plafond n'est pas proratisé entre employeurs (limite connue).
- **Versions de profil** : une version par date d'effet (`@@unique(contractId, effectiveFrom)`) ; le mois
  utilise la version en vigueur au dernier jour du mois. `diffParams` liste les taux modifiés entre
  deux versions (alerte affichée dans l'éditeur).
- **Simulateur net → brut** : inversion par dichotomie du moteur lui-même (aucune formule parallèle).
