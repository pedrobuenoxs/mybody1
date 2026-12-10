# Architecture

```
 phone browser                                Cloudflare (one Worker)
 ┌──────────────────────────────┐            ┌────────────────────────────────┐
 │ React SPA (apps/web)         │  /api/*    │ Hono (apps/api/src/index.ts)   │
 │  login, patient / doctor     │ ─────────► │  /api/auth/*   Better Auth     │
 │  screens                     │            │  /api/eu, /api/meus-*,         │
 │                              │ ◄───────── │  /api/medicos, /api/convites   │
 └──────────────────────────────┘            │  everything else: SPA assets   │
                                             │  D1 "mybody" (region ENAM)     │
                                             └────────────────────────────────┘
```

One Worker serves the API and the SPA, so there is one origin, no CORS, and
same-origin session cookies. `run_worker_first: true` so every request goes
through the HTTPS redirect and HSTS header first.

## Why these choices

- **Vite SPA, not Next.js**: the app is client-side (WebGL avatar, forms).
  SSR adds weight with little gain.
- **Hono**: small, Workers-native; Better Auth mounts as one handler.
- **D1**: SQLite bound to the Worker; nothing else to run. Chosen over the
  author's Supabase plan for one vendor and fewer moving parts. Trade-off:
  **no South American region** (the DB is in ENAM); the privacy page says
  the data is outside Brazil.
- **Better Auth**, passwordless: the user types their email, gets a
  6-digit code (`emailOTP` plugin: 10 min, 3 tries, stored hashed) and
  types it in the app. A code rather than a magic link because a link opens
  in the browser, not in the app installed on the phone's home screen. The
  account is created on the first correct code when the request carries a
  name and role (Criar conta, invite page); the "Entrar" screen sends no
  name, and the create hook refuses (`SEM_CONTA`), so it never creates
  accounts. Every account is therefore email-verified by construction.
- **Resend** sends the app's emails (`src/email.ts`): login codes and
  doctor invites. It is a third party that receives the recipient's email,
  the code or link and, for an invite, the patient's and doctor's names
  (which reveals that relationship): never recorded health data. Click and
  open tracking must stay OFF in Resend (it would store invite links). The
  API key is the Worker secret `RESEND_API_KEY`; the sender is
  `vars.EMAIL_DE` in `wrangler.jsonc` (domain verified in Resend). Without
  the key, tests keep emails in memory (`EMAIL_MODO=teste`) and local dev
  prints them in the terminal (`EMAIL_MODO=terminal` in `.dev.vars`).
- **Rate limits** (`wrangler.jsonc` ratelimits): `LIMITE`, 30 / minute
  per IP, on public routes (doctor code lookup, invites), sign-in and code
  routes, and adding a doctor by code; `LIMITE_EMAIL`, 5 / minute per
  recipient for login codes and per doctor for invites. Plus at most 30
  invites per doctor per day, and no re-send of the same invite within 5
  minutes (`contas.ts`). This keeps our domain from becoming a spam channel.

## Data model (D1)

Migrations live in `apps/api/migrations/`; never edit an applied one.

- `user`, `session`, `account`, `verification`: Better Auth. `user.papel`
  is `paciente` (default) or `medico`.
- `medico(user_id, codigo)`: the doctor's public 6-character code.
- `paciente(id, nome, user_id, criado_por, criado_em)`: the chart. Exists
  without an account (`user_id` NULL) when a doctor opens it by name; a
  patient account has at most one chart (`user_id` UNIQUE), created on
  first use.
- `prontuario(paciente_id, chave, valor, atualizado, por)`: the clinical
  record, one row per key of the legacy app (`mybody_profile`,
  `mybody_systems_v1`, ...; the list is `CHAVES` in `src/prontuario.ts`),
  value is the JSON text the legacy app writes. Max ~1.9 MB per value
  (D1 limit): too many wound photos are refused with 413 until photos move
  to R2.
- R2 bucket `mybody-arquivos` (binding `ARQUIVOS`): exam attachments at
  `<paciente_id>/exam_<ms>`, PDF or image only, 15 MB each, through
  `/api/prontuario/:id/arquivos/:chave` behind `acesso()` (doctor writes,
  doctor and patient read; no overwrite, 409; 300 files per chart; 30
  uploads a minute). Served `no-store`, `nosniff` and with a `sandbox` CSP.
  Nobody deletes a file directly: when a doctor saves `mybody_exams_v1`,
  the server sweeps the chart's files that no exam cites and that are over
  an hour old (`varreArquivos`), so a failed save never loses a file.
  Deleting a chart (or dropping an empty one on invite accept) deletes its
  prefix. **Deleting an account by request**: delete the chart rows and
  call `apagaArquivos` too, or its files stay in R2. Bucket in ENAM, no
  public URL.
- `vinculo(medico_id, paciente_id → paciente.id, origem, criado_em)`: who
  follows which chart. **A doctor may see a chart only while a vinculo
  exists.** `origem`: `criou` (the doctor opened it), `codigo` (the
  patient typed the doctor's code), `convite` (the patient accepted).
- `convite(id, medico_id, paciente_id, email, nome, token_hash, criado_em,
  expira, usado_em)`: a doctor's invite for that email to claim the chart.
  It grants nothing by itself. Only the SHA-256 of the token is stored;
  14-day expiry; single use; one pending invite per chart; re-sending swaps
  the token (the old link dies). The token travels in the URL fragment
  (`/convite#TOKEN`, never sent to the server on page load) and then in
  POST bodies; `Referrer-Policy: no-referrer` on all responses.

On the invite page the patient logs in (or creates the account) with a
code sent to the invite's email, then accepts. Accepting (`aceita` in
`contas.ts`) runs in one D1 batch guarded by a unique mark on the invite:
the doctor's chart gets `user_id` (and the patient's empty auto-created
chart is dropped), or, if the patient's own chart is already in use, the
doctor is linked to it instead.

## The chart (React, `/ficha/:id`)

The chart is a React screen at `/ficha/:id/<tab>` (`apps/web/src/ficha/`).
The legacy app is no longer served: its screens were ported one by one
(Dec 2026) and `/prontuario/?p=<id>` now just redirects to `/ficha/<id>`.

- `FichaContexto.tsx` loads `/api/prontuario/<id>` into memory (nothing on
  the device) and `PUT`s only the keys that changed (debounced, retried
  with backoff). "Salvo ✓" only after the server confirmed; a 401 asks to
  log in again and keeps the edits; a 413 says it is too big; leaving with
  unsaved edits asks first.
- `chaves.ts` reads each key with the same defaults as the legacy `load*`
  functions. **The stored shapes are the legacy ones** (one row per key in
  `prontuario`), so charts written by the old app keep working. Moving to
  real tables is Phase 2b.
- Tabs per role (`Ficha.tsx`). Doctor: Resumo, Corpo, Exames, Doenças e
  remédios, Evolução, Diário do paciente, Dados. Patient: Meu corpo,
  Diário, Exames, Remédios e doenças, Evolução, Meus dados. A new chart
  with no profile opens the Cadastro first (doctor).
- Every clinical rule comes from `packages/clinical` (`@mybody/clinical`,
  parity-tested against the legacy): system modules (`FISIO`), longitudinal
  findings, wounds (PUSH 3.0, Sheehan), pain (NRS, Farrar), BMI (OMS).
  The screens never re-implement a rule.
- Corpo: the R3F avatar (`apps/web/src/avatar/`), the system sheet
  (`corpo-*`), and wounds/pain pinned to the skin by UV (`feridas-*`,
  same anchoring as the legacy). Wound photos are still inside
  `mybody_fotos_v1` (640 px JPEG, 700 KB cap per patient): move to R2.
- Exam attachments: PDF/photo in R2 through the API (`ficha/arquivos.ts`).
- Writes: the doctor writes every key; the patient's writes are filtered
  server-side to their own daily data (`PACIENTE_ESCREVE`: profile, mood,
  check-in, cycle); the response lists the keys it ignored
  (`ignoradas`) and the badge tells the patient only the doctor records
  those. Vitals live inside the exams key in the legacy, so for now a
  patient can't record their own vitals yet (CLAUDE.md rule 5 wants them
  to: next step, computed server-side with `@mybody/clinical`). Two people editing the same
  key at once: last write wins (acceptable for now).
- Limits: a request body of 25 MB, 1.9 MB per key (measured in bytes),
  200 new charts per doctor per day plus a per-minute limit, 30 invites
  per doctor per day. `/api/*` answers are `Cache-Control: no-store`.
- A mistyped invite email: the invite page shows the chart's full name,
  says accepting makes the chart yours, and has "Não sou eu", which
  cancels the invite (`POST /api/convites/recusar`). The doctor confirms
  the email before sending.
- No request leaves our origin from the chart (checked in the browser).
- Workers invocation logs are off (`wrangler.jsonc`): request URLs such as
  the avatar's `corpo-idoso-f-gordo.glb` would tell sex, age band and
  build. `onError` still logs request id, method and path.

## Access rules (enforced in code)

D1 has no row-level security, so:

- The user id always comes from the session (`exigeSessao`), never from the
  request. Role routes are guarded by `exigePapel`.
- All SQL for accounts, charts and links lives in `apps/api/src/contas.ts`;
  all clinical-record SQL lives in `apps/api/src/prontuario.ts`, behind
  `acesso()` (doctor: vinculo; patient: `paciente.user_id`). No access
  answers like a missing chart (404).
- `user.papel` is set once at sign-up (`input: false` plus a
  `databaseHooks` guard); update-user cannot change it.
- `apps/api/test/contas.test.ts` proves: login needs the emailed code (wrong code, reuse and 3 misses fail; the login screen creates no account),
  the role can't change, doctors only see linked charts, other doctors and
  patients get 404 on a chart, patient writes are filtered, an invite gives
  no access to an existing patient's chart until they accept, a claimed
  chart becomes the patient's, the doctor never sees the token and
  gets the same answer for any email, invite links are single-use and
  email-specific, invite and code emails are rate-limited, roles can't use
  each other's routes, no session or a forged cookie gets 401, http
  redirects to https, the rate limit kicks in.

## The legacy app

`legacy/` holds the original single-file app and its 3D assets, the
reference for porting the avatar and the clinical calculations (see
`docs/LEGACY-MAP.md`). It is not served. The build only copies its 3D
files (`corpos/`, `anatomia.glb`, `rosto.jpg`) to `public/3d/v1/`
(`apps/web/scripts/avatar3d.mjs`).
