# Migration plan

Status markers: `[ ]` todo, `[~]` in progress, `[x]` done.

## Phase 0: agent setup  `[x]`
- CLAUDE.md, docs, specialist agents.

## Phase 1: legacy runs on Cloudflare  `[ ]`
Goal: the current app, unchanged for the doctor, served by our Worker with
Firebase replaced by D1 + Better Auth.

- [ ] pnpm workspace: `apps/api`, `apps/web`, `packages/clinical`, `legacy/`
- [ ] move `index.html`, GLBs, `corpos/`, `rosto.jpg` to `legacy/`
- [ ] Worker: Hono, static assets, `/api/health`
- [ ] D1 migrations: Better Auth tables, `pacientes`, `dados`
- [ ] Better Auth: email/password, sign-up closed except via an admin flag
- [ ] `/api/sync` endpoints (see ARCHITECTURE.md)
- [ ] legacy: replace the Firebase block (`fbStart`, `syncPush`, `syncPull`,
      `syncDropPatient`, `lgSubmit`, `doLogout`, `diag*`) with a small
      `fetch` adapter keeping the same function names and semantics
- [ ] remove the Firebase SDK script tags
- [ ] isolation test (doctor A / doctor B)
- [ ] deploy; doctor imports his "Backup de tudo" JSON to seed D1

Done when: login, multiple patients, editing, reload, a second device and
the restore from backup all work on the deployed URL.

## Phase 2: clinical logic as a tested package  `[ ]`
- [ ] `packages/clinical`: port 7901–8409 and 5429–5566 to TS, one
      function per file group, with the same names in Portuguese
- [ ] parity tests: run the legacy functions (extracted by a script from
      `legacy/index.html` into a sandbox) and the TS versions over the same
      input grid; outputs must be equal
- [ ] reference-value tests from the primary sources (CKD-EPI, MELD 3.0…)
- [ ] 2b: `medidas` table, server-side longitudinal queries

## Phase 3: React app  `[ ]`
Screen by screen, each behind a route, legacy still at `/legacy`:
- [ ] login + patient list
- [ ] profile, conditions/meds, history
- [ ] system sheets using `packages/clinical`
- [ ] avatar in React Three Fiber (load the same GLBs, same transforms)
- [ ] wounds/pain with UV anchoring; photos to R2
- [ ] cycle, mood (decide with the author whether these stay)
- [ ] PWA/offline (service worker), then retire `/legacy`

## Open questions for the author
- Keep mood / weather / menstrual cycle (personal-app leftovers) in a
  doctor-facing record?
- The BMI + keyword cardiovascular "risk": replace with a validated score
  (PREVENT / SCORE2) or remove?
- Firestore rules file (`regras-firestore.txt`) was never committed; moot
  after Phase 1 but worth knowing what was deployed.
