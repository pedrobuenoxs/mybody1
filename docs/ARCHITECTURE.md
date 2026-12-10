# Architecture (target)

```
 browser (phone, bedside)                     Cloudflare
 ┌──────────────────────────────┐            ┌───────────────────────────────┐
 │ React SPA (apps/web)         │  /api/*    │ Worker (apps/api, Hono)       │
 │  - R3F avatar                │ ─────────► │  /api/auth/*  Better Auth     │
 │  - clinical (packages/…)     │            │  /api/sync    patient bundles │
 │  - localStorage / IndexedDB  │ ◄───────── │  /api/health                  │
 │    = source of truth         │            │  static assets: SPA + /legacy │
 └──────────────────────────────┘            │  D1: auth + patient tables    │
                                             │  R2 (later): photos, PDFs     │
                                             └───────────────────────────────┘
```

One Worker serves both the static assets and the API, so there is one
origin and no CORS. Better Auth uses same-origin session cookies.

## Why these choices

- **Vite SPA, not Next.js**: the app is almost entirely client-side (WebGL,
  offline, local storage). SSR adds build and runtime weight with little
  gain. Static assets on a Worker are free and fast.
- **Hono**: small and Workers-native. Better Auth mounts as a single handler.
- **D1**: SQLite bound to the Worker, nothing else to run or pay for.
  Chosen over the author's Supabase plan to keep one vendor and fewer
  moving parts for a non-technical maintainer. Trade-off: **no South
  American location**; the database is in ENAM (eastern North America, the
  closest). The privacy notice in the app says the data is outside Brazil.
- **Better Auth**: email + password in our own D1, no third-party identity
  provider. Sign-up is enforced on the server: only the first account can be
  created, unless `ALLOW_SIGNUP="true"`. No password-reset email yet (no
  email provider); the app says so.

## Data model (D1)

Kept deliberately simple: it mirrors the legacy shape one to one
(`apps/api/migrations/0001_inicio.sql`).

- `user`, `session`, `account`, `verification`: Better Auth tables.
  Passwords use PBKDF2-SHA256 (WebCrypto) instead of Better Auth's default
  scrypt, which can exceed the Workers free-plan CPU limit.
- `registro(dono, dados, atualizado)`: the doctor's patient list (what the
  legacy kept in the Firestore user document).
- `paciente(dono, id, dados, atualizado)`, PK `(dono, id)`: one JSON bundle
  per patient with the legacy `SYNC_KEYS`. No 1 MiB document limit.
- Later (Phase 2b), only if needed: a `medidas` table so longitudinal
  queries can run in SQL.

## Isolation rule

D1 has no row-level security. Isolation is enforced in code:

- Every patient-table query goes through `dadosDo(env, dono)` in
  `apps/api/src/db.ts`, which always binds `dono = ?`. Raw `env.DB.prepare`
  on patient tables outside that file is a review blocker.
- `apps/api/test/isolamento.test.ts` signs in as doctor A and doctor B and
  proves each sees, changes and deletes only their own patients, and that
  no session (or a forged cookie) gets 401.

## Sync protocol (Phase 1, live)

The legacy app still believes it talks to Firebase. `mybody-api.js` imitates
the few Firebase calls it makes and maps them to plain HTTP:

| Legacy call | HTTP |
|---|---|
| `users/{uid}.get()` / `.set(x,{merge})` / `.delete()` | `GET` / `PUT` / `DELETE /api/dados/registro` |
| `users/{uid}/pacientes.get()` | `GET /api/dados/pacientes` |
| `pacientes/{id}.set(x,{merge})` / `.delete()` | `PUT` / `DELETE /api/dados/pacientes/:id` |
| `user.delete()` | `DELETE /api/dados/conta` |
| sign in / sign up / sign out / session | Better Auth under `/api/auth/*` |

`PUT` bodies are `{dados, merge}`; `merge:true` uses SQLite `json_patch`,
the same semantics as Firestore's `set(..., {merge:true})`. Errors come back
with Firebase-style codes so the legacy `authMsg()` keeps working.

Firestore queued failed writes and retried them; D1 does not. To keep
"never lose a consultation", the legacy now (a) retries a failed push after
30 s and when the browser comes back online, and (b) on login, re-pushes
every patient whose local copy is ahead of the server.

Offline login: the bridge caches the last user under `mybodyauth_user`, so
the doctor gets in without signal and sync catches up later.

Known limitation (from the author): two devices editing the same patient
means the older one loses its edits. A per-key merge is a later item.
