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
- **D1**: SQLite bound to the Worker, no connection management. Trade-off:
  **no South American location**, so data is stored in the US/EU. The
  author's earlier plan (Supabase São Paulo) chose Brazil for LGPD; the owner
  accepted this trade-off for D1. Keep it documented in the privacy notice.
- **Better Auth**: email + password in our own D1, no third-party identity
  provider. Sign-up stays closed by default (single doctor), same as the
  legacy `PERMITE_CADASTRO=false`.

## Data model (D1)

Mirrors the legacy shape first (Phase 1), then normalizes measurements
(Phase 2b). This follows the author's `supabase-esquema.sql`.

- `user`, `session`, `account`, `verification`: Better Auth tables.
- `pacientes(dono, id, nome, sexo, nascimento, skin, status_json,
  atualizado)`, PK `(dono, id)`.
- `dados(dono, paciente_id, chave, valor, atualizado)`, PK `(dono,
  paciente_id, chave)`: one row per legacy `SYNC_KEYS` key, `valor` is the
  raw JSON string. No 1 MiB document limit.
- Later: `medidas(dono, paciente_id, sistema, medido_em, entradas, saidas,
  serie)`, so the longitudinal queries can be done in SQL.

## Isolation rule

D1 has no row-level security. Isolation is enforced in code:

- Every patient-table query goes through `db.forOwner(userId)` helpers in
  `apps/api/src/db.ts`, which always bind `dono = ?`. Raw `env.DB.prepare`
  on patient tables outside that file is a review blocker.
- An integration test signs in as doctor A and as doctor B and proves that
  each one sees only their own patients (port of
  `supabase-teste-isolamento.sql`).

## Sync protocol (Phase 1)

Same semantics as the legacy, now over HTTP:

- `GET /api/sync` returns `{pacientes: [...], bundles: {id: {keys...,
  updatedAt}}}`.
- `PUT /api/sync/pacientes/:id` with `{bundle, updatedAt}`: the server keeps
  the newer one per patient (last write wins by `updatedAt`) and answers with
  the stored version.
- `DELETE /api/sync/pacientes/:id`.
- Client rule unchanged: on pull, a local bundle newer than the server copy
  by more than 2 s is kept and re-pushed.

Known limitation (from the author): two devices editing the same patient
means the older one loses its edits. A per-key merge is a later item.
