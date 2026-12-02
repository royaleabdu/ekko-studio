---
name: royale-bot
description: Local project knowledge for the royale-bot fork (formerly ekko-studio / Ekko Studio). Use for any work in this repo: architecture, the security/event-loop fixes already applied, Docker build+push to royaleabdu, the CRLF gotcha, git remote/credential policy, and the rebrand checklist. Prevents re-doing solved work.
---

# royale-bot — Local Project Skill

This repo is a **private fork** of `EKKO/learnAI/ekko-studio` (a local-first AI
workspace: Vue 3 client + Koa server + Electron desktop + ESP32 MCU). The fork is
being rebranded to **royale-bot** and is published to Docker Hub as
`royaleabdu/hermes-web-ui`. It is **not** contributed upstream.

## Ground rules (learned the hard way)
- **No upstream PRs.** `origin` = `EKKO/learnAI/ekko-studio` (read-only reference).
  `fork` = `royaleabdu/ekko-studio` (push target). Pull from `fork`, never `origin`,
  unless deliberately cherry-picking an upstream commit.
- **Never put tokens in chat.** GitHub PAT (scope `repo`) for git; Docker Hub PAT
  (Read & Write) for `docker push`. Credentials live in Git Credential Manager /
  `docker login`.
- **Read-only by default.** Only write when the user explicitly asks.

## Architecture (short)
- `packages/client/src` — Vue 3 + Pinia (hash router, `main.ts` mounts after
  `i18nReady` + `router.isReady()`; boot splash `.boot-fallback` in `index.html`).
- `packages/server/src` — Koa. `bootstrap/http.ts` (startup), `bootstrap/routes.ts`
  (public routes → auth middleware → protected routes), `modules/{studio,hermes,ekko,coding-agents}`.
- `packages/ekko-agent` — Ekko runtime. `packages/desktop` — Electron. `packages/mcu` — firmware.
- Auth: HMAC-SHA256 JWT + `timingSafeEqual` (`modules/studio/middleware/auth.ts`);
  server token in `<appHome>/.token` (also the JWT signing secret).
- State: `HERMES_WEB_UI_HOME` (default `~/.hermes-web-ui`). Docker: `HERMES_HOME=/home/agent/.hermes`.

## Fixes already applied (do NOT redo)
Branches merged into `fork/main`:
- **`fix/audit-remediation` (de0e519d5)** — security audit:
  - C1: `/api/studio/files/download` now super_admin-only (non-share) + path
    containment (`isRealPathWithin`) + rejects `.env`/`auth.json`/`.token` (case-insensitive).
  - M1 upload byte/part caps; M2 MCU info leak + wildcard CORS; M4 prod WS origin;
    M6 global Koa error middleware + thresholded unhandledRejection; client M9/M11/M12;
    CI SHA-pin + persist-credentials:false + docker perms; Docker H5 digest guard + JWT 7d;
    `npm audit fix` (critical cross-spawn, high engine.io/follow-redirects).
  - Tests: `tests/server/{file-path-containment,download-access-control,shutdown-handler}.test.ts`.
- **`fix/event-loop-blocking` (7d574c945)** — Docker stuck-on-spinning-logo:
  - Root cause: periodic (60s) agent/plugin update checks shell out to npm/CLIs;
    the synchronous subprocess stalls the single-threaded event loop (~60s in a
    container), freezing all HTTP. (Confirmed via `Update available` + `write EPIPE`
    in logs and intermittent curl timeouts.)
  - Fix: `updateChecksDisabled()` (default off in Docker; override
    `HERMES_WEB_UI_DISABLE_UPDATE_CHECKS=0`); guard in `plugins/host.ts` +
    `coding-agents/update-manager.ts`; client bootstrap timeouts + LoginView retry race.
- **CRLF fix** — `env: 'bash\r': No such file or directory`:
  - `.gitattributes` (`*.sh eol=lf`), `bin/start-studio-all.sh` → LF, Dockerfile
    normalizes `*.sh` to LF + `chmod +x`. **Any new shell script must be LF.**

## Docker build + push (the working flow)
```bash
# on the Windows dev box, in the repo root, on the branch to ship:
docker build -t royaleabdu/hermes-web-ui:latest .
docker login -u royaleabdu        # Docker Hub PAT (Read & Write)
docker push royaleabdu/hermes-web-ui:latest
```
On the Synology NAS:
```yaml
image: royaleabdu/hermes-web-ui:latest   # or pin @sha256:<digest>
```
```bash
sudo docker compose pull && sudo docker compose up -d
sudo docker compose logs --tail 50
```
- Building the full image is heavy (apt + Node + `npm ci` + `npm run build`); if the
  NAS can't build, build on the PC and push (above), then pull on the NAS.
- `latest` is mutable — pin `@sha256:` for reproducible deploys.

## Environment / commands
- Node 24, `npm.cmd` (PowerShell blocks `npm.ps1`). `node_modules` may be absent → `npm ci --ignore-scripts`.
- Verify: `.\node_modules\.bin\tsc.cmd --noEmit -p packages\server\tsconfig.json`,
  `.\node_modules\.bin\vue-tsc.cmd -b`, `.\node_modules\.bin\vitest.cmd run <file>`.
- The PowerShell `NativeCommandError` on git/docker is just stderr noise; check the exit code.

## Rebrand to royale-bot
See `docs/royale-bot/PRD.md` and `docs/royale-bot/rename-checklist.md`. Do the
rebrand on its own branch; keep the `HERMES_*` env var names for compatibility
unless the checklist says otherwise (renaming env vars breaks existing volumes/configs).

## Open questions / follow-ups
- Convert `runNpmSync` (`update-runtime.ts`) from `execFileSync` → async `execFile`
  so update checks can stay on without blocking.
- Localize the LoginView 408 string into all 12 locales.
- Sync the rebrand with the `fix/*` branches (rebase/merge carefully).