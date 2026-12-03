# PRD — Rebrand fork to **royale-bot**

Status: Draft · Owner: royaleabdu · Applies to: this fork only (no upstream)

## 1. Problem
The fork is currently branded **Ekko Studio / ekko-studio / hermes-web-ui** (upstream
EKKO/learnAI). The user wants a distinct identity, **royale-bot**, for a private,
self-hosted deployment (Synology NAS + Docker Hub `royaleabdu/hermes-web-ui`). Keeping
the upstream name causes confusion and ties the product to a brand the user does not
control.

## 2. Goal
Rebrand user-visible and package identity to **royale-bot** while keeping the app fully
functional (no regressions in auth, file access, chat, Docker, desktop, MCU). The rebrand
must be a clean, reviewable branch that can coexist with the already-merged
security/event-loop fixes.

## 3. Non-goals (this pass)
- No upstream contribution.
- No rename of the `HERMES_*` environment variables (would break existing Docker volumes
  and user configs). Env vars stay for backward compatibility; only *display* names change.
- No change to runtime behavior or the data schema.

## 4. Target users
- The repo owner (single operator) running royale-bot on a Synology NAS via Docker.
- Future self / maintainers of the fork.

## 5. Must-have (scope of the rebrand)
1. **Name**: "Ekko Studio" → "royale-bot" everywhere user-facing.
2. **Logo**: replace `packages/client/public/logo.png` (+ `logo-original.png`), favicon,
   apple-touch-icon, manifest icons, desktop icons.
3. **Package identity**: root `package.json` name + `bin` aliases; `packages/*/package.json`
   names; lockfile name.
4. **Docs**: README, ARCHITECTURE, DEVELOPMENT, AGENTS, LICENSE (trademark/attribution),
   issue templates.
5. **UI strings**: i18n locale files (title, login, about), `index.html` `<title>`,
   manifest `name`/`short_name`.
6. **Docker**: image name `royaleabdu/hermes-web-ui` (keep) or `royaleabdu/royale-bot`
   (decide); compose `container_name`.
7. **Desktop**: Electron `productName`, appId, window title, updater manifests.

## 6. Acceptance criteria
- `npm run build` passes (server `tsc` + client `vue-tsc`).
- App runs in Docker; login works; no `bash\r`; no event-loop freeze.
- No remaining user-visible "Ekko"/"Hermes Studio" strings (grep clean, excluding
  `HERMES_*` env vars and attribution in LICENSE).
- Logo/icon assets replaced and referenced correctly.
- Rebrand branch merged to `fork/main`; image rebuilt & pushed.

## 7. Risks / open questions
- **Trademark/attribution**: LICENSE references EKKOLearnAI. Changing the name may
  require keeping attribution per BSL-1.1. **Decision needed** (keep an attribution line).
- Renaming npm package names breaks the `prepare`/publish scripts and update flow —
  decide whether to keep `hermes-web-ui` package name (for update compatibility) and only
  change display name.
- Desktop auto-update manifests reference the old repo — must be repointed or disabled.

## 8. Rollout
1. Branch `rebrand/royale-bot` from `fork/main`.
2. Work through `rename-checklist.md` in phases (assets → strings → packages → docs → desktop).
3. Build + test + Docker smoke.
4. Merge to `fork/main`, rebuild image, push, redeploy on NAS.