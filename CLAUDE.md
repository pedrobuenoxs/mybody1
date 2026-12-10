# MYBODY — guide for Claude and its agents

MYBODY is a longitudinal clinical record built by a physician for his own
patients. Each patient gets a 3D avatar whose organ systems are colored
green / yellow / red from the measurements the doctor enters (renal,
cardiovascular, respiratory, hepatic, neurological), plus wounds and pain
pinned to points on the skin and followed over time.

The UI, code identifiers and comments are in **Brazilian Portuguese**. Keep
them that way: the author reads and maintains this code. Docs for agents
(this file, `docs/`, `.claude/`) are in English.

## Where the project is right now

The app is being moved from a single file to a real stack, **in phases,
without ever breaking the running app**. Read `docs/MIGRATION-PLAN.md`
before starting any task; it says which phase is current and what "done"
means for each one.

| Layer | Legacy (today) | Target |
|---|---|---|
| Frontend | `apps/web/public/legacy/index.html`: 1.9 MB, vanilla JS, three.js r128 inlined, served at `/legacy/` | `apps/web`: Vite + React + TypeScript, React Three Fiber |
| Clinical logic | functions inside `index.html` | `packages/clinical`: pure TS, unit-tested against the legacy |
| Sync | **done (Phase 1)**: Worker (Hono) + D1, reached through `legacy/mybody-api.js`, a Firebase look-alike | same API, called from React |
| Auth | **done (Phase 1)**: Better Auth on the Worker, stored in D1 | same |
| Files | photos squeezed into Firestore (640 px, 700 KB cap) | R2 (later phase) |

`docs/LEGACY-MAP.md` is the line map of the legacy `index.html`. Use it rather than
reading the whole file. Lines 805–4436 and the long lines 803 / 4437 are
vendored three.js / GLTFLoader / base64 GLB: **never read them in full**.

## Non-negotiable rules

1. **Clinical correctness beats everything.** Every formula, cutoff and
   classification cites its source (guideline + year) in a code comment and
   in the UI, as the legacy already does. Do not change a cutoff, round
   differently, or "simplify" a score without the `clinical-logic` agent
   checking it against the primary source. A porting step that changes any
   clinical output is a bug.
2. **The app never diagnoses.** It says "the change meets criterion X" and
   shows the arithmetic ("ver a conta"). Keep that tone in any new text.
3. **No invented anatomy.** Organ positions come from Z-Anatomy /
   BodyParts3D, only rescaled (see `CREDITOS-ANATOMIA.md`). `anatomia.glb`
   is CC BY-SA 4.0: keep the attribution, and anything derived from it stays
   CC BY-SA.
4. **Patient data is health data (LGPD "dado sensível").** Never log it,
   never send it to third parties, never put real patient data in fixtures,
   tests, screenshots or commits. Every D1 query on patient tables filters by
   the authenticated owner, with no exceptions; see `docs/ARCHITECTURE.md`.
   D1 has no South American region, so data is stored outside Brazil. That
   is a known, accepted trade-off and must stay written down for the owner.
5. **Never lose a consultation.** The legacy is offline-first: localStorage
   is the source of truth and the server is a copy. Any sync change must
   keep "the device that is ahead wins" (see `syncPull` in the legacy) and
   must be tested for the close-the-tab-before-upload case.
6. **Parity before removal.** Legacy code is removed only after the
   replacement has a parity test or a written manual check in the PR.

## Layout (target)

```
apps/web/                 Vite + React SPA (served as Worker static assets)
apps/web/public/legacy/   the original app + GLBs, served at /legacy/
  mybody-api.js           Firebase look-alike that talks to /api
apps/api/                 Cloudflare Worker: Hono routes, Better Auth, D1
  src/db.ts               the ONLY place with patient SQL (owner-scoped)
  migrations/             D1 migrations, never edit an applied one
  test/                   isolation + sync tests (real local D1)
packages/clinical/        (Phase 2) pure TS clinical functions + parity tests
docs/                     architecture, migration plan, legacy map
LEIA-ME.md                plain-Portuguese guide for the author
.claude/agents/           specialist subagents (below)
```

Production: https://mybody.pedrobuenoxs.com (Worker `mybody`, D1 `mybody`,
region ENAM, owned by the fork's Cloudflare account).

## Commands

```
pnpm install
pnpm db:migrate:local  # once: create the local D1 tables
pnpm dev               # build web, then wrangler dev on :8787 (needs apps/api/.dev.vars)
pnpm test              # vitest in the Workers runtime
pnpm typecheck
pnpm db:migrate:remote # BEFORE a deploy that needs a new migration
pnpm deploy            # build + wrangler deploy to production
```

`apps/api/.dev.vars` (git-ignored) needs `BETTER_AUTH_SECRET=<any 32+ chars>`.
The production secret lives only in Cloudflare. Deploys and remote
migrations touch the doctor's real data: confirm with the user first.

The legacy app has no build: edit `apps/web/public/legacy/index.html`
directly, and bump `?v=` on the `mybody-api.js` script tag when you change
that file.

## Agent roster

Delegate to these when the task is squarely in their area. Each one has its
own file in `.claude/agents/`.

| Agent | Use it for |
|---|---|
| `threejs-specialist` | avatar, GLB loading, organ meshes, skin UV anchoring, shaders, R3F port, mobile performance |
| `clinical-logic` | any formula, cutoff, guideline, longitudinal finding; writing parity tests |
| `cloudflare-backend` | Worker, Hono routes, D1 schema and migrations, Better Auth, wrangler, deploy |
| `legacy-porter` | moving a slice of `index.html` into React/TS without changing behavior |
| `privacy-reviewer` | review of anything touching auth, patient data, sync, logging or third parties |

## Working conventions

- Small PRs, one slice each. Commit messages describe the user-visible
  change (the author's style: "versao 41: analise longitudinal...").
- `upstream` is the author's repo (glaubercbjunior-jpg/mybody1); `origin`
  is the fork. Do not push to `upstream`.
- Bump `ASSET_V` in the legacy whenever a GLB changes; mobile caches them
  hard (see commit "versao 39").
- Test on a phone-sized viewport: the doctor uses this at the bedside.
