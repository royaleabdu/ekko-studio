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
  `fork` = `royaleabdu/royale-bot` (push target; the GitHub repo was renamed from
  `ekko-studio` to `royale-bot` — old URL redirects). Pull from `fork`, never `origin`,
  unless deliberately cherry-picking an upstream commit.
- **Integration branch:** local `fork-main` tracks `fork/main`. Ship with
  `git push fork fork-main:main` (uses Git Credential Manager `royaleabdu`; user enters PAT).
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
- **`fix/event-loop-blocking` perf commits (b2e19fa92, cbcabdce4)** — CPU 100% +
  stuck initial load / opening any feature:
  - **Real root cause (found via CPU profile, NOT guessing):** the whole data layer
    is **synchronous `node:sqlite` `DatabaseSync`** (`infrastructure/database/index.ts`),
    so ANY slow query freezes the single-threaded loop (even static `index.html` GET
    hung 12–27s). The dominant hot spot was `resolveCatalogModel`
    (`modules/studio/services/models/model-metadata.ts`): its model-name fallback
    scanned **every provider's models on each call**, and `createCatalogModelMetadataEnricher`
    (`modules/hermes/services/models/metadata.ts`) calls it **once per model** →
    `GET /api/hermes/available-models` was **O(models × catalog)** over ~326 providers.
    Fix: per-catalog `WeakMap` index of the same rank-0/1/2 matches → fallback O(1),
    behavior unchanged. Test: `tests/server/model-metadata-resolve.test.ts`.
    **Confirmed on the NAS:** opening features now spikes CPU ~50% then drops to idle
    <10% within ~1s (was pegged ~100% of one core continuously).
  - Added indexes (idempotent, apply to existing DBs on startup) in `schemas.ts`:
    `sessions(is_pinned DESC,last_active DESC,id DESC)`, `sessions(studio_user_id)`,
    `sessions(source)`, `messages(session_id,timestamp DESC,id DESC)`,
    `session_usage(source,session_id)`.
  - Slowed write-lock/CPU timers: group-chat handoff dispatcher 1s→5s
    (`sockets/group-chat.ts`), person-presence 5s→10s (`sockets/person-presence.ts`).
  - **Do NOT** apply generic "use `npm run dev` / fix Vite proxy / nodemon
    transpileOnly" advice to the Docker deploy — the container runs the **production
    build** (`Dockerfile` ENTRYPOINT `start-studio-all.sh` → `node dist/server/index.js`).
    That advice is dev-mode only.

## CPU profiling a running container (reusable diagnostic — use this, don't guess)
`bin/start-studio-all.sh` uses `exec node …` so **node is PID 1** in the container.
Activate the inspector and sample 10s of self-time, all from the NAS:
```bash
# 1) write the profiler (Node 24 has global fetch + WebSocket)
sudo docker exec ekko-studio sh -lc 'cat > /tmp/prof.mjs <<"EOF"
const list = await (await fetch("http://127.0.0.1:9229/json/list")).json();
const t = list.find(x => x.webSocketDebuggerUrl);
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0; const p = new Map();
const send = (m, pr = {}) => new Promise(r => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: pr })) });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m.result); p.delete(m.id) } };
await new Promise(r => ws.onopen = r);
await send("Profiler.enable"); await send("Profiler.start");
await new Promise(r => setTimeout(r, 10000));
const { profile } = await send("Profiler.stop");
const self = new Map();
for (const n of profile.nodes) { const f = n.callFrame; const k = (f.functionName || "(anon)") + " @" + (f.url || "").split("/").pop() + ":" + f.lineNumber; self.set(k, (self.get(k) || 0) + (n.hitCount || 0)) }
console.log("TOP SELF-TIME FUNCTIONS (10s sample):");
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(String(v).padStart(6), k);
ws.close(); process.exit(0);
EOF
kill -s USR1 1; sleep 1; node /tmp/prof.mjs'
```
- Map minified names → source: build the server bundle locally
  (`node scripts/build-server.mjs` → `dist/server/index.js` + `.map`), then read the
  reported line (CDP `lineNumber` is 0-based → file line = +1) and grep the minified
  identifiers to see the original logic.
- Confirm the running image matches the pushed one:
  `docker image inspect royaleabdu/hermes-web-ui:latest --format '{{index .RepoDigests 0}}'`
  vs `docker inspect ekko-studio --format '{{.Image}}'` vs the `latest` `.Id`.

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
- Hermes history `loadAllSessions` (`modules/hermes/services/history/sessions-db.ts`)
  still full-scans the separate Hermes `state.db` per request with per-row message
  subqueries and a fresh sync connection each call — add indexes there if history is slow.
- `GET /api/studio/sessions/count` materializes all sessions (`limit 2147483647`) just
  to `.length`; replace with a real `COUNT(*)` (mind the JS-side profile/source filters).
- `getAvailable` (`modules/hermes/controllers/models.ts`) still does sync `readFileSync`
  + a 300-provider loop per request; now O(N) not O(N^2), but cache per profile if still hot.
- Convert `runNpmSync` (`update-runtime.ts`) from `execFileSync` → async `execFile`
  so update checks can stay on without blocking.
- Localize the LoginView 408 string into all 12 locales.