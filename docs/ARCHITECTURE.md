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
- **Better Auth**: email + password in our own D1. Passwords use
  PBKDF2-SHA256 (WebCrypto, `src/senha.ts`) instead of the default scrypt,
  which can exceed the Workers free-plan CPU limit. No email provider yet,
  so no password-reset email, and activation links are shared by the doctor.

## Data model (D1)

Migrations live in `apps/api/migrations/`; never edit an applied one.

- `user`, `session`, `account`, `verification`: Better Auth. `user.papel`
  is `paciente` (default) or `medico`.
- `medico(user_id, codigo)`: the doctor's public 6-character code.
- `vinculo(medico_id, paciente_id, status, criado_por, criado_em)`: the
  consent record. **A doctor may see a patient's data only while an `ativo`
  vinculo exists.** `pendente` means a doctor asked to follow a patient who
  already had an account; it grants nothing until the patient accepts.
- `convite(token_hash, paciente_id, medico_id, expira, usado_em)`:
  activation links. Only the SHA-256 of the token is stored; 14-day expiry;
  single use; activating invalidates the patient's other links.

A doctor-created patient is a `user` row with no `account` row (no
password). The invite sets the password by inserting the Better Auth
`account` row with our PBKDF2 hash.

Clinical data per patient is the next step (see `docs/PRODUCT.md` and
`docs/MIGRATION-PLAN.md`).

## Access rules (enforced in code)

D1 has no row-level security, so:

- The user id always comes from the session (`exigeSessao`), never from the
  request. Role routes are guarded by `exigePapel`.
- All SQL for accounts and links lives in `apps/api/src/contas.ts`. Future
  patient-data SQL must check the `vinculo` (doctor) or ownership (patient)
  in the same query, inside one module, never ad hoc in routes.
- `apps/api/test/contas.test.ts` proves: doctors only see linked patients,
  pending requests give no access, invite links are single-use and
  patient-specific, roles can't use each other's routes, no session or a
  forged cookie gets 401, http redirects to https.

## The legacy app

`legacy/` holds the original single-file app and its 3D assets. It is
**not served**: it is the reference for porting the avatar and the clinical
calculations. See `docs/LEGACY-MAP.md`.
