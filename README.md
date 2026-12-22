# NextPVR Artwork Portal

A self-hosted web portal (Node.js, zero npm dependencies) to manage **NextPVR v7.2** artwork
(catalog.xml 1.2) without SSH: browse your library, replace or add posters, fanarts, landscapes and
banners, repair `catalog.xml` files and clear the thumbnail cache from a browser.

[Version française du README](README.fr.md)

> The web interface is available in **French and English**. Issues and pull requests (including new
> translations) are welcome.

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support%20the%20project-ffdd00?style=flat-square&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/nolipro)

![NextPVR Artwork Portal showing the library and the artwork details panel with replace controls](docs/screenshot.jpg)

## Self-hosted only

There is **no shared, central, or hosted instance** of this portal. The project does not provide a
public service, user accounts, or a demo server: every user runs the portal on their own machine,
NAS, or server, against their own NextPVR configuration.

Exposing your instance under a domain name is **optional** and entirely your responsibility; see
[Optional: use your own domain](#optional-use-your-own-domain).

This repository contains only the portal source code. It does not include or link to any personal
homepage, dashboard, or shortcut/tile to someone else's instance.

## Features

- **Library overview**: scans `media/shows` and lists every show with its poster, fanart, landscape
  and banner, `catalog.xml` status, missing artwork and suspicious images (< 2 KB).
- **Filters and search**: incomplete, no poster, suspect images, no catalog; accent-insensitive
  search and sorting.
- **Replace / add artwork**: drag & drop, file picker, or import **directly from a URL**.
  JPEG, PNG, WebP, GIF and HEIC are accepted and converted to JPEG automatically. Files are named
  with NextPVR conventions (`<base>.jpg`, `<base>.fanart.jpg`, `<base>.landscape.jpg`,
  `<base>.banner.jpg`) and written atomically.
- **Image size guide**: recommended dimensions and aspect ratios for each artwork type, with a
  warning when an existing image has an unusual ratio.
- **catalog.xml tools**: repair paths, create a minimal catalog when missing, delete it so NextPVR
  regenerates it.
- **Thumbnail cache**: clear both NextPVR `thumbs` and the portal's own thumbnail cache.
- **Automatic backups**: every write or delete action first copies the affected files (and
  `catalog.xml`) into `artwork-portal-backups/` with a `manifest.json`.
- **Security**: password protected (scrypt hash, signed HttpOnly cookie, login rate limit), CSRF
  protection, no npm dependencies.
- **Bilingual interface (FR/EN)**: the UI follows the browser language on first visit, can be
  switched at any time from the login screen or top bar, and remembers the choice. API error
  messages are localized as well.
- **Runs anywhere Node.js runs**: Docker image included (with ImageMagick), or native on macOS,
  Linux and Windows.

## Requirements

- **Node.js 20 or newer** (Node 22 LTS recommended for native installs; bundled in Docker).
- Access to the **NextPVR v7.2 config directory** (the folder containing `media/shows/` and `thumbs/`),
  with write permission.
- An image tool for dimensions, thumbnails and format conversion:
  - **macOS**: built-in `sips` (nothing to install).
  - **Linux / Windows**: [ImageMagick](https://imagemagick.org/) (`magick` for v7, or
    `identify`/`convert` for v6). The Docker image includes it.
  - HEIC conversion on Linux requires ImageMagick built with `libheif`.

The portal edits files directly in the NextPVR config folder: it does not need NextPVR's web API
and does not require stopping NextPVR.

## Quick start with Docker Compose

1. Clone the repository and enter it:

   ```sh
   git clone https://github.com/nolipro/npvr-artwork-portal.git
   cd npvr-artwork-portal
   ```

2. Edit `compose.yaml` and point the `/config` volume to your NextPVR config directory, for example:

   ```yaml
   volumes:
     - /srv/nextpvr/config:/config
     - portal-data:/data
     - portal-cache:/cache
   ```

   This must be the **same folder** NextPVR uses as its config directory (if NextPVR runs in Docker,
   the host directory you mount as `/config` in the NextPVR container).

3. Build and start the portal:

   ```sh
   docker compose up -d --build
   ```

4. Set the portal password (stored hashed in the `portal-data` volume, 10 characters minimum):

   ```sh
   docker compose exec artwork-portal node server.js --set-password "a-long-password"
   ```

5. Open <http://127.0.0.1:8787>.

The portal listens on `127.0.0.1` by default. For access from other devices, put it behind an HTTPS
reverse proxy (Caddy, Nginx, Traefik, Cloudflare Tunnel…) or a VPN. Do not expose it directly to the
internet over plain HTTP.

### Optional: use your own domain

Running the portal at `http://127.0.0.1:8787` (or on your LAN) is enough. If you want to reach it
through your own domain name, keep the Node process bound to `127.0.0.1` and place an HTTPS reverse
proxy or tunnel in front of it. For example, with [Caddy](https://caddyserver.com/):

```caddyfile
art.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

Caddy obtains a trusted certificate automatically and forwards `X-Forwarded-Proto: https`, which
makes the portal mark its session cookie `Secure`. Point the DNS record for `art.example.com` at
your reverse proxy, or use a tunnel such as Cloudflare Tunnel. Never publish port 8787 directly.

`NPVR_PUBLIC_URL` is unrelated: it only sets the link to your NextPVR web UI, not the portal's own
address.

## Native install

```sh
git clone https://github.com/nolipro/npvr-artwork-portal.git
cd npvr-artwork-portal

export NPVR_CONFIG="/path/to/nextpvr/config"   # folder containing media/shows and thumbs

node server.js --set-password "a-long-password"
node server.js
```

Open <http://127.0.0.1:8787>. On Linux or Windows, install ImageMagick first
(`sudo apt install imagemagick`, `winget install ImageMagick.ImageMagick`, …).

To keep your settings in a file, copy `.env.example` to `.env` and run
`node --env-file=.env server.js` (Node 20.6+). The password can also be set while the server is
running: `node server.js --set-password "…"` takes effect immediately.

Use a service manager (systemd, launchd, Windows Task Scheduler) to start the server at boot.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `HOST` | `127.0.0.1` | HTTP listen address (`0.0.0.0` inside the Docker image). |
| `PORT` | `8787` | HTTP listen port. |
| `NPVR_CONFIG` | `/config` | Path, on the portal's machine/container, to the NextPVR config directory. |
| `NPVR_CONTAINER_SHOWS` | `/config/media/shows` | Path prefix written into `catalog.xml` (`<Poster>`, `<FanArt>`, `<Landscape>`, `<Banner>`), i.e. the path NextPVR itself uses. |
| `NPVR_PUBLIC_URL` | *(empty)* | Optional public URL of your NextPVR web UI. Enables the "Open NextPVR" / "Ouvrir NextPVR" buttons. |
| `PORTAL_LANG` | system locale, fallback `en` | Language (`fr` or `en`) for server logs and CLI messages. The web UI follows the user's browser/choice instead. |
| `PORTAL_DATA_DIR` | `./data` | Portal state: `auth.json` (password hash) and temporary uploads. |
| `PORTAL_CACHE_DIR` | `./cache` | Portal thumbnail cache. Safe to delete. |
| `MAX_UPLOAD_MB` | `25` | Maximum upload / URL import size in MB. |
| `BACKUP_KEEP` | `80` | Number of backup folders kept in `artwork-portal-backups/`. |
| `COOKIE_SECURE` | `0` | Set to `1` to always add the `Secure` flag to the session cookie. Automatically enabled when `X-Forwarded-Proto: https` is received. |

### NextPVR paths explained

- `NPVR_CONFIG` is where the portal reads and writes files: `<NPVR_CONFIG>/media/shows`,
  `<NPVR_CONFIG>/thumbs` and `<NPVR_CONFIG>/artwork-portal-backups`.
- `NPVR_CONTAINER_SHOWS` is the equivalent path **as NextPVR sees it**. It is used when writing
  entries in `catalog.xml`, e.g. `<Poster>/config/media/shows/My Show_12345678.jpg</Poster>`.
  With a standard NextPVR Docker setup (`/config` inside the container), keep the default
  `/config/media/shows`.
- When running NextPVR and the portal on the same host, you usually mount the same host directory
  at `/config` in both containers, so both paths stay aligned.

## Artwork guide

| Artwork | NextPVR element | File name | Ideal size | Ratio | Minimum |
|---|---|---|---|---|---|
| Poster | `Poster` | `<base>.jpg` | **680 × 1000 px** | 2:3 portrait | 500 × 750 px |
| Fanart | `FanArt` | `<base>.fanart.jpg` | **1920 × 1080 px** | 16:9 | 1280 × 720 px |
| Landscape | `Landscape` | `<base>.landscape.jpg` | **1920 × 1080 px** | 16:9 | 1280 × 720 px |
| Banner | `Banner` | `<base>.banner.jpg` | **758 × 140 px** | ~5.4:1 wide | — |

Images in other formats are still accepted, but NextPVR may crop or stretch them. The portal shows
these values on every artwork slot and flags existing images with an unusual aspect ratio.

## How it works

### Uploads and URL import

- **Upload**: drag & drop on an artwork slot, or use the button. Maximum 25 MB by default.
- **Import from URL**: the server downloads the image itself (http/https only, up to 5 redirects,
  25 s timeout, same size limit), checks the real format from the file signature, converts it to
  JPEG if needed, then runs the same pipeline as an upload.
- **Formats**: JPEG, PNG, WebP, GIF, HEIC. Non-JPEG images are converted to JPEG (quality 92).
- **Atomic writes**: the file is staged in `media/shows` as a temporary file and renamed into place.
- **catalog.xml**: if a valid catalog exists, the matching `Poster` / `FanArt` / `Landscape` /
  `Banner` entry is updated to `<NPVR_CONTAINER_SHOWS>/<file>`. If the catalog is missing, the image
  is still saved and the portal warns you; you can create a minimal catalog from the show panel.
  If the catalog is unreadable, it is left untouched and a warning is shown.
- **URL import caveat**: because the server fetches arbitrary http/https URLs, it can reach hosts on
  your local network (SSRF). The endpoint is protected by the admin session and CSRF checks, so
  only install this portal for people you trust with admin access.

### Backups

Before every modification (upload, URL import, delete, catalog repair/delete), the portal copies
the affected files into `<NPVR_CONFIG>/artwork-portal-backups/<timestamp>-<action>-<show>-<suffix>/`
with a `manifest.json` describing the operation. Only the last `BACKUP_KEEP` folders are kept.
Backups live inside the NextPVR config folder and are ignored by NextPVR.

### catalog.xml

- **Repair paths**: realigns `Poster` / `FanArt` / `Landscape` / `Banner` on existing files, adds
  missing entries and removes orphan local entries.
- **Create minimal catalog** (when missing): `<Catalog><Version>1.2</Version>` plus entries for the
  artwork files present. Existing title/description metadata is not created.
- **Delete**: removes the file after a backup so NextPVR regenerates it on next access.

### Security

- Password: scrypt hash + random salt in `data/auth.json` (mode `600`, never stored in clear).
- Session: HMAC-signed cookie, HttpOnly, SameSite=Lax, 30 days; changing the password keeps existing
  sessions until they expire (delete `data/auth.json` or change `sessionSecret` to revoke all).
- Login rate limit: 10 failed attempts per 10 minutes per client IP (uses `CF-Connecting-IP` or
  `X-Forwarded-For` when behind a reverse proxy).
- CSRF: every non-GET API call requires the `X-Portal-Action: 1` header and a matching `Origin` when
  present.
- The API is never reachable without a session except `/api/login`, `/api/logout`, `/api/me`.
- Put the portal behind HTTPS when accessed remotely, and keep `HOST=127.0.0.1` if a reverse proxy
  runs on the same machine.

## API

All endpoints except `/api/login`, `/api/logout` and `/api/me` require the session cookie.
`POST`/`PUT` endpoints also require the `X-Portal-Action: 1` header.
Error messages are returned in the request language: send `X-Portal-Lang: fr` or `en`
(falls back to `Accept-Language`, then `fr`).

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/login` | `{ "password": "…" }` → sets the session cookie. |
| `POST` | `/api/logout` | Clears the session cookie. |
| `GET` | `/api/me` | `{ authed, configured }`. |
| `GET` | `/api/status` | Library stats, paths, limits, backup stats (`?refresh=1` to rescan). |
| `GET` | `/api/shows` | Paginated list (`q`, `filter`, `sort`, `page`, `perPage`, `refresh`). |
| `GET` | `/api/show?base=…` | Artwork and catalog details for one show. |
| `GET` | `/api/art?base=…&kind=…` | Artwork image (`thumb=1` for a 480 px thumbnail). |
| `POST` | `/api/art?base=…&kind=…` | Upload an image (raw binary body). |
| `POST` | `/api/art/from-url` | `{ "base": "…", "kind": "…", "url": "https://…" }`. |
| `POST` | `/api/art/delete` | `{ "base": "…", "kind": "…" }`. |
| `POST` | `/api/catalog` | `{ "base": "…", "action": "fix" \| "create" \| "delete" }`. |
| `POST` | `/api/cache/clear` | Clears NextPVR `thumbs` and the portal thumbnail cache. |

`kind` is one of `poster`, `fanart`, `landscape`, `banner`.

## Development

```sh
npm test
```

The test suite uses the built-in Node.js test runner (no dependencies) and covers image signature
detection, XML catalog handling, auth, scan/catalog/backup logic, French/English dictionaries and
language selection, and an HTTP end-to-end test (including localized FR/EN responses).

```text
server.js            HTTP server, router, auth gate, static files
lib/util.js          image detection/conversion/thumbnails, XML helpers, atomic writes
lib/auth.js          scrypt password, signed session cookie, rate limit
lib/i18n.js          server-side FR/EN messages (logs, CLI, API errors)
lib/library.js       directory scan, search/filter, artwork/thumbnail serving, cache clearing
lib/mutations.js     upload, URL import, delete, catalog updates, backups
public/              bilingual FR/EN web UI (HTML/CSS/JS, no build step)
public/i18n.js       client-side FR/EN dictionaries, language switch and DOM binding
test/                unit and integration tests (node --test)
Dockerfile           Node 22 + ImageMagick image
compose.yaml         example Docker Compose stack
docs/screenshot.jpg  demo screenshot used in the README
```

## License

MIT — see [LICENSE](LICENSE).

## Support

If you find this project useful, you can support its development on
[Buy Me a Coffee](https://buymeacoffee.com/nolipro).
