export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  BETTER_AUTH_SECRET: string;
  /** chave do Resend (segredo). Sem ela, so funciona com EMAIL_MODO=teste. */
  RESEND_API_KEY?: string;
  /** remetente, ex.: "MYBODY <naoresponda@mybody.pedrobuenoxs.com>" */
  EMAIL_DE: string;
  /** "teste": e-mails ficam numa caixa em memoria (testes e dev local) */
  EMAIL_MODO?: string;
  /** limite de pedidos por IP nas rotas publicas (opcional em dev/teste) */
  LIMITE?: RateLimit;
  LIMITE_EMAIL?: RateLimit;
  /** R2: arquivos anexados aos exames (PDF, foto), em <ficha>/<chave> */
  ARQUIVOS: R2Bucket;
}
