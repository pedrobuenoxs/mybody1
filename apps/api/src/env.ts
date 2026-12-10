export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  BETTER_AUTH_SECRET: string;
  /** "true" libera criar contas novas. Sem isso, so a primeira conta. */
  ALLOW_SIGNUP?: string;
}
