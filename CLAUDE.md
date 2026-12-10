# MYBODY — guide for Claude and its agents

MYBODY is a longitudinal health record shared between a patient and their
doctors. Each patient gets a 3D avatar whose organ systems are colored
green / yellow / red from the measurements entered (renal, cardiovascular,
respiratory, hepatic, neurological), plus wounds and pain pinned to points
on the skin and followed over time. The patient uses the app and shares
daily data; the doctors are the only ones who record exams, medications and
consultations. **Read `docs/PRODUCT.md` first: it is the current direction.**

The UI, code identifiers and comments are in **Brazilian Portuguese**. Keep
them that way: the author reads this code. Docs for agents (this file,
`docs/`, `.claude/`) are in English. The author is a physician, not a
developer: prefer the simplest thing that works, and few moving parts.

## Where the project is

| Area | State |
|---|---|
| Accounts | **live**: patient / doctor sign-up, doctor code, passwordless login (6-digit code by email), doctor invites patient by email (Resend), the patient's accept creates the link (`apps/api/src/contas.ts`, `apps/web/src/telas/`) |
| Patient chart | **live in React** at `/ficha/:id` (`apps/web/src/ficha/`), tabs per role, saved per key to D1 in the legacy shapes (`apps/api/src/prontuario.ts`); doctor opens a chart by name only; an email invite lets the patient claim it |
| Avatar | **live** (`apps/web/src/avatar/`, R3F, GLBs at `/3d/v1/`): patient home and the chart's Corpo tab (system sheets, wounds/pain on the skin) |
| Exam attachments | **live**: PDF/photo in R2 `mybody-arquivos` at `<chart>/<key>`, doctor writes, both read (`apps/api/src/prontuario.ts`) |
| Clinical calculations | **ported** to `packages/clinical` with parity tests against the legacy (calculators, system modules, longitudinal, wounds, pain, BMI) |

`legacy/` is the original single-file app (1.9 MB `index.html`, vanilla JS,
three.js r128) and its 3D assets. It is no longer served: every screen was
ported to React. It stays as the reference (parity tests load it) and the
source of the 3D files. `docs/LEGACY-MAP.md` is its line map: use it instead of reading
the file. Lines 798–4437 are vendored three.js / GLTFLoader / base64 GLB:
**never read them**.

## Non-negotiable rules

1. **Clinical correctness beats everything.** Every formula, cutoff and
   classification cites its source (guideline + year) in a code comment and
   in the UI, as the legacy does. Do not change a cutoff, round differently,
   or "simplify" a score without the `clinical-logic` agent checking it
   against the primary source. A port that changes a clinical output is a bug.
2. **The app never diagnoses.** It says "the change meets criterion X" and
   shows the arithmetic. Keep that tone in new text.
3. **No invented anatomy.** Organ positions come from Z-Anatomy /
   BodyParts3D, only rescaled (see `CREDITOS-ANATOMIA.md`). `anatomia.glb`
   is CC BY-SA 4.0: keep the attribution (it is on `/privacidade`).
4. **Patient data is health data (LGPD "dado sensível").** Never log it,
   never send it to third parties, never put real patient data in fixtures,
   tests, screenshots or commits. **A doctor reaches a patient's data only
   through a vinculo to the chart (he opened it, or the patient linked him); a patient account's chart gets a new doctor only by the patient's action. The user id always comes from the session.**
   See `docs/ARCHITECTURE.md`. D1 is outside Brazil; the privacy page says so.
5. **Patients see, doctors write** the clinical record (exams, medications,
   consultations). Patients write their own daily data and vitals.
6. **Normal app conventions.** No diagnostics screens, declaration
   checkboxes or long notice pages from the legacy; short Portuguese error
   messages, a privacy-policy link.

## Layout

```
apps/web/            Vite + React SPA (login, patient and doctor screens)
  src/api.ts         every call to the Worker + Portuguese error messages
  src/telas/         screens (login, home, invite, privacy)
  src/ficha/         the patient chart: FichaContexto (load/save), tabs in telas/
  src/avatar/        R3F avatar
  scripts/avatar3d.mjs  build: copies the GLBs from legacy/ to /3d/v1/
packages/clinical/   every clinical rule, parity-tested against legacy/
apps/api/            Cloudflare Worker: Hono, Better Auth, D1
  src/index.ts       routes, session and role guards, HTTPS redirect
  src/contas.ts      accounts, doctor codes, links, invites (all their SQL)
  src/prontuario.ts  the clinical record: all its SQL, behind acesso()
  src/email.ts       Resend; the only third party: email, code / invite link, names
  migrations/        D1 migrations, never edit an applied one
  test/              vitest in the Workers runtime with a real local D1
legacy/              original app + GLBs, NOT served, reference for porting
docs/                PRODUCT, ARCHITECTURE, MIGRATION-PLAN, LEGACY-MAP
LEIA-ME.md           plain-Portuguese guide for the author
.claude/agents/      specialist subagents (below)
```

Production: https://mybody.pedrobuenoxs.com (Worker `mybody`, D1 `mybody`,
region ENAM, on the fork owner's Cloudflare account).

## Commands

```
pnpm install
pnpm db:migrate:local  # create / update the local D1 tables
pnpm dev               # build web, then wrangler dev on :8787 (needs apps/api/.dev.vars)
pnpm test              # API tests
pnpm typecheck
pnpm db:migrate:remote # manual only; CI applies migrations itself
pnpm run deploy            # manual fallback: tests + typecheck + build + wrangler deploy
```

Normal deploys go through GitHub Actions on `origin`:
`.github/workflows/ci.yml` tests every push and PR;
`.github/workflows/deploy.yml` runs on push to `main`, waits for the
owner's approval in the `production` environment, applies new D1 migrations,
then `wrangler deploy`. Its Cloudflare token and account id are secrets of
that environment. Merging to `main` is the deploy request.

`apps/api/.dev.vars` (git-ignored) needs `BETTER_AUTH_SECRET=<any 32+ chars>`
and `EMAIL_MODO=terminal` (emails are printed by `wrangler dev`).
Production secrets: `BETTER_AUTH_SECRET`, `RESEND_API_KEY`.
The production secret lives only in Cloudflare. Deploys and remote
migrations touch real data: confirm with the user first.

## Agent roster

| Agent | Use it for |
|---|---|
| `threejs-specialist` | avatar, GLB loading, organ meshes, skin UV anchoring, shaders, R3F port, mobile performance |
| `clinical-logic` | any formula, cutoff, guideline, longitudinal finding; parity tests |
| `cloudflare-backend` | Worker, Hono routes, D1 schema and migrations, Better Auth, wrangler, deploy |
| `legacy-porter` | moving a slice of `legacy/index.html` into React/TS without changing behavior |
| `privacy-reviewer` | **before every deploy** that touches auth, links, patient data, logging or third parties |

## Working conventions

- Small commits, one slice each; messages describe the user-visible change
  in Portuguese.
- `upstream` is the author's repo (glaubercbjunior-jpg/mybody1); `origin`
  is the fork. Do not push to `upstream`.
- When a GLB changes, change its file name or a version query: mobile caches
  3D files hard (legacy commit "versao 39").
- Test on a phone-sized viewport (390×844).
