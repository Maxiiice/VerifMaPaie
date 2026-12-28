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

## Phase 3 — Analyse de bulletin (`lib/payslip/`)

- **Stockage** : le fichier est chiffré AES-256-GCM (`ENCRYPTION_KEY`) dès réception et écrit sous
  `STORAGE_DIR/files/xx/<aléa>.bin` (nom aléatoire, hors du dossier public, mode 600). Le texte extrait
  est lui aussi chiffré en base (`Payslip.textEnc`). L'original n'est servi qu'à son propriétaire, en
  `no-store`, avec une CSP « sandbox ».
- **Type de fichier** : vérifié par les octets magiques (PDF, PNG, JPEG, WebP), pas par l'extension ;
  10 Mo maximum ; 30 envois par heure et par utilisateur.
- **Extraction** : pdf-parse v2 (colonnes séparées par des tabulations) ; si le PDF contient moins de
  60 caractères utiles (scan), les 4 premières pages sont rendues en PNG puis passées à l'OCR
  tesseract.js (`fra`). Les photos passent directement par l'OCR. Tout reste sur le serveur ; seul le
  modèle de langue est téléchargé une fois (aucune donnée utilisateur), ou lu depuis `TESSDATA_PATH`
  pour un serveur sans accès sortant. L'analyse est synchrone dans la Server Action (quelques
  secondes ; jusqu'à ~30 s en OCR) : pas de file de tâches à exploiter sur un VPS simple.
- **Parser pur** : lecture des nombres français (espaces fines, milliers, signe en fin), séparation
  libellé/colonnes, puis affectation base / taux / montant / taux et montant patronaux **en vérifiant
  base × taux ≈ montant** (taux en € ou en %). Les entiers qui précèdent un triplet cohérent sont
  rendus au libellé (« Tranche 1 »). Une ligne n'est retenue que si elle contient un montant décimal
  (les adresses et numéros de l'en-tête sont ainsi écartés). La période vient de « Période du … »,
  d'un nom de mois ou de « MM/AAAA ».
- **Dictionnaire de synonymes en base** (`SynonymEntry`) : motif simple (« le libellé normalisé
  contient ce texte, en début de mot ») ou regex ; le motif le plus long l'emporte. Les synonymes par
  défaut (`DEFAULT_SYNONYMS`) sont copiés en base au premier usage, puis éditables depuis l'admin.
  Les libellés non reconnus vont dans `UnrecognizedLabel`, normalisés et **sans chiffres**.
- **Codes canoniques** volontairement peu nombreux (salaire, heures, HS, complémentaires, majorations,
  astreinte, prime, IFM, précarité, ICCP, cotisation, PAS, frais, totaux, ignoré). Les cotisations et
  primes sont rapprochées du profil par ressemblance de libellé (mots communs ≥ 50 %) ; les tranches
  d'HS par le pourcentage du libellé, sinon par ordre de taux.
- **Contrôles** (`checkPayslip`, pur) : base × taux = montant ; somme des rémunérations = brut ;
  brut − cotisations = net avant impôt ; net − PAS + frais = net payé ; heures payées = heures
  pointées (tolérance fixe de 0,05 h) ; chaque ligne attendue par le moteur de paie (présente,
  montant, taux appliqué, base) ; taux modifiés depuis le bulletin précédent du même contrat.
  Les retenues imprimées en négatif sont acceptées.
- **Statuts** : OK, écart, manquant, non paramétré. Un taux non paramétré n'est **pas** contrôlé et ne
  pèse pas dans le score. Score = OK ÷ (OK + écarts + manquants), sur 100 ; un changement de taux
  compte comme un écart à vérifier (il peut être légitime, l'explication le dit). Tolérance réglable
  par l'utilisateur (5 centimes par défaut), mémorisée sur son compte.
- **Mois sans pointage** : la comparaison avec la paie attendue est remplacée par un constat « non
  paramétré » (comparer à 0 h n'aurait pas de sens) ; les contrôles internes au bulletin restent.
- **Correction manuelle** : l'utilisateur peut tout corriger (libellé, nature, colonnes, totaux,
  contrat, mois) ; l'enregistrement remplace les lignes et relance le contrôle. On garde les 5 derniers
  contrôles par bulletin.
- **« Utiliser ces taux pour mon profil »** : `linesToProfile` (pur) recopie uniquement ce qui est lu
  (taux horaire ou salaire mensuel, majorations, IFM/ICCP/précarité, PAS, panier, km, primes,
  cotisations avec nature d'assiette déduite de la base lue et du libellé). Les seuils d'HS ne figurent
  pas sur un bulletin : seules les majorations des tranches existantes sont complétées. Le formulaire
  prérempli, daté du 1er du mois du bulletin, doit être validé par l'utilisateur.
- **Rapport PDF** : pdf-lib avec les polices standard (WinAnsi), donc sans police à embarquer ; les
  caractères hors WinAnsi sont remplacés.
- **Tests** : `tests/unit/payslip-parse.test.ts` (nombres, dictionnaire, colonnes, période, aller-retour
  PDF → pdf-parse → lignes) et `tests/unit/payslip-check.test.ts` (bulletin conforme, HS mal majorées,
  IFM absente, erreur de calcul et tolérance, sommes, heures, changement de taux, paramètres
  manquants, préremplissage) ; e2e `tests/e2e/payslips.spec.ts` (dépôt d'un PDF avec une erreur
  volontaire → écarts → rapport PDF → profil prérempli). La chaîne OCR a été vérifiée à la main sur
  une page rendue (lecture correcte) mais n'est pas dans la CI (téléchargement du modèle).

## Phase 4 — Bonus

- **Simulateur brut ↔ net** : aucune formule parallèle, c'est le moteur de paie (`payFromGross`,
  `grossFromNet` par dichotomie). Version publique (`/simulateur-brut-net`) : l'utilisateur saisit son
  taux global de cotisations et son taux de PAS lus sur son bulletin, sans valeur proposée. Dans
  l'application : les cotisations détaillées du profil du contrat choisi. Calcul côté client (module pur).
- **Courrier de réclamation** : ne retient que les écarts **défavorables** au salarié (lignes attendues
  manquantes ou sous-payées, cotisations ou PAS surfacturés, heures payées inférieures aux heures
  pointées) et chiffre le manque à gagner brut (`claimItems`, testé). Les coordonnées saisies servent
  uniquement à produire le PDF (POST, contrôle d'origine) et ne sont **jamais enregistrées**.
- **Congés et RTT** : acquisition = jours par mois saisis dans le profil, pour chaque mois civil terminé
  du contrat (aucune règle légale codée : ni 2,5 j, ni prorata) ; l'utilisateur note les jours pris et les
  reports. Sans taux saisi, le compteur l'indique (« acquisition non paramétrée »).
- **Historique** : heures travaillées sur 12 mois en histogramme SVG maison (une série, une teinte,
  infobulle au survol et au clavier, vue tableau, largeur suivant le conteneur) ; bulletins en tableau
  (brut payé, brut attendu recalculé, écart, score) plutôt qu'un graphique à deux échelles.
- **Export du relevé d'heures** : CSV « à la française » (séparateur `;`, virgule décimale, BOM pour
  Excel, cellules commençant par `= + - @` neutralisées) et PDF paysage (pdf-lib, polices standard),
  détail des pointages et totaux par contrat.
- **Rappels PWA** : Web Push (VAPID, `web-push`), abonnement par appareil (`/api/push`, contrôle
  d'origine), heure de rappel par quart d'heure. `npm run reminders` est lancé toutes les 15 minutes
  (cron PM2) et ne notifie que si rien n'a été pointé dans la journée (heure de Paris). Notification sans
  donnée personnelle. Sans clés VAPID, la fonction s'affiche comme non configurée.
- **Mode démo** (`/demo`) : un compte jetable `isDemo` est créé et connecté (5 par heure et par IP),
  rempli de données **fictives** (`lib/server/sample-data.ts`, aussi utilisé par le seed) : contrat
  d'intérim, profil d'exemple, deux mois de pointages à 40 h/semaine avec heures de nuit et paniers, et
  un bulletin PDF généré dont les HS « 25 % » sont payées avec 10 % de majoration. Les taux d'exemple ne
  vivent que dans ces données fictives, jamais dans la logique. Les démos sont supprimées après 24 h
  (`npm run maintenance`, horaire, qui purge aussi les jetons et compteurs expirés).

## Phase 5 — Administration

- **Création des administrateurs uniquement en CLI** (`npm run admin:create -- --email …`) : rôle
  `SUPER_ADMIN`, mot de passe de 14 caractères minimum (saisi, ou lu dans `ADMIN_PASSWORD` pour
  l'automatisation), secret TOTP chiffré, QR code affiché **une seule fois** dans le terminal. La 2FA est
  obligatoire : un compte admin sans TOTP activé ne peut pas se connecter. Aucun écran web ne permet de
  promouvoir un compte, ni d'agir sur un autre administrateur ou sur soi-même.
- **Double barrière d'accès** : le proxy lit le JWT et renvoie un vrai 403 avant tout rendu, ce qui évite
  un 200 en streaming suivi de `forbidden()` ; `requireAdmin()` revérifie ensuite dans chaque page,
  action et route (la session est en plus invalidée par `sessionVersion`). Layout séparé
  (`app/admin/(panel)`), pages non indexées.
- **Accès aux données personnelles « à motif »** (remplacé par l'accès direct, voir « Évolutions ») : la fiche d'un utilisateur ne montre par défaut que des
  métadonnées de compte (dates, compteurs). Pour voir contrats, pointages, bulletins et rapports, il faut
  saisir un motif de 10 caractères minimum. Cela ouvre un accès de **30 minutes**, propre à cet admin et à
  cet utilisateur, inscrit au journal (`ACCESS_USER_DATA`). Chaque ouverture du fichier original d'un
  bulletin est journalisée à part (`VIEW_PAYSLIP_FILE`), avec le motif en cours. L'export CSV des
  comptes exige aussi un motif (`USERS_EXPORT_CSV`).
- **Journal d'audit inaltérable** : qui (id et e-mail de l'admin, IP), quoi (action, cible), quand,
  pourquoi (motif). Des triggers MySQL refusent tout `UPDATE` et tout `DELETE` sur `AuditLog`, même
  depuis la base. En contrepartie, un compte administrateur ayant des entrées au journal ne peut pas être
  supprimé (la clé étrangère `SET NULL` déclencherait un UPDATE) ; on le suspend ou on le réinitialise
  en CLI. La cible est stockée en texte libre, donc le journal survit à la suppression d'un utilisateur.
- **Actions sur les comptes** (toutes avec motif) : suspendre ou réactiver (sessions fermées), envoyer
  un lien de réinitialisation valable 24 h, supprimer (saisie de « SUPPRIMER », fichiers chiffrés
  effacés).
- **Tableau de bord** : chiffres agrégés uniquement, comptes démo et administrateurs exclus. Actifs J/S/M
  calculés sur `ActivityDay`, une ligne par utilisateur et par jour, sans heure de connexion. Erreurs
  regroupées par famille de contrôle.
- **Tables** : pagination, tri et recherche côté serveur par des liens et formulaires GET, qui
  fonctionnent sans JavaScript. Les paramètres d'URL sont validés : tri sur liste blanche, page bornée,
  recherche tronquée.
- **Contenu** : pages SEO, blog et pages légales en **Markdown restreint** maison (`lib/markdown.ts`).
  Le HTML n'est jamais interprété ; les liens se limitent à http(s), mailto et chemins internes
  (`//hôte` refusé). Rendu en éléments React, sans `dangerouslySetInnerHTML`. La FAQ, les annonces in-app
  (période, ton) et les modèles d'e-mails (surcharge des modèles par défaut) sont modifiables.
- **Parser** : le dictionnaire est copié en base au premier usage puis devient modifiable (activer,
  désactiver, supprimer, expression régulière validée). La file des libellés non reconnus ne garde que le
  libellé normalisé et un compteur, ni montant ni donnée personnelle. Un clic sur un libellé l'ajoute au
  dictionnaire.
- **Système** :
  - le mode maintenance renvoie 503 partout sauf sur `/admin` et l'authentification ;
  - trois feature flags sont branchés : `signup`, `demo`, `ocr` (valeurs par défaut dans
    `lib/flags.ts`), et d'autres flags peuvent être créés ;
  - paramètres du site en JSON ;
  - journal des erreurs filtrable (niveau, message, chemin, digest).

## Phase 6 — Sécurité, RGPD, finition

- **CSRF** :
  - les Server Actions s'appuient sur la vérification d'origine intégrée à Next ;
  - toutes les routes `POST`/`DELETE` (synchro, push, logs, PDF de réclamation, export admin) contrôlent l'en-tête `Origin` (`isSameOrigin`) ;
  - les cookies de session sont `SameSite=Lax` et `HttpOnly`.
- **Rate limiting** : compteur en base (table `RateLimit`), qui fonctionne avec plusieurs instances.
  - Limités : connexion (par e-mail et IP), inscription, mot de passe oublié, démo, dépôt de bulletins, synchro, journal client.
  - Limités aussi, par compte : changement de mot de passe, suppression de compte, export des données.
- **Validation** : Zod sur toutes les entrées (formulaires, routes, paramètres d'URL des tables d'administration).
- **En-têtes de sécurité** : CSP stricte sans source externe, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, COOP. La CSP garde `'unsafe-inline'` pour les scripts d'amorçage : un nonce imposerait le rendu dynamique de toutes les
  pages, ce qui casserait le shell statique.
- **Proxy** :
  - un jeton non administrateur reçoit un 403 avant tout rendu de `/admin` ;
  - le mode maintenance répond 503 partout sauf sur l'administration.
- **RGPD** :
  - « Mon compte » permet d'exporter toutes les données en JSON (sans empreinte de mot de passe ni secret technique), y compris la liste des
    accès d'administrateurs, et de supprimer le compte (mot de passe et saisie de « SUPPRIMER ») avec effacement des fichiers chiffrés ;
  - la politique de confidentialité décrit l'accès administrateur à motif, sa durée et le journal inaltérable ;
  - les mentions légales lisent les informations de l'éditeur dans des variables d'environnement (`LEGAL_*`).
- **Mention « outil d'aide »** : présente dans le pied de page, sous chaque guide, dans la case à cocher de l'inscription et dans les mentions
  légales.
- **Onboarding en 3 étapes** (`/app/bienvenue`), ouvert juste après l'inscription :
  - contrat ;
  - taux (dépôt du dernier bulletin pour préremplir, saisie manuelle, ou plus tard) ;
  - pointage (fonctionnement, installation de la PWA, rappels).
  - On peut le passer. L'accueil ne redirige plus vers l'onboarding : il affiche un rappel « Terminez la prise en main ». Une redirection
    serveur `/app` → `/app/bienvenue` restait en cache côté client (préchargement, Activity) et renvoyait l'utilisateur à l'onboarding juste
    après l'avoir terminé.
- **Contenu public** :
  - guides SEO rédigés sans aucun taux chiffré, avec données structurées HowTo et FAQPage ;
  - FAQ, blog (`/blog/…`) et pages SEO ou légales éditées dans l'admin (`/guides/…`), mises en cache (`"use cache"`, tag `content`) et
    invalidées par `updateTag` à chaque modification ;
  - sans entrée en base, la FAQ affiche un contenu par défaut ;
  - sitemap dynamique ; `robots.txt` exclut `/app`, `/admin` et `/api`.
- **Seed** (`npm run db:seed`) :
  - 1 admin (clé TOTP affichée) ;
  - un intérimaire, un salarié en CDI et un en CDD, chacun avec deux mois de pointages ;
  - un bulletin d'intérim avec une erreur volontaire (HS sous-majorées) ;
  - refusé en production sauf `SEED_FORCE=1`, lancé avec la condition `react-server` pour réutiliser les modules serveur.
- **Performance** :
  - polices allégées (axe `SOFT` de Fraunces retiré, −53 Ko) ;
  - police d'interface en `display: optional` ;
  - `Toaster` et `TooltipProvider` sortis du layout racine pour alléger les pages publiques.
- **Outils d'exécution** : `tsx`, `dotenv` et `prisma` sont des dépendances de production (scripts planifiés, migrations), et
  `ecosystem.config.cjs` décrit l'application et les crons pour PM2.

## Évolutions après la phase 6

### Pointage : coupure = pause non payée

- **Revu à la demande de l'utilisateur** (la première version créait une seconde plage) : une coupure est une **pause non payée**,
  déduite du temps de travail du même pointage. Un poste reste **un seul pointage** (début, fin, pause), même s'il passe minuit.
- **Pauses avec horaire** (`TimeEntry.breaks`, JSON `[{start,end}]`) : chaque pause non payée a son heure de début et de fin et
  est retirée **à l'heure exacte** (une pause de 23:45 à 00:15 un dimanche ôte 15 min au dimanche et 15 min au lundi ; la nuit
  aussi est exacte). `breakMinutes` reste le total ; la part sans horaire (anciens pointages, « je ne connais que la durée »)
  est retirée au prorata. Le formulaire place une heure plus tôt que le début du poste au lendemain et refuse une pause hors
  du poste ou qui en chevauche une autre (`lib/time/breaks.ts`, testé). Le chrono enregistre les vraies heures de chaque pause.
  La duplication de semaine décale les pauses avec le poste.
- **Saisie manuelle** : une seule plage (début, fin, pauses). Une fin plus tôt que le début = fin le lendemain.
- **Chrono** : « Pause non payée (je dépointe) » arrête le compteur sans fermer le pointage (pause gardée sur l'appareil,
  IndexedDB) ; « Je reprends » ajoute la durée de la pause à celle du pointage ; « Ma journée est finie » termine le pointage
  à l'heure du début de la pause. À la fin, la pause indiquée s'ajoute aux pauses déjà prises.
- **Repos quotidien** : deux pointages qui se touchent (fin à minuit, reprise à minuit) forment une seule journée : plus
  d'alerte « repos de 0 h ».
- **Formulaire de saisie vierge** : avec Cache Components, Next garde les pages visitées en mémoire (`<Activity>`) ; le
  formulaire revient à ses valeurs d'origine quand on quitte la page, et repart de zéro pour un autre jour.
- **Heures de nuit** : sans plage de nuit dans le profil, elles ne sont pas détectées (aucune valeur légale codée en dur). Le
  relevé le signale avec un lien vers le profil ; le profil propose « Utiliser 21:00 – 06:00 » (plage légale à défaut d'accord),
  à appliquer par l'utilisateur.

### Administration : accès direct

- **Plus de motif pour consulter** (demande explicite) : la fiche d'un utilisateur montre directement contrats, profils de
  paie (toutes les versions et leurs valeurs), pointages et frais du mois, congés, bulletins, rapports et fichiers.
  Chaque consultation est **journalisée automatiquement** (`VIEW_USER_DATA`, `VIEW_PAYSLIP_FILE`, motif « Accès
  administrateur direct ») ; une ligne au plus par admin, compte et vue toutes les 10 minutes pour garder le journal lisible.
  Les actions sur le compte (suspension, réinitialisation, suppression) et l'export CSV gardent leur motif.
- **« Se connecter en tant que »** : cookie `vmp_as` httpOnly chiffré (AES-GCM) qui désigne le compte incarné, valable 1 heure,
  lié à l'id de l'admin. La session reste celle de l'admin : `getSessionUser()` donne toujours le titulaire réel
  (`requireAdmin` l'utilise), `getCurrentUser()` renvoie le compte incarné. Les comptes administrateurs ne peuvent pas être
  incarnés. Début et fin sont journalisés (`IMPERSONATE_START` / `IMPERSONATE_STOP`) ; les modifications faites pendant
  la session ne sont pas journalisées une par une. Bandeau permanent « Mode administrateur » avec « Revenir à l'admin ».
  Interdits pendant l'incarnation : changer le mot de passe, supprimer le compte. L'activité (actifs du jour) de
  l'utilisateur n'est pas mise à jour. Entrée et sortie passent par des formulaires HTML classiques (POST puis 303) pour
  une navigation complète, sans page en cache côté client.
- Politique de confidentialité, FAQ, page d'accueil et « Mon compte » décrivent ce fonctionnement.

### Import initial (`/app/import`)

- **Pour démarrer avec l'historique** : à la première utilisation (carte « tout importer d'un coup » de l'onboarding, aussi depuis
  « Contrats »), on dépose en une fois les bulletins et contrats des mois passés. Les fichiers partent **un par un** (une action par
  fichier, limite 12 Mo par requête) avec la progression ; 60 fichiers par envoi, 150 par heure.
- **Classement** par mots caractéristiques (`lib/import/documents.ts`) : bulletin, contrat ou ignoré. Un bulletin devient un vrai
  `Payslip` (chiffré, lu, contrôlé), encore rattaché à aucun contrat. D'un contrat, on ne garde que les champs lus (type, employeur,
  entreprise utilisatrice, SIREN, dates, durée hebdomadaire, taux horaire ou salaire mensuel), chiffrés dans `ImportDoc.dataEnc` ; le
  fichier n'est pas conservé. Le texte déjà extrait est réutilisé pour l'analyse du bulletin (pas de double OCR).
- **Proposition** (`lib/import/proposal.ts`, fonction pure testée) :
  - regroupement par employeur (SIREN, sinon nom normalisé sans forme juridique, sinon ressemblance des noms) ; des bulletins sans
    employeur lu rejoignent le seul autre employeur s'il n'y en a qu'un ;
  - type : celui du contrat, sinon IFM → intérim, indemnité de précarité → CDD, « apprenti » → apprenti, sinon CDI ;
  - durée hebdomadaire : celle du contrat, sinon heures de base du dernier bulletin ÷ (52/12), sinon 35 h, signalée « à vérifier » ;
  - profils : les bulletins sont lus dans l'ordre chronologique avec `linesToProfile` ; une **nouvelle version** (au 1er du mois) n'est
    créée que si un taux suivi change, sinon la version en cours récupère les cotisations ou primes nouvellement lues ;
  - un bulletin par mois et par contrat : en cas de doublon, le dernier déposé est gardé, les autres sont supprimés à la validation.
- **Récapitulatif à valider** : chaque contrat proposé est modifiable (nom, type, employeur, entreprise utilisatrice, dates, durée) ou
  peut être écarté. À la validation, la proposition est **recalculée côté serveur** (seuls les champs du contrat viennent du navigateur),
  puis contrats et profils sont créés, les bulletins rattachés et contrôlés, l'onboarding marqué terminé.
- **PDF multi-bulletins** (export annuel d'agence d'intérim) : les pages sont regroupées par numéro de bulletin
  (« BULLETIN DE PAIE numéro … ») et chaque groupe devient un bulletin à part (sous-PDF créé avec pdf-lib).
- **Format intérim à missions multiples** : le mois de paie est la plus récente des « Période du … » (un « rappel période
  antérieure » peut venir en premier) ; « Pour info -> » des heures sup est écarté des colonnes ; l'employeur est la ligne
  au-dessus de la première adresse ; en intérim, la durée proposée est 35 h (à vérifier).
- **Synonymes v2** (IFM abrégée, congés payés, CET, acompte, CSG « imposable à l'impôt sur le revenu »…) : la liste par défaut
  est versionnée ; à chaque nouvelle version, les synonymes manquants sont ajoutés au dictionnaire en base sans toucher à ceux
  modifiés dans l'administration.
- **Cotisations du profil** : une ligne de bulletin est rapprochée d'abord d'une cotisation au libellé identique, et chaque
  cotisation ne reçoit qu'une ligne par bulletin (« CSG non imposable » et « CSG/CRDS imposable » restent distinctes).
- **Ce qui n'est pas déduit** : paliers d'heures supplémentaires, plage de nuit et autres valeurs absentes des bulletins (aucun taux
  légal codé en dur) ; le profil reste à compléter.
- **PDF multi-contrats** (toutes les missions d'une agence, avenants) : les pages sont regroupées par numéro de contrat ou de
  mission (« Contrat de mission n° … », « N° de contrat : … », « Référence du contrat … ») ; sans numéro nulle part, une page qui
  commence par un titre de contrat en ouvre un nouveau. Chaque groupe devient un contrat lu à part (le fichier n'est toujours pas gardé).
- **Missions d'intérim** : les contrats de mission d'une même agence forment **un seul contrat** « Intérim » (comme les bulletins),
  du premier début à la dernière fin, et **une mission par contrat de mission** (entreprise utilisatrice, dates, numéro en note),
  créée à la validation pour y rattacher les pointages. Un même numéro (avenant, renouvellement) prolonge la mission. Plusieurs
  entreprises utilisatrices : le contrat n'en porte aucune, chaque mission a la sienne. Taux et durée viennent du contrat le plus récent.

### Accès à l'administration depuis son compte

- Un compte personnel peut devenir administrateur sans changer de mot de passe :
  `npm run admin:create -- --email moi@exemple.fr --garder-mot-de-passe` (rôle SUPER_ADMIN, nouvelle clé TOTP, sessions fermées).
  Il se connecte ensuite sur la page habituelle `/connexion` : le code à 6 chiffres est demandé après le mot de passe.
- Lien « Administration » dans la barre latérale (et icône dans l'en-tête mobile), affiché seulement quand le **titulaire réel** de la
  session est SUPER_ADMIN (pas pendant « se connecter en tant que »). Lien « Mon espace » dans l'administration.
- Comme avant, les statistiques excluent les comptes administrateurs : les données personnelles de l'admin n'y figurent plus.
- Formulaire de connexion : il n'est plus remplacé à l'arrivée des paramètres d'URL (seuls `next` et le message attendent),
  si bien qu'une saisie rapide n'est plus perdue ; e-mail et mot de passe restent remplis quand le code est demandé.

### Administration enrichie

- **Statistiques** (`/admin/statistiques`) : rétention à 30 jours, heures pointées, bulletins par compte, imports en cours,
  abonnements push, congés, frais ; actifs par jour sur 60 jours ; répartitions (plateformes, contrats par type et statut, pointages
  par mode de saisie et par nature, bulletins par méthode et état de lecture, libellés non reconnus). Agrégats uniquement,
  démos et administrateurs exclus. Répartitions en barres horizontales d'une seule couleur avec valeurs écrites (lisibles sans couleur).
- **Données** (`/admin/donnees/…`) : listes transversales de tous les comptes (bulletins, contrats, imports en attente) avec
  recherche, filtres, tri et pagination serveur ; chaque liste consultée est journalisée (`VIEW_DATA_LIST`, une ligne par liste et
  par 10 minutes), le détail s'ouvre depuis la fiche utilisateur (elle-même journalisée).

### Préparation de l'application mobile

- **Plateforme** : chaque jour d'activité enregistre la plateforme de la première visite (`ActivityDay.client`) : `web`, `pwa`
  (application installée, cookie `vmp_client=pwa` posé quand l'affichage est `standalone`), `ios` ou `android` (en-tête
  `x-vmp-client: ios/1.2.0` que l'application enverra). Visible dans Statistiques et Application mobile.
- **`GET /api/app/config`** : JSON public sans donnée personnelle, joignable pendant la maintenance : version du format
  (`apiVersion`), maintenance, flags choisis, versions minimale et dernière par plateforme, liens des stores, message de mise à jour,
  annonces actives ; avec l'en-tête client, `updateRequired` / `updateAvailable`. Limité à 120 appels / 10 min par IP.
- **Réglages** dans `/admin/application` (paramètre `mobile_app`, validé par Zod, journalisé).
- Pas encore fait (dépend de l'application) : authentification par jeton pour l'API mobile (la session actuelle est un cookie),
  notifications push natives (APNs / FCM).

### Assiettes de cotisations déduites des bulletins : garde-fous

Cas signalé : net attendu de 907 € pour 92,75 h, à cause d'une « Complémentaire Tranche » de 556 € (base 11 605,27 € pour
un brut de 1 654,94 €). L'import avait transformé cette base en « 701 % du brut ».

- **Seuil de cohérence `MAX_GROSS_PERCENT` = 110 %** (pas un taux légal) : une assiette « % du brut » au-delà vient d'une
  base mal lue (cumul, autre colonne). À l'import, elle devient « brut » ; dans le moteur, un profil déjà enregistré ainsi
  est calculé sur le brut avec une note qui invite à corriger. Un nouvel import du bulletin corrige le profil.
- **Nouvelle assiette « Heures supplémentaires »** (`OVERTIME`) : les lignes « … sur H.Supp. » portent sur la rémunération
  des heures sup et complémentaires du mois, pas sur un pourcentage fixe du brut (nulle s'il n'y en a pas).
- **Versement de l'IFM, de la précarité et de l'ICCP** : s'il y en a une payée sur le bulletin importé, le profil passe à
  « chaque mois ». Sinon le choix de l'utilisateur est gardé.

### Bulletins d'agence d'intérim : lecture corrigée (dictionnaire v3)

Des écarts « Salaire brut » et « Net avant impôt » sur de vrais bulletins d'intérim venaient de la lecture, pas des bulletins :

- **Tableau « Base | Taux salarial | Part salarié | Part employeur »** : il n'y a pas de colonne de taux patronal. Quand le
  document a cet en-tête, une cotisation sans taux salarial (aucun pourcentage) n'a qu'une base et une part employeur ; elle n'est
  plus comptée comme une retenue salariale.
- **Nombre collé au libellé** : « Tranche 1 1 166,32 » est relu comme le libellé « Tranche 1 » et une base de 1 166,32.
- **Nouveaux codes** :
  - `PAID_ABSENCE` : congés pris, férié chômé ; ils font partie du brut ;
  - `CET_DEPOSIT` : mise en CET, retirée du brut (nouvelle nature « Retiré du brut ») ;
  - `CET_PAYMENT` : paiement du CET, dans le brut ;
  - `ADVANCE` : acompte déjà versé, retiré du net (nouvelle nature « Acomptes ») ; net avant impôt = brut − cotisations − acompte ;
  - `CONTRIB_RELIEF` : allègement de cotisations salariales, vient en moins des cotisations.
- **Synonymes par défaut v3** : « prise de conges », « ferie chome », « mise en cet », « paiement cet » et « acompte » étaient
  ignorés. Ils reçoivent leur nouveau code. En base, l'ancienne entrée n'est retirée que si elle a encore l'ancien code par défaut ;
  une modification faite dans l'administration est gardée.
- **Relecture** : Admin › Parser › « Relire tous les bulletins ». Le texte chiffré déjà extrait est relu, sans nouvel envoi de
  fichier, pour les bulletins lus automatiquement et jamais corrigés à la main ; les contrôles sont relancés. Les libellés non
  reconnus que le dictionnaire couvre désormais sont marqués résolus (journal `PARSER_REPARSE_ALL`).

### Application iOS et Android (`mobile/`)

- **Vraie application native avec Expo SDK 58 / React Native**, pas une vue web autour du site. Une première version
  Capacitor (coquille qui affichait le site) a été abandonnée à la demande de l'utilisateur, qui voulait une vraie application.
  Expo garde un seul langage (TypeScript), produit des écrans natifs sur iOS et Android, se prévisualise depuis Windows (Expo Go,
  aperçu web) et se construit dans le cloud (EAS) sans Mac.
- **API JSON dédiée `/api/v1`** : le site repose sur des Server Actions, inutilisables depuis une application. Les règles restent
  côté serveur et sont partagées avec le site :
  - connexion : `lib/server/credentials.ts` (même limitation de débit, même 2FA administrateur que NextAuth) ;
  - inscription, contrats, relevé du mois, bulletins (dépôt par `lib/server/payslip-upload.ts`, partagé avec la Server Action),
    rapport PDF, compte (suppression comprise, exigée par l'App Store et Google Play) ;
  - les pointages passent par la route existante `POST /api/sync` (même dédoublonnage par `clientId` que la file hors ligne).
- **Jetons d'API** (`ApiToken`) plutôt que le cookie de session :
  - `vmp_` + 32 octets aléatoires ; seule l'empreinte SHA-256 est stockée ;
  - 90 jours, prolongés à l'usage (au plus une écriture par jour) ;
  - invalidés avec les sessions (`sessionVersion` : changement de mot de passe, « déconnecter partout ») et à la suspension ;
  - sur le téléphone, rangés dans le trousseau iOS / Keystore Android (`expo-secure-store`) ;
  - `getSessionUser` accepte le jeton quand aucun cookie n'est présent ; `isSameOrigin` laisse passer une requête
    `Bearer vmp_…` sans cookie (pas de CSRF possible sans cookie).
- **CORS** limité à `/api/v1/*`, `/api/sync` et `/api/push/native`, sans `Allow-Credentials` : un autre site ne peut rien faire
  sans le jeton. Nécessaire pour l'aperçu web d'Expo (port 8081) ; l'application installée n'en a pas besoin.
- **Interface native** :
  - barre d'onglets du système (`NativeTabs` d'Expo Router : UITabBar sur iPhone, barre Material 3 sur Android). Sur iPhone
    Duo et iPad, c'est le système qui la place (en bas ou sur le côté) : aucune règle d'écran à maintenir ;
  - grands titres iOS, feuilles modales, sélecteurs d'heure et de date du système, SF Symbols / Material Symbols ;
  - contenu limité à 680 points de large et centré (tablette, écran déplié, paysage) ; toutes orientations ;
  - couleurs reprises du site (oklch converties en hex), thème clair et sombre ; l'action principale garde le surligneur jaune ;
  - textes agrandis jusqu'à 2,4× ; libellés VoiceOver / TalkBack sur les boutons à icône ;
  - retours haptiques réservés au chrono, aux enregistrements et aux erreurs.
- **Chrono** : le pointage est ouvert sur le serveur dès « Je commence ». La pause en cours n'est gardée que sur l'appareil ;
  à la reprise, elle est ajoutée au pointage avec ses vraies heures, comme sur le site. Finir pendant une pause termine le
  poste au début de la pause.
- **Saisie d'un poste** : `src/lib/shift.ts` reprend les règles de `lib/time/breaks.ts` (fin avant le début = lendemain, pause
  placée dans le poste, chevauchements refusés). Copie plutôt que partage : les modules du site importent l'alias `@/` du site,
  incompatible avec celui de l'application. Le serveur revalide tout. Heures en heure locale du téléphone (le public est en France).
- **Pas de calcul de paie dans l'application** : compteurs, paie attendue et contrôles viennent du serveur. Un seul moteur.
- **Fonctions du téléphone** :
  - verrouillage Face ID / Touch ID / empreinte, repli sur le code ; activer ou retirer le verrou demande une vérification ;
    reverrouillage après 30 s en arrière-plan ;
  - rappels de pointage : jeton APNs / FCM natif (`getDevicePushTokenAsync`) envoyé à `/api/push/native`, envoyés par
    `scripts/send-reminders.ts` (`lib/push/native.ts`, sans SDK serveur) ;
  - bulletin par appareil photo, photothèque ou fichier PDF, envoi multipart natif ; rapport PDF téléchargé puis feuille de
    partage du système.
- **Adresse du serveur** : `EXPO_PUBLIC_API_URL`, sinon en développement l'ordinateur qui fait tourner `expo start` (port 3000),
  sinon `https://verifmapaie.fr`.
- **Builds** : EAS (`mobile/eas.json`, profils development / preview / production). Les dossiers `ios/` et `android/` sont
  générés (CNG) et ne sont pas versionnés.
- **Connexion avec Google et Apple d'abord** (demande de l'utilisateur) : l'écran d'accueil propose « Continuer avec Apple »
  (iPhone et iPad seulement), « Continuer avec Google », puis « Continuer avec un e-mail » (connexion, lien « Créer un compte »).
  - Apple est obligatoire sur iOS dès qu'une connexion tierce est proposée (App Store, règle 4.8). Bouton natif d'Apple
    (`AppleAuthenticationButton`). Sur Android, pas de bouton Apple : Google et l'e-mail suffisent ;
  - le téléphone obtient un jeton d'identité signé par Google ou Apple et l'envoie à `POST /api/v1/auth/oauth`. Le serveur le
    vérifie lui-même (`lib/server/oauth-verify.ts` : signature RS256 avec les clés publiques du fournisseur, émetteur, audience,
    expiration), sans SDK ni bibliothèque supplémentaire. Clés gardées 1 h, rechargées une fois sur clé inconnue ;
  - compte retrouvé par l'identité (`OAuthIdentity`, unique par fournisseur + identifiant), sinon par la **même adresse e-mail
    vérifiée** (le compte existant est relié, pas de doublon), sinon créé. Le texte « En continuant, vous acceptez la politique
    de confidentialité » sous les boutons vaut consentement ;
  - compte créé sans mot de passe utilisable (empreinte d'un secret jamais communiqué). « Mot de passe oublié » permet d'en
    choisir un pour se connecter au site. La suppression du compte demande alors de taper « SUPPRIMER » ;
  - les **administrateurs** sont refusés : ils gardent mot de passe + code à 6 chiffres. Pour un utilisateur ordinaire avec la
    double authentification, Google ou Apple vaut vérification (leur propre connexion est déjà protégée) ;
  - sans configuration (`GOOGLE_CLIENT_IDS`, `APPLE_AUDIENCES` vides), le serveur répond 503 et l'écran l'explique ;
  - Google n'est pas dans Expo Go ni dans l'aperçu web (module natif) : un message renvoie vers l'e-mail. Apple fonctionne
    dans Expo Go sur iPhone si `APPLE_AUDIENCES` contient `host.exp.Exponent` ;
  - le plugin Google n'est ajouté à la configuration (`mobile/app.config.js`) que si `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` est
    renseigné : sans lui, le build iOS échouerait ;
  - identités liées listées dans l'export RGPD et la politique de confidentialité.
- **Site** : la variante CSS `rail` (onglets sur le côté en paysage) et les règles `horizontal-viewport-segments` ajoutées pour
  la version Capacitor sont gardées : elles servent la PWA et le navigateur sur téléphone en paysage et sur écran plié.

## Limites connues

- **Plateforme** : une seule plateforme par compte et par jour (celle de la première visite).
- **Import initial** : la lecture des contrats est heuristique (formulations courantes « date de début », « entreprise utilisatrice »,
  « durée hebdomadaire »…) ; un contrat rédigé autrement donne peu de champs, à compléter dans le récapitulatif.

- **Lighthouse mobile** : la performance simulée (4G lente) est de 81 à 90, sous l'objectif de 95, alors que le LCP observé est de 0,74 s.
  Desktop : 99 à 100 sur les 4 axes. L'écart vient surtout du JavaScript de base de Next et React (~180 Ko compressés) intégré au calcul
  simulé. Détails dans `docs/lighthouse/README.md`.
- **CSP** : `'unsafe-inline'` pour les scripts (pas de nonce, choix lié à Cache Components). Lighthouse signale un problème CSP non détaillé
  sur le simulateur (bonnes pratiques à 96), non reproduit dans la console de Chromium.
- **Lecture des bulletins** : le parsing est heuristique (colonnes base, taux, montant reconnues par cohérence arithmétique). Les mises en page
  très atypiques ou les photos de mauvaise qualité demandent une correction manuelle. Le dictionnaire de synonymes s'enrichit depuis l'admin.
- **Contrôles** : seules les règles paramétrées par l'utilisateur sont vérifiées. Aucun contrôle de conformité légale : minima conventionnels,
  plafonds, exonérations, taux de cotisations « officiels ».
- **Congés et RTT** : acquisition mensuelle simple selon le taux saisi, sans gestion des périodes de référence ni du fractionnement.
- **Réinitialisation des formulaires** : après une erreur de validation, React 19 vide les champs non contrôlés de certains formulaires
  d'action (on doit par exemple ressaisir « SUPPRIMER »).
- **Comptes administrateurs** : ils ne peuvent pas être supprimés une fois qu'ils ont des entrées au journal d'audit (triggers
  d'inaltérabilité) ; on les suspend ou on les réinitialise en CLI.
- **Rappels** : l'envoi dépend de la tâche planifiée (granularité de 15 minutes) et des notifications Web Push du navigateur. Sur iOS, il faut
  installer la PWA.
- **OCR** : sans `TESSDATA_PATH`, le modèle de langue est téléchargé une fois depuis le CDN de tesseract (aucune donnée utilisateur envoyée).
- **E-mails** : sans `SMTP_URL`, ils ne partent pas (affichés dans la console en développement).
- **Tests sous Windows** : Vitest plante au démarrage (« reading 'config' ») quand on filtre des fichiers ou qu'on le lance depuis
  Git Bash ; la suite complète lancée depuis PowerShell fonctionne.
- **Application mobile** :
  - pas de mode hors ligne : sans réseau, les écrans affichent l'erreur et « Réessayer » (le site, lui, garde sa file hors ligne) ;
  - écrans réduits à l'essentiel (pointage, heures, bulletins, compte) ; le reste (simulateur, congés, frais, import, export,
    administration) s'ouvre sur le site depuis l'onglet Compte ;
  - Face ID et notifications à distance ne fonctionnent pas dans Expo Go : il faut la version de développement (EAS) ;
  - non testée sur un vrai téléphone ici : vérifiée par compilation des trois plateformes, typecheck, lint, expo-doctor et un
    parcours complet dans l'aperçu web (inscription, contrat, chrono, poste de nuit, dépôt de bulletin, compte).
- **Incarnation et appareil** : le chrono et la coupure en cours sont gardés dans le navigateur ; un admin qui incarne un compte depuis
  son propre navigateur partage cet état local.
