# Rapport Lighthouse

Mesuré le 20/12/2026 avec Lighthouse 12, build de production (`next start`) servi en local, Chromium headless.
Les rapports HTML complets sont dans ce dossier.

| Page | Profil | Performance | Accessibilité | Bonnes pratiques | SEO | LCP |
|---|---|---|---|---|---|---|
| `/` | Desktop | 99 | 100 | 100 | 100 | 0,8 s |
| `/verifier-fiche-de-paie` | Desktop | 100 | 100 | 100 | 100 | 0,8 s |
| `/simulateur-brut-net` | Desktop | 99 | 100 | 96 | 100 | 0,8 s |
| `/` | Mobile (4G lente simulée, CPU ×4) | 89 | 100 | 100 | 100 | 3,4 s (simulé), 0,74 s (observé) |
| `/simulateur-brut-net` | Mobile | 90 | 100 | 96 | 100 | 3,5 s (simulé) |
| `/connexion` | Mobile | 81 | 100 | 100 | 66 * | 3,6 s (simulé) |

\* `/connexion` est volontairement en `noindex` : l'audit « is-crawlable » échoue par construction.

## Lecture

- **Desktop : objectif atteint (≥ 95 sur les 4 axes, LCP < 2 s).** Une seule exception : « bonnes pratiques » à 96 sur le simulateur.
- **Mobile simulé : performance entre 81 et 90, objectif de 95 non atteint.** Le LCP observé reste sous la seconde : premier affichage à 0,74 s, sans
  décalage de mise en page (CLS 0), temps de blocage total d'environ 20 ms. L'écart vient de la simulation « lantern » de Lighthouse. Elle intègre au
  LCP le téléchargement des ~180 Ko compressés de JavaScript (environnement d'exécution de Next 16 et React 19, hydratation) sur une 4G lente bridée
  à 1,6 Mb/s.
- Mesures déjà prises : RSC partout, Cache Components, polices auto-hébergées (`next/font`) avec sous-ensemble latin, axe variable superflu retiré
  (−53 Ko), police d'interface en `display: optional`, notifications et infobulles chargées seulement dans l'application, aucune bibliothèque de
  graphiques (SVG maison).
- Pistes pour aller plus loin : alléger encore le JavaScript partagé (la page d'accueil n'a quasiment pas d'interactivité) et mesurer en conditions
  réelles (CrUX / RUM) plutôt qu'en simulation.
- « Bonnes pratiques » à 96 sur le simulateur : Lighthouse signale un problème CSP sans détail, impossible à reproduire dans la console de Chromium.
  Voir les limites connues dans DECISIONS.md.
