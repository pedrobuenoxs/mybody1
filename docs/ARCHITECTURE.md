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
- `vinculo(medico_id, paciente_id, origem, criado_em)`: the consent
  record. **A doctor may see a patient's data only while a vinculo
  exists**, and a vinculo is only inserted by a patient action (`origem`:
  `codigo` or `convite`).
- `convite(id, medico_id, email, nome, token_hash, criado_em, expira,
  usado_em)`: a doctor's invite to an email address. It grants nothing by
  itself. Only the SHA-256 of the token is stored; 14-day expiry; single
  use; re-sending swaps the token (the old link dies). The token travels
  in the URL fragment (`/convite#TOKEN`, never sent to the server on page
  load) and then in POST bodies; `Referrer-Policy: no-referrer` on all
  responses.

On the invite page the patient logs in (or creates the account) with a
code sent to the invite's email, then accepts; accepting marks the invite
used and inserts the vinculo in one D1 batch.

Clinical data per patient is the next step (see `docs/PRODUCT.md` and
`docs/MIGRATION-PLAN.md`).

## Access rules (enforced in code)

D1 has no row-level security, so:

- The user id always comes from the session (`exigeSessao`), never from the
  request. Role routes are guarded by `exigePapel`.
- All SQL for accounts and links lives in `apps/api/src/contas.ts`. Future
  patient-data SQL must check the `vinculo` (doctor) or ownership (patient)
  in the same query, inside one module, never ad hoc in routes.
- `user.papel` is set once at sign-up (`input: false` plus a
  `databaseHooks` guard); update-user cannot change it.
- `apps/api/test/contas.test.ts` proves: login needs the emailed code (wrong code, reuse and 3 misses fail; the login screen creates no account),
  the role can't change, doctors only see linked patients, invites give no
  access until the patient accepts, the doctor never sees the token and
  gets the same answer for any email, invite links are single-use and
  email-specific, invite and code emails are rate-limited, roles can't use
  each other's routes, no session or a forged cookie gets 401, http
  redirects to https, the rate limit kicks in.

## The legacy app

`legacy/` holds the original single-file app and its 3D assets. It is
**not served**: it is the reference for porting the avatar and the clinical
calculations. See `docs/LEGACY-MAP.md`.
