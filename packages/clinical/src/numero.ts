/* Numeros no formato brasileiro (virgula decimal).
   Porte fiel de legacy/index.html: parseNum (linha 4494) e numBR (linha 7918).
   Nao e conta clinica, mas toda conta exibida passa por aqui. */

export type Status = 'ok' | 'warn' | 'alert';

/** Le um numero digitado no Brasil: troca a PRIMEIRA virgula por ponto e usa
 *  parseFloat (para no primeiro caractere invalido). "1,5" -> 1.5;
 *  "1.234,56" -> 1.234 (o ponto de milhar NAO e entendido, igual ao legado);
 *  vazio, null ou 0 -> NaN.
 *  Fonte: legado, parseNum (linha 4494). Mesma regra dos campos do FISIO (8553). */
export function parseNum(s: unknown): number {
  return parseFloat(String(s || '').replace(',', '.'));
}

/** Formata com `casas` decimais e virgula; null/NaN viram "—".
 *  Arredonda com Math.round(x·10^casas) antes do toFixed (meio para cima,
 *  inclusive em negativos: -2,5 -> -2).
 *  Fonte: legado, numBR (linha 7918). */
export function numBR(x: number | null | undefined, casas: number): string {
  if (x == null || isNaN(x)) return '—';
  const v = (Math.round(x * Math.pow(10, casas)) / Math.pow(10, casas)).toFixed(casas);
  return v.replace('.', ',');
}

/** Ordem de gravidade dos estados que colorem o orgao.
 *  Fonte: legado, PIOR (linha 8012). */
export const PIOR: Record<Status, number> = { ok: 0, warn: 1, alert: 2 };

/** O pior entre varios estados (null/undefined sao ignorados).
 *  Fonte: legado, piorStatus (linha 8013). */
export function piorStatus(...estados: Array<Status | null | undefined>): Status {
  let r: Status = 'ok';
  for (const x of estados) {
    if (x && PIOR[x] > PIOR[r]) r = x;
  }
  return r;
}

/** Numero presente e valido (o "x!=null&&!isNaN(x)" do legado). */
export function temNum(x: number | null | undefined): x is number {
  return x != null && !isNaN(x);
}
