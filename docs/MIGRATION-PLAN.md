# Migration plan

Status markers: `[ ]` todo, `[~]` in progress, `[x]` done.

## Phase 0: agent setup  `[x]`
- CLAUDE.md, docs, specialist agents.

## Phase 1: legacy runs on Cloudflare  `[x]` (2026-12-09, superseded by 1b)
Goal: the current app, unchanged for the doctor, served by our Worker with
Firebase replaced by D1 + Better Auth.

- [x] pnpm workspace: `apps/api`, `apps/web`
- [x] legacy moved to `apps/web/public/legacy/`, served at `/legacy/`
- [x] Worker: Hono, static assets, `/api/saude`
- [x] D1 migration `0001_inicio.sql`: Better Auth tables, `registro`, `paciente`
- [x] Better Auth: email/password, sign-up closed after the first account
- [x] `/api/dados/*` endpoints (see ARCHITECTURE.md)
- [x] legacy: Firebase SDK replaced by `mybody-api.js` (Firebase look-alike);
      retry on failure / on reconnect; re-push when the device is ahead
- [x] privacy notice updated (Cloudflare, outside Brazil)
- [x] isolation test (doctor A / doctor B), 6 tests passing
- [x] browser check: sign-up, new patient, wiped device, log back in, closed sign-up
- [x] deployed to https://mybody.pedrobuenoxs.com
- [ ] doctor creates his account (first account becomes the owner)
- [ ] bring his existing patients over from Firebase (see below)

Done when: login, multiple patients, editing, reload, a second device and
the restore from backup all work on the deployed URL.

## Phase 1b: patient and doctor accounts  `[x]`
See `docs/PRODUCT.md`. Sign-up as patient or doctor, doctor code, doctor
invites patient by email (Resend; the link is created only by the patient's
accept), patient links by code, passwordless login by emailed code, rate
limits, React login screens. The legacy app is no longer served (2026-12-10):
it lives in `legacy/` as the reference for porting, and its D1 tables were
dropped (`0003_sem_prontuario_antigo.sql`).

## Phase 1c: the chart, with the legacy clinical view  `[x]` (2026-12-10)
- [x] chart (`paciente`) independent of accounts; doctor opens one by name
- [x] legacy clinical view embedded at `/prontuario/?p=`, saving to D1 per key
- [x] email invite lets the patient claim a doctor-opened chart
- [x] patient sees their chart; writes only daily data (server filter)

## Next: the patient's record in the new app  `[ ]`
- [ ] per-key data → real tables (exams, meds, consultations, measurements)
      so doctor-only writes are enforced per record, not per key
- [x] patient home: avatar (R3F) colored by their own systems
- [ ] doctor: open a patient, record exams / medications / consultations
- [ ] patient: daily data and vital signs; later smartwatch import
- [ ] merging two charts of the same person (today: no automatic merge)
- [x] exam attachments (PDF/photo) to R2
- [ ] wound photos to R2 (D1 caps a value at ~2 MB)

## Phase 2: clinical logic as a tested package  `[~]`
- [x] `packages/clinical`: port 7901–8409 and 5429–5566 to TS, one
      function per file group, with the same names in Portuguese
- [x] parity tests: run the legacy functions (extracted by a script from
      `legacy/index.html` into a sandbox) and the TS versions over the same
      input grid; outputs must be equal
- [x] reference-value tests from the primary sources (CKD-EPI, MELD 3.0…)
- [ ] 2b: `medidas` table, server-side longitudinal queries

## Phase 3: React app  `[x]` (2026-12-11)
Screen by screen, each behind a route, replacing the embedded legacy view:
- [x] login + patient list
- [x] profile, conditions/meds, history (Cadastro, Dados, Doenças e remédios, Exames)
- [x] system sheets using `packages/clinical`
- [x] avatar in React Three Fiber (load the same GLBs, same transforms);
      babies/children shown full size (the legacy shrank them by a bug)
- [x] wounds/pain with UV anchoring (photos still in the D1 key: move to R2)
- [x] cycle, mood (Diário; decide with the author whether these stay)
- [x] retire the embedded `/prontuario/`, `ponte.js` and the build patches
- [ ] PWA/offline (service worker)

## Phase 1.5: small but important  `[ ]`
- [ ] import the doctor's existing Firebase data (one-off script: read his
      Firestore with his login, write to D1 through the API)
- [x] D1 backup: Time Travel (automatic, 30 days; restore steps in LEIA-ME.md)
- [ ] weekly D1 export to R2, and a copy of the R2 attachments (deleted files are gone today)
- [ ] diagnostics screen still talks about Firebase/GitHub Pages: rewrite for the new server

## Open questions for the author
- Keep mood / weather / menstrual cycle (personal-app leftovers) in a
  doctor-facing record?
- The BMI + keyword cardiovascular "risk": replace with a validated score
  (PREVENT / SCORE2) or remove?
- Firestore rules file (`regras-firestore.txt`) was never committed; moot
  after Phase 1 but worth knowing what was deployed.
- Supabase plan dropped in favor of D1 (simpler, one vendor). Data now
  lives outside Brazil; confirm the author is fine with that under LGPD.
