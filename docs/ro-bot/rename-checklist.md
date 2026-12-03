# Rename checklist — ekko-studio / Ekko Studio → **royale-bot**

Run on branch `rebrand/royale-bot` (from `fork/main`). Work top-to-bottom; commit per phase.
Use ripgrep to find leftovers. **Do NOT rename `HERMES_*` env vars** (breaks volumes/configs) —
only change display strings. Keep an attribution line in LICENSE (BSL-1.1).

Find remaining occurrences:
```bash
rg -n "Ekko Studio|ekko-studio|EKKO|Hermes Studio|Hermes Web UI" -g '!package-lock.json'
rg -n "hermes-web-ui" -g '!package-lock.json'
```

## Phase 1 — Logo & icon assets
- [ ] `packages/client/public/logo.png` — replace with royale-bot logo (keep `logo-original.png` as backup or remove).
- [ ] `packages/client/public/favicon.ico`, `apple-touch-icon`, `manifest.webmanifest` icons (`icon-*.png`).
- [ ] `packages/client/index.html` — `<link rel="icon">`, `apple-touch-icon`, `<title>Ekko Studio</title>` → `royale-bot`.
- [ ] Desktop icons: `packages/desktop/build/**` (icon.icns / icon.ico / icon.png), `packages/desktop/*.png`.
- [ ] README badges/screenshots that show the logo.

## Phase 2 — UI strings & metadata
- [ ] `packages/client/src/i18n/locales/*.ts` (12 files) — `app.title`, `login.title`, `login.description`, about/version strings.
- [ ] `packages/client/public/manifest.webmanifest` — `name`, `short_name`, `description`.
- [ ] `packages/client/index.html` — `apple-mobile-web-app-title`, meta description.
- [ ] Any `document.title` / `useTitle` defaults in `packages/client/src`.

## Phase 3 — Package identity (decide: rename vs keep for update-compat)
> Recommendation: keep the **npm package name** `hermes-web-ui`/`ekko-studio` for the
> auto-update flow, and change only `description`/display. If you DO rename packages, you
> must also update `scripts/pack-npm-releases.mjs`, `publish-npm-releases.mjs`, and the
> update checker that reads the running package name.
- [ ] `package.json` — `name`, `description`, `keywords`, `bin` aliases (`ekko-studio*`, `hermes-web-ui*`).
- [ ] `package-lock.json` — regenerate after `package.json` change (`npm ci` then commit lock).
- [ ] `packages/*/package.json` — `name`, `description`, `bin` (client/server/desktop/ekko-agent/plugin-sdk/shared/skills).
- [ ] `bin/*.mjs` — CLI help text, `serverName` defaults (`ekko-studio-plugins`), MCP tool names.
- [ ] `packages/plugin-sdk` — `@ekko-studio/plugin-sdk` scope (renaming scope is breaking; likely keep).

## Phase 4 — Docs & legal
- [ ] `README.md`, `README_zh.md` — title, description, links, screenshots.
- [ ] `ARCHITECTURE.md`, `DEVELOPMENT.md`, `AGENTS.md` — brand mentions.
- [ ] `LICENSE` — keep EKKOLearnAI attribution (BSL-1.1); add "royale-bot (fork)" note.
- [ ] `.github/ISSUE_TEMPLATE/*` — "Ekko Studio Version".
- [ ] `docs/**` — brand mentions (except this folder's intentional references).

## Phase 5 — Docker / deploy
- [ ] `Dockerfile` — any brand in comments/labels; keep `HERMES_*` ENV.
- [ ] `docker-compose.yml` — `container_name`, image default, `HERMES_*` (keep).
- [ ] Docker Hub repo: decide `royaleabdu/hermes-web-ui` (keep, update-compat) vs `royaleabdu/royale-bot`.
- [ ] Update the deploy doc / NAS compose to the chosen image.

## Phase 6 — Desktop (Electron)
- [ ] `packages/desktop/package.json` — `name`, `productName`, `appId`, `build.*` metadata.
- [ ] `packages/desktop/electron-builder.*` / `forge.config.*` — appId, productName, publish repo.
- [ ] Window title / about dialog strings in `packages/desktop/src`.
- [ ] Updater manifests (`latest.yml`, `latest-arm64.yml`) — repoint or disable auto-update (old repo).

## Phase 7 — MCU (optional, low priority)
- [ ] `packages/mcu/**` — any display name / USB product string (only if user-facing).

## Phase 8 — Verify
- [ ] `npm run build` (server `tsc` + client `vue-tsc`).
- [ ] `rg` for leftover "Ekko"/"Hermes Studio" (excluding `HERMES_*` env + LICENSE attribution).
- [ ] Docker build + run; login; no `bash\r`; no freeze.
- [ ] Merge to `fork/main`; rebuild image; push; redeploy on NAS.

## Explicitly KEEP (do not rename)
- All `HERMES_*` / `HERMES_WEB_UI_*` environment variables (config/volume compatibility).
- `~/.hermes-web-ui` data dir and Docker volume paths (existing data).
- LICENSE attribution to EKKOLearnAI (BSL-1.1 requirement).
- npm package names if you want the built-in update flow to keep working.