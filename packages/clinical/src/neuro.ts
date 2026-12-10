/* ===== NEUROLOGICO =========================================================
   MEEM: Folstein 1975; valores brasileiros de Brucki e cols., Arq
   Neuropsiquiatr 2003;61(3B):777-81. Sao MEDIANAS por escolaridade: o
   proprio artigo diz que optou por nao delimitar pontos de corte. O app trata
   como mediana esperada, nunca como corte diagnostico.
   Rankin modificada: van Swieten e cols., Stroke 1988;19:604-7.
   Porte fiel de legacy/index.html, linhas 8091-8116.
   ========================================================================== */
import { numBR, type Status } from './numero.js';

/** Medianas do MEEM por escolaridade (indice 0 a 4).
 *  Fonte: Brucki e cols., 2003, tabela de medianas. Legado 8091. */
export const MEEM_MEDIANA = [20, 25, 26.5, 28, 29];
export const MEEM_ESC = ['analfabeto', '1 a 4 anos de estudo', '5 a 8 anos de estudo',
  '9 a 11 anos de estudo', 'mais de 11 anos de estudo'];

/** MEEM contra a mediana da escolaridade: na mediana ou acima -> ok; ate 3
 *  pontos abaixo -> warn; mais que 3 abaixo -> alert. A faixa de 3 pontos e
 *  do app, nao do artigo (ver relatorio).
 *  Fonte: Brucki e cols., 2003 (medianas). Legado 8094. */
export function meemFaixa(
  pontos: number | null | undefined,
  escolaridade: number | null | undefined,
): { c: string; d: string; st: Status; dif: number; med: number } | null {
  if (pontos == null || escolaridade == null) return null;
  const med = MEEM_MEDIANA[escolaridade];
  if (med == null) return null;
  const esc = String(MEEM_ESC[escolaridade]);
  const dif = pontos - med;
  if (dif >= 0) return { c: 'Dentro do esperado', d: 'mediana ' + numBR(med, med % 1 ? 1 : 0) + ' para ' + esc, st: 'ok', dif, med };
  if (dif >= -3) return { c: 'Abaixo da mediana', d: numBR(Math.abs(dif), Math.abs(dif) % 1 ? 1 : 0) + ' ponto(s) abaixo da mediana da escolaridade', st: 'warn', dif, med };
  return { c: 'Bem abaixo da mediana', d: numBR(Math.abs(dif), Math.abs(dif) % 1 ? 1 : 0) + ' pontos abaixo da mediana da escolaridade', st: 'alert', dif, med };
}

/** Descricao de cada grau da escala de Rankin modificada (0 a 6).
 *  Fonte: van Swieten e cols., Stroke 1988. Legado 8103. */
export const RANKIN = [
  'Sem sintomas',
  'Sintomas sem incapacidade: faz tudo o que fazia antes',
  'Incapacidade leve: não faz tudo o que fazia, mas cuida de si sem ajuda',
  'Incapacidade moderada: precisa de alguma ajuda, mas anda sem auxílio',
  'Incapacidade moderada a grave: não anda sem auxílio nem cuida de si sozinho',
  'Incapacidade grave: acamado, incontinente, cuidados constantes',
  'Óbito',
];

/** Rankin modificada: 0–1 ok, 2–3 warn, 4–6 alert (cores do app).
 *  Fonte: van Swieten 1988 (graus); faixas de cor do legado (8112). */
export function classeRankin(r: number | null | undefined): { c: string; d: string; st: Status } | null {
  if (r == null) return null;
  const st: Status = r <= 1 ? 'ok' : (r <= 3 ? 'warn' : 'alert');
  return { c: 'Rankin ' + r, d: RANKIN[r] || '', st };
}
