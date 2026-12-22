# NextPVR Artwork Portal

Portail web autonome (Node.js, zéro dépendance npm) pour gérer les artworks de **NextPVR v7.2**
(catalog.xml 1.2) sans SSH : parcourir la bibliothèque, remplacer ou ajouter affiches, fanarts,
paysages et bannières, réparer les fichiers `catalog.xml` et vider le cache des miniatures depuis
un navigateur.

[English README](README.md)

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support%20the%20project-ffdd00?style=flat-square&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/nolipro)

![Portail Artwork NextPVR montrant la bibliothèque et le panneau de détail avec les boutons de remplacement](docs/screenshot.jpg)

## Auto-hébergement uniquement

Il n’existe **aucune instance partagée, centrale ou hébergée** de ce portail. Le projet ne fournit
ni service public, ni comptes, ni serveur de démonstration : chaque utilisateur installe et fait
tourner le portail sur sa propre machine, son NAS ou son serveur, avec sa propre configuration
NextPVR.

Exposer votre instance sous un nom de domaine est **optionnel** et de votre seule responsabilité ;
voir [Option : utiliser votre propre nom de domaine](#option--utiliser-votre-propre-nom-de-domaine).

Ce dépôt ne contient que le code source du portail. Il n’inclut ni ne référence de page d’accueil
personnelle, de tableau de bord ou de raccourci/tuile vers l’instance de quelqu’un d’autre.

## Fonctionnalités

- **Vue d’ensemble** : scan de `media/shows`, liste des œuvres avec affiche, fanart, paysage et
  bannière, état du `catalog.xml`, artworks manquants et images suspectes (< 2 Ko).
- **Filtres et recherche** : incomplètes, sans affiche, images suspectes, sans catalog ; recherche
  insensible aux accents et tris.
- **Remplacer / ajouter un artwork** : glisser-déposer, sélecteur de fichier ou import **depuis une
  URL**. Les formats JPEG, PNG, WebP, GIF et HEIC sont acceptés et convertis automatiquement en JPEG.
  Les fichiers suivent la nomenclature NextPVR (`<base>.jpg`, `<base>.fanart.jpg`,
  `<base>.landscape.jpg`, `<base>.banner.jpg`) et sont écrits de façon atomique.
- **Guide des tailles** : dimensions et ratios conseillés pour chaque type d’artwork, avec alerte
  lorsqu’une image existante a un ratio inhabituel.
- **Outils catalog.xml** : réparer les chemins, créer un catalog minimal s’il manque, le supprimer
  pour que NextPVR le régénère.
- **Cache des miniatures** : vide le dossier `thumbs` de NextPVR et le cache local du portail.
- **Sauvegardes automatiques** : chaque écriture ou suppression copie d’abord les fichiers concernés
  (et le `catalog.xml`) dans `artwork-portal-backups/` avec un `manifest.json`.
- **Sécurité** : accès protégé par mot de passe (hash scrypt, cookie HttpOnly signé, limitation des
  tentatives), protection CSRF, aucune dépendance npm.
- **Interface bilingue (FR/EN)** : l’interface suit la langue du navigateur à la première visite,
  peut être basculée à tout moment depuis l’écran de connexion ou la barre supérieure, et mémorise
  le choix. Les messages d’erreur de l’API sont localisés eux aussi.
- **Multiplateforme** : image Docker incluse (avec ImageMagick), ou installation native sur macOS,
  Linux et Windows.

## Prérequis

- **Node.js 20 ou plus** (Node 22 LTS recommandé en natif ; fourni dans l’image Docker).
- Accès en écriture au **dossier de configuration NextPVR v7.2** (celui qui contient `media/shows/` et
  `thumbs/`).
- Un outil image pour les dimensions, les miniatures et la conversion :
  - **macOS** : `sips` intégré (rien à installer).
  - **Linux / Windows** : [ImageMagick](https://imagemagick.org/) (`magick` pour la v7, ou
    `identify`/`convert` pour la v6). L’image Docker l’inclut.
  - La conversion HEIC sous Linux nécessite un ImageMagick compilé avec `libheif`.

Le portail modifie directement les fichiers du dossier de configuration NextPVR : il n’a pas besoin
de l’API web de NextPVR et ne demande pas d’arrêter NextPVR.

## Démarrage rapide avec Docker Compose

1. Clonez le dépôt et entrez dans le dossier :

   ```sh
   git clone https://github.com/nolipro/npvr-artwork-portal.git
   cd npvr-artwork-portal
   ```

2. Modifiez `compose.yaml` pour pointer le volume `/config` vers votre dossier de configuration
   NextPVR, par exemple :

   ```yaml
   volumes:
     - /srv/nextpvr/config:/config
     - portal-data:/data
     - portal-cache:/cache
   ```

   Il doit s’agir du **même dossier** que celui utilisé par NextPVR (si NextPVR tourne dans Docker,
   le dossier hôte monté en `/config` dans le conteneur NextPVR).

3. Construisez et démarrez le portail :

   ```sh
   docker compose up -d --build
   ```

4. Définissez le mot de passe du portail (stocké haché dans le volume `portal-data`, 10 caractères
   minimum) :

   ```sh
   docker compose exec artwork-portal node server.js --set-password "un-mot-de-passe-solide"
   ```

5. Ouvrez <http://127.0.0.1:8787>.

Le portail écoute sur `127.0.0.1` par défaut. Pour y accéder depuis d’autres appareils, placez-le
derrière un reverse proxy HTTPS (Caddy, Nginx, Traefik, Cloudflare Tunnel…) ou un VPN. Ne
l’exposez pas directement sur Internet en HTTP clair.

### Option : utiliser votre propre nom de domaine

Faire tourner le portail sur `http://127.0.0.1:8787` (ou sur votre réseau local) suffit. Pour y
accéder via votre propre nom de domaine, gardez le processus Node lié à `127.0.0.1` et placez un
reverse proxy HTTPS ou un tunnel devant lui. Par exemple avec [Caddy](https://caddyserver.com/) :

```caddyfile
art.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

Caddy obtient automatiquement un certificat reconnu et transmet `X-Forwarded-Proto: https`, ce qui
fait marquer le cookie de session comme `Secure` par le portail. Faites pointer l’enregistrement DNS
de `art.example.com` vers votre reverse proxy, ou utilisez un tunnel comme Cloudflare Tunnel.
N’exposez jamais directement le port 8787.

`NPVR_PUBLIC_URL` n’a rien à voir : elle ne définit que le lien vers votre interface NextPVR, pas
l’adresse du portail lui-même.

## Installation native

```sh
git clone https://github.com/nolipro/npvr-artwork-portal.git
cd npvr-artwork-portal

export NPVR_CONFIG="/chemin/vers/nextpvr/config"   # dossier contenant media/shows et thumbs

node server.js --set-password "un-mot-de-passe-solide"
node server.js
```

Ouvrez <http://127.0.0.1:8787>. Sous Linux ou Windows, installez d’abord ImageMagick
(`sudo apt install imagemagick`, `winget install ImageMagick.ImageMagick`, …).

Pour conserver vos réglages dans un fichier, copiez `.env.example` en `.env` et lancez
`node --env-file=.env server.js` (Node 20.6+). Le mot de passe peut aussi être modifié pendant que
le serveur tourne : `node server.js --set-password "…"` est pris en compte immédiatement.

Utilisez un gestionnaire de services (systemd, launchd, Planificateur de tâches Windows) pour
démarrer le serveur au boot.

## Configuration

| Variable | Défaut | Rôle |
|---|---|---|
| `HOST` | `127.0.0.1` | Adresse d’écoute HTTP (`0.0.0.0` dans l’image Docker). |
| `PORT` | `8787` | Port d’écoute HTTP. |
| `NPVR_CONFIG` | `/config` | Chemin, sur la machine/le conteneur du portail, du dossier de configuration NextPVR. |
| `NPVR_CONTAINER_SHOWS` | `/config/media/shows` | Préfixe écrit dans `catalog.xml` (`<Poster>`, `<FanArt>`, `<Landscape>`, `<Banner>`), c’est-à-dire le chemin tel que vu par NextPVR. |
| `NPVR_PUBLIC_URL` | *(vide)* | URL publique optionnelle de l’interface NextPVR. Active les boutons « Ouvrir NextPVR » / « Open NextPVR ». |
| `PORTAL_LANG` | locale système, sinon `en` | Langue (`fr` ou `en`) des journaux serveur et des messages CLI. L’interface web suit le navigateur/choix de l’utilisateur. |
| `PORTAL_DATA_DIR` | `./data` | Données du portail : `auth.json` (hash du mot de passe) et fichiers temporaires. |
| `PORTAL_CACHE_DIR` | `./cache` | Cache local des miniatures. Supprimable sans risque. |
| `MAX_UPLOAD_MB` | `25` | Taille maximale d’un upload ou d’un import par URL, en Mo. |
| `BACKUP_KEEP` | `80` | Nombre de dossiers de sauvegarde conservés dans `artwork-portal-backups/`. |
| `COOKIE_SECURE` | `0` | Mettre à `1` pour ajouter toujours le drapeau `Secure` au cookie de session. Activé automatiquement quand `X-Forwarded-Proto: https` est reçu. |

### Comprendre les chemins NextPVR

- `NPVR_CONFIG` est l’endroit où le portail lit et écrit les fichiers : `<NPVR_CONFIG>/media/shows`,
  `<NPVR_CONFIG>/thumbs` et `<NPVR_CONFIG>/artwork-portal-backups`.
- `NPVR_CONTAINER_SHOWS` est le chemin équivalent **tel que NextPVR le voit**. Il sert à écrire les
  entrées du `catalog.xml`, par exemple `<Poster>/config/media/shows/Ma Série_12345678.jpg</Poster>`.
  Avec une installation Docker NextPVR standard (`/config` dans le conteneur), gardez la valeur par
  défaut `/config/media/shows`.
- Si NextPVR et le portail tournent sur le même hôte, montez généralement le même dossier hôte en
  `/config` dans les deux conteneurs pour que les chemins coïncident.

## Guide des tailles d’images

| Artwork | Élément NextPVR | Nom de fichier | Taille idéale | Ratio | Minimum |
|---|---|---|---|---|---|
| Affiche | `Poster` | `<base>.jpg` | **680 × 1000 px** | Portrait 2:3 | 500 × 750 px |
| Fanart | `FanArt` | `<base>.fanart.jpg` | **1920 × 1080 px** | 16:9 | 1280 × 720 px |
| Paysage | `Landscape` | `<base>.landscape.jpg` | **1920 × 1080 px** | 16:9 | 1280 × 720 px |
| Bannière | `Banner` | `<base>.banner.jpg` | **758 × 140 px** | Large ~5,4:1 | — |

Les images d’un autre format restent acceptées, mais NextPVR peut les recadrer ou les déformer. Le
portail affiche ces valeurs sur chaque emplacement et signale les images existantes au ratio
inhabituel.

## Fonctionnement

### Upload et import par URL

- **Upload** : glisser-déposer sur un emplacement ou bouton dédié. 25 Mo maximum par défaut.
- **Import depuis une URL** : le serveur télécharge lui-même l’image (http/https uniquement, jusqu’à
  5 redirections, délai max 25 s, même limite de taille), vérifie le vrai format via la signature du
  fichier, la convertit en JPEG si besoin, puis suit exactement le même pipeline qu’un upload.
- **Formats** : JPEG, PNG, WebP, GIF, HEIC. Les images non JPEG sont converties en JPEG (qualité 92).
- **Écriture atomique** : le fichier est préparé dans `media/shows` sous un nom temporaire puis
  renommé à sa place.
- **catalog.xml** : s’il existe et est valide, l’entrée `Poster` / `FanArt` / `Landscape` / `Banner`
  est mise à jour vers `<NPVR_CONTAINER_SHOWS>/<fichier>`. Si le catalog est absent, l’image est
  quand même enregistrée et le portail vous prévient ; vous pouvez créer un catalog minimal depuis
  la fiche. S’il est illisible, il n’est pas modifié et un avertissement est affiché.
- **Import URL — remarque** : comme le serveur télécharge n’importe quelle URL http/https, il peut
  atteindre des hôtes de votre réseau local (SSRF). L’endpoint exige la session administrateur et les
  protections CSRF : n’utilisez ce portail qu’avec des personnes de confiance ayant accès à
  l’administration.

### Sauvegardes

Avant chaque modification (upload, import URL, suppression, réparation/suppression de catalog), le
portail copie les fichiers concernés dans
`<NPVR_CONFIG>/artwork-portal-backups/<horodatage>-<action>-<œuvre>-<suffixe>/` avec un
`manifest.json` décrivant l’opération. Seuls les `BACKUP_KEEP` derniers dossiers sont conservés.
Les sauvegardes se trouvent dans le dossier de configuration NextPVR, qui les ignore.

### catalog.xml

- **Réparer les chemins** : réaligne `Poster` / `FanArt` / `Landscape` / `Banner` sur les fichiers
  présents, ajoute les entrées manquantes et retire les entrées locales orphelines.
- **Créer un catalog minimal** (s’il manque) : `<Catalog><Version>1.2</Version>` plus les entrées
  des artworks présents. Les métadonnées titre/description ne sont pas créées.
- **Supprimer** : retire le fichier après sauvegarde pour que NextPVR le régénère au prochain accès.

### Sécurité

- Mot de passe : hash scrypt + sel aléatoire dans `data/auth.json` (mode `600`, jamais en clair).
- Session : cookie signé HMAC, HttpOnly, SameSite=Lax, 30 jours ; changer le mot de passe conserve
  les sessions existantes jusqu’à leur expiration (supprimez `data/auth.json` ou changez
  `sessionSecret` pour toutes les révoquer).
- Limitation des connexions : 10 échecs par 10 minutes et par IP client (utilise `CF-Connecting-IP`
  ou `X-Forwarded-For` derrière un reverse proxy).
- CSRF : chaque appel API non-GET exige l’en-tête `X-Portal-Action: 1` et une origine identique
  lorsqu’un en-tête `Origin` est présent.
- Aucun endpoint n’est accessible sans session, sauf `/api/login`, `/api/logout` et `/api/me`.
- Placez le portail derrière HTTPS en accès distant, et gardez `HOST=127.0.0.1` si le reverse proxy
  tourne sur la même machine.

## API

Tous les endpoints sauf `/api/login`, `/api/logout` et `/api/me` exigent le cookie de session. Les
endpoints `POST`/`PUT` exigent aussi l’en-tête `X-Portal-Action: 1`.
Les messages d’erreur sont renvoyés dans la langue de la requête : envoyez `X-Portal-Lang: fr` ou
`en` (sinon `Accept-Language` est utilisé, puis `fr` par défaut).

| Méthode | Endpoint | Description |
|---|---|---|
| `POST` | `/api/login` | `{ "password": "…" }` → définit le cookie de session. |
| `POST` | `/api/logout` | Efface le cookie de session. |
| `GET` | `/api/me` | `{ authed, configured }`. |
| `GET` | `/api/status` | Statistiques, chemins, limites, sauvegardes (`?refresh=1` pour rescanner). |
| `GET` | `/api/shows` | Liste paginée (`q`, `filter`, `sort`, `page`, `perPage`, `refresh`). |
| `GET` | `/api/show?base=…` | Détail artworks et catalog d’une œuvre. |
| `GET` | `/api/art?base=…&kind=…` | Image d’un artwork (`thumb=1` pour une miniature 480 px). |
| `POST` | `/api/art?base=…&kind=…` | Envoi d’une image (corps binaire brut). |
| `POST` | `/api/art/from-url` | `{ "base": "…", "kind": "…", "url": "https://…" }`. |
| `POST` | `/api/art/delete` | `{ "base": "…", "kind": "…" }`. |
| `POST` | `/api/catalog` | `{ "base": "…", "action": "fix" \| "create" \| "delete" }`. |
| `POST` | `/api/cache/clear` | Vide `thumbs` de NextPVR et le cache de miniatures du portail. |

`kind` vaut `poster`, `fanart`, `landscape` ou `banner`.

## Développement

```sh
npm test
```

La suite de tests utilise le lanceur de tests intégré à Node.js (aucune dépendance) et couvre la
détection des signatures d’images, la manipulation XML des catalog, l’authentification, le scan,
les catalog/sauvegardes, les dictionnaires français/anglais et le choix de langue, ainsi qu’un test
HTTP de bout en bout (réponses localisées FR/EN incluses).

```text
server.js            serveur HTTP, routeur, authentification, fichiers statiques
lib/util.js          détection/conversion/miniatures d’images, XML, écritures atomiques
lib/auth.js          mot de passe scrypt, cookie de session signé, limitation des tentatives
lib/i18n.js          messages serveur FR/EN (journaux, CLI, erreurs API)
lib/library.js       scan du dossier, recherche/filtres, envoi des artworks/miniatures, cache
lib/mutations.js     upload, import URL, suppression, mise à jour des catalog, sauvegardes
public/              interface web bilingue FR/EN (HTML/CSS/JS, sans build)
public/i18n.js       dictionnaires FR/EN client, bascule de langue et liaison au DOM
test/                tests unitaires et d’intégration (node --test)
Dockerfile           image Node 22 + ImageMagick
compose.yaml         exemple de pile Docker Compose
docs/screenshot.jpg  capture d’écran de démonstration du README
```

## Licence

MIT — voir [LICENSE](LICENSE).

## Soutenir le projet

Si vous trouvez ce projet utile, vous pouvez soutenir son développement sur
[Buy Me a Coffee](https://buymeacoffee.com/nolipro).
