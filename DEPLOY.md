# Déploiement — VPS (Apache2 + PM2 + MySQL 8)

Ce guide décrit une installation sur un VPS Debian ou Ubuntu : Apache2 en reverse proxy HTTPS, Node.js 24 piloté par PM2, MySQL 8 local.

## 1. Prérequis

```bash
sudo apt install apache2 mysql-server git
# Node.js 24 LTS (nodesource ou nvm), puis :
sudo npm install -g pm2
sudo a2enmod proxy proxy_http headers rewrite ssl http2
```

## 2. Base de données

```sql
CREATE DATABASE verifmapaie CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'vmp'@'127.0.0.1' IDENTIFIED BY 'un-mot-de-passe-long';
GRANT ALL PRIVILEGES ON verifmapaie.* TO 'vmp'@'127.0.0.1';
```

La migration initiale crée des **triggers** qui rendent le journal d'audit inaltérable. Si le binlog est activé, l'utilisateur qui applique les
migrations doit pouvoir créer des triggers : `SET GLOBAL log_bin_trust_function_creators = 1;`, ou utiliser un compte disposant du privilège
`TRIGGER`.

## 3. Application

```bash
sudo adduser --system --group --home /srv/verifmapaie vmp
sudo -u vmp git clone <dépôt> /srv/verifmapaie/app
cd /srv/verifmapaie/app
sudo -u vmp cp .env.example .env    # puis remplir .env (voir ci-dessous)
sudo mkdir -p /var/lib/verifmapaie/storage && sudo chown vmp: /var/lib/verifmapaie/storage && sudo chmod 700 /var/lib/verifmapaie/storage
sudo -u vmp npm ci   # dépendances de dev incluses : le build se fait sur le serveur
sudo -u vmp npm run db:migrate
sudo -u vmp npm run build
```

### Variables essentielles (`.env`)

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | `mysql://vmp:…@127.0.0.1:3306/verifmapaie` |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `ENCRYPTION_KEY` | `openssl rand -base64 32`. Elle chiffre les bulletins : **sauvegardez-la hors du serveur**, la perdre rend les fichiers illisibles. |
| `STORAGE_DIR` | dossier des fichiers chiffrés, hors du dossier web (`/var/lib/verifmapaie/storage`) |
| `APP_URL`, `NEXT_PUBLIC_APP_URL` | URL publique (`https://verifmapaie.fr`), à définir **avant** `npm run build` |
| `SMTP_URL`, `MAIL_FROM` | envoi des e-mails (réinitialisation, bienvenue) |
| `VAPID_*`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | rappels Web Push : `npx web-push generate-vapid-keys` |
| `TESSDATA_PATH` | dossier contenant `fra.traineddata` (OCR hors ligne) ; sinon le modèle est téléchargé une fois dans `STORAGE_DIR/tessdata` |
| `LEGAL_*` | informations des mentions légales et de la politique de confidentialité |

### Premier administrateur

```bash
sudo -u vmp npm run admin:create -- --email vous@exemple.fr
```

Le mot de passe (14 caractères minimum) est demandé dans le terminal. Le QR code TOTP n'est affiché **qu'une fois** : scannez-le dans votre
application d'authentification. Connexion sur `/admin/connexion`.

## 4. PM2

`ecosystem.config.cjs` (fourni) lance l'application sur le port 3000 et planifie les tâches récurrentes :

```bash
sudo -u vmp pm2 start ecosystem.config.cjs
sudo -u vmp pm2 save
sudo env PATH=$PATH pm2 startup systemd -u vmp --hp /srv/verifmapaie
```

| Processus | Rôle | Fréquence |
|---|---|---|
| `verifmapaie` | `next start -p 3000` | permanent |
| `verifmapaie-reminders` | rappels de pointage (Web Push) | toutes les 15 min |
| `verifmapaie-maintenance` | purge des démos de plus de 24 h, des jetons et des compteurs expirés | toutes les heures |

## 5. Apache2 (reverse proxy)

`/etc/apache2/sites-available/verifmapaie.conf` :

```apache
<VirtualHost *:80>
    ServerName verifmapaie.fr
    Redirect permanent / https://verifmapaie.fr/
</VirtualHost>

<VirtualHost *:443>
    ServerName verifmapaie.fr
    Protocols h2 http/1.1

    SSLEngine on
    SSLCertificateFile    /etc/letsencrypt/live/verifmapaie.fr/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/verifmapaie.fr/privkey.pem

    ProxyPreserveHost On
    ProxyRequests Off
    RequestHeader set X-Forwarded-Proto "https"
    ProxyPass        / http://127.0.0.1:3000/ timeout=120
    ProxyPassReverse / http://127.0.0.1:3000/

    # Dépôt de bulletins : 12 Mo maximum (Server Actions)
    LimitRequestBody 13631488

    # Fichiers statiques versionnés : cache long
    <LocationMatch "^/_next/static/">
        Header set Cache-Control "public, max-age=31536000, immutable"
    </LocationMatch>
</VirtualHost>
```

```bash
sudo a2ensite verifmapaie && sudo apachectl configtest && sudo systemctl reload apache2
sudo certbot --apache -d verifmapaie.fr
```

Les en-têtes de sécurité (CSP, HSTS, X-Frame-Options…) sont envoyés par l'application elle-même (`next.config.ts`) : ne les dupliquez pas dans
Apache.

## 6. Mise à jour

```bash
cd /srv/verifmapaie/app
sudo -u vmp git pull
sudo -u vmp npm ci   # dépendances de dev incluses : le build se fait sur le serveur
sudo -u vmp npm run db:migrate
sudo -u vmp npm run build
sudo -u vmp pm2 reload verifmapaie
```

## 7. Sauvegardes

- Base : `mysqldump --single-transaction --routines --triggers verifmapaie | gzip > …` (chaque nuit).
- Fichiers : `STORAGE_DIR` (déjà chiffrés).
- **La clé `ENCRYPTION_KEY`**, stockée séparément des sauvegardes.

## 8. Vérifications après déploiement

- `https://verifmapaie.fr/` répond, `/sitemap.xml` et `/robots.txt` sont servis.
- `npm run db:check` vérifie l'accès à la base.
- Mode maintenance : `/admin/systeme`, ou `npm run maintenance` pour la purge manuelle.
