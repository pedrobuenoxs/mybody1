/* ===== DOR ==================================================================
   Escala numerica de dor (NRS 0 a 10), carater, padrao e a mudanca no mesmo
   doente. Porte fiel de legacy/index.html, linhas 7282-7329 (DOR_CARATER ate
   dorNeuro), mais as regras e os textos de renderDor (7729-7890).

   Faixas leve / moderada / intensa (1-3, 4-6, 7-10): o corte mais comum, mas
   NAO e consenso (varios estudos usam 1-4 / 5-6 / 7-10; o corte otimo muda
   com a populacao). O numero manda; o rotulo e apoio (DOR_NOTAS).

   Mudanca clinicamente relevante: queda de cerca de 2 pontos ou de cerca de
   30% (Farrar JT et al., Pain 2001;94(2):149-158; 2.724 doentes de ensaios
   de dor cronica). Em dor aguda o limiar pode ser outro.
   ========================================================================== */
import { numBR } from './numero.js';
import { ferRegs, type AchadoCorpo } from './feridas.js';

/** Um registro de dor (gravado em renderDor, 7880). */
export interface RegistroDor {
  ts?: number;
  /** NRS 0 a 10 (inteiro no formulario) */
  nrs?: number | null;
  /** chaves de DOR_CARATER */
  carater?: string[];
  /** chaves de DOR_PADRAO */
  padrao?: string[];
  irradia?: string;
  piora?: string;
  melhora?: string;
  nota?: string;
}

/** Carater da dor: [chave gravada, rotulo]. Legado DOR_CARATER (7293). */
export const DOR_CARATER: ReadonlyArray<readonly [string, string]> = [
  ['pontada', 'Pontada / facada'], ['queimacao', 'Queimação'],
  ['peso', 'Peso / aperto'], ['colica', 'Cólica'],
  ['choque', 'Choque elétrico'], ['formigamento', 'Formigamento / agulhadas'],
  ['latejante', 'Latejante'],
];

/** Descritores de carater neuropatico (os que o DN4 e o LANSS perguntam:
 *  queimacao, choque eletrico, formigamento / agulhadas).
 *  Legado DOR_NEURO (7297). Objeto simples, como no legado. */
export const DOR_NEURO: Record<string, number> = { queimacao: 1, choque: 1, formigamento: 1 };

/** Quando aparece: [chave gravada, rotulo]. Legado DOR_PADRAO (7298). */
export const DOR_PADRAO: ReadonlyArray<readonly [string, string]> = [
  ['continua', 'Contínua'], ['intermitente', 'Intermitente'],
  ['movimento', 'Ao movimento'], ['noturna', 'Piora à noite'],
];

/** Rotulo de apoio da NRS: <=0 'Sem dor'; <=3 'Leve'; <=6 'Moderada';
 *  senao 'Intensa'. null/undefined -> null.
 *  Fonte: corte mais comum 1-3 / 4-6 / 7-10 (nao consensual; ver DOR_NOTAS).
 *  Legado dorFaixa (7300). */
export function dorFaixa(n: number | null | undefined): 'Sem dor' | 'Leve' | 'Moderada' | 'Intensa' | null {
  if (n == null) return null;
  if (n <= 0) return 'Sem dor';
  if (n <= 3) return 'Leve';
  if (n <= 6) return 'Moderada';
  return 'Intensa';
}

/** Rotulo do carater; chave desconhecida volta como veio.
 *  Legado dorCarNome (7307). */
export function dorCarNome<K>(k: K): string | K {
  for (let i = 0; i < DOR_CARATER.length; i++) if (DOR_CARATER[i]![0] === k) return DOR_CARATER[i]![1];
  return k;
}

/** Rotulo do padrao; chave desconhecida volta como veio.
 *  Legado dorPadNome (7311). */
export function dorPadNome<K>(k: K): string | K {
  for (let i = 0; i < DOR_PADRAO.length; i++) if (DOR_PADRAO[i]![0] === k) return DOR_PADRAO[i]![1];
  return k;
}

/** Mudanca entre o primeiro e o ultimo registro. */
export interface DeltaDor {
  /** n0 - n1: positivo = a dor caiu */
  pts: number;
  /** pts / n0 × 100 (0 se n0 = 0) */
  pct: number;
  n0: number;
  n1: number;
  /** dias entre o primeiro e o ultimo registro, arredondado */
  dias: number;
  /** pts >= 2 ou pct >= 30 (Farrar 2001) */
  relevante: boolean;
}

/** Diferenca minima clinicamente relevante na NRS (Farrar 2001). */
export const DOR_MCID_PONTOS = 2;
export const DOR_MCID_PCT = 30;

/** Mudanca entre a primeira e a ultima avaliacao (em ordem de tempo).
 *  Precisa de 2 registros e NRS nos dois extremos.
 *  relevante = queda >= 2 pontos ou >= 30%.
 *  Fonte: Farrar JT et al., Pain 2001;94(2):149-158. Legado dorDelta (7316). */
export function dorDelta(a: AchadoCorpo<RegistroDor>): DeltaDor | null {
  const r = ferRegs(a); if (r.length < 2) return null;
  const n0 = r[0]!.nrs, n1 = r[r.length - 1]!.nrs;
  if (n0 == null || n1 == null) return null;
  const pts = n0 - n1, pct = n0 > 0 ? (pts / n0 * 100) : 0;
  return {
    pts, pct, n0, n1,
    dias: Math.round(((r[r.length - 1]!.ts || 0) - (r[0]!.ts || 0)) / 86400000),
    relevante: (pts >= DOR_MCID_PONTOS || pct >= DOR_MCID_PCT),
  };
}

/** O doente descreveu algum descritor neuropatico (queimacao, choque,
 *  formigamento)? Nao confirma dor neuropatica: isso pede DN4 / LANSS e
 *  exame (DOR_TEXTO_NEURO). Legado dorNeuro (7325). */
export function dorNeuro(r: { carater?: string[] | null } | null | undefined): boolean {
  const c = (r && r.carater) || [];
  for (let i = 0; i < c.length; i++) if (DOR_NEURO[c[i]!]) return true;
  return false;
}

/* ---- textos dos achados (sem HTML), iguais aos de renderDor ------------- */

/** "Caiu 3 pontos (50%) em 14 dias: 6 → 3. Chega aos cerca de 2 pontos..."
 *  Legado renderDor (7748-7755). */
export function dorTextoDelta(D: DeltaDor): string {
  const cai = D.pts > 0;
  return (cai ? 'Caiu' : (D.pts < 0 ? 'Subiu' : 'Sem mudança de')) + ' ' +
    Math.abs(D.pts) + ' ponto' + (Math.abs(D.pts) === 1 ? '' : 's') + ' (' + numBR(Math.abs(D.pct), 0) + '%) em ' +
    D.dias + ' dias: ' + D.n0 + ' → ' + D.n1 + '. ' +
    (cai ? (D.relevante
      ? 'Chega aos cerca de 2 pontos ou 30% que o doente costuma perceber como melhora relevante.'
      : 'Ainda abaixo dos cerca de 2 pontos ou 30% que o doente costuma perceber como melhora relevante.')
      : '');
}

/** O aviso quando dorNeuro e verdadeiro (legado 7758, sem HTML). */
export const DOR_TEXTO_NEURO =
  'Queimação, choque ou formigamento sugerem caráter neuropático. ' +
  'Isto é só o que o doente descreveu — confirmar pede instrumento próprio (DN4, LANSS) e exame.';

/* ---- o formulario ------------------------------------------------------- */

/** Campos do formulario de registro da dor, na ordem do legado (7784). */
export const DOR_CAMPOS = [
  { k: 'nrs', rot: 'Intensidade agora (0 = sem dor, 10 = a pior imaginável)', tipo: 'nrs', opcoes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], obrigatorio: true },
  { k: 'carater', rot: 'Como é a dor (pode marcar mais de uma)', tipo: 'multipla', opcoes: DOR_CARATER, obrigatorio: false },
  { k: 'padrao', rot: 'Quando aparece', tipo: 'multipla', opcoes: DOR_PADRAO, obrigatorio: false },
  { k: 'irradia', rot: 'Irradia para', tipo: 'texto', placeholder: 'opcional', obrigatorio: false },
  { k: 'piora', rot: 'O que piora', tipo: 'texto', placeholder: 'opcional', obrigatorio: false },
  { k: 'melhora', rot: 'O que melhora', tipo: 'texto', placeholder: 'opcional', obrigatorio: false },
  { k: 'nota', rot: 'Observação', tipo: 'texto', placeholder: 'opcional', obrigatorio: false },
] as const;

/** Campos do cabecalho da dor (legado 7818). */
export const DOR_CAMPOS_ACHADO = [
  { k: 'titulo', rot: 'Nome', tipo: 'texto' },
  { k: 'regiao', rot: 'Região', tipo: 'texto' },
  { k: 'inicio', rot: 'Início', tipo: 'data' },
] as const;

/** Valida o registro como o legado: so a intensidade e obrigatoria.
 *  Devolve a mensagem de erro, ou null. Legado renderDor, doGo (7876). */
export function dorValida(e: { nrs: number | null | undefined }): string | null {
  if (e.nrs == null) return 'Escolha a intensidade, de 0 a 10.';
  return null;
}

/** Notas que ficam na ficha da dor (legado 7806-7811, sem HTML). */
export const DOR_NOTAS: readonly string[] = [
  'Os rótulos leve, moderada e intensa usam o corte mais comum (1-3, 4-6, 7-10), mas ele não é consenso: o corte muda conforme a população estudada, e vários trabalhos usam 1-4 / 5-6 / 7-10. O número e a mudança dele neste mesmo doente valem mais que o rótulo.',
  'Os cerca de 2 pontos ou 30% vêm de ensaios de dor crônica (Farrar 2001, 2.724 doentes). Em dor aguda ou pós-operatória o limiar pode ser outro.',
];

/** A fonte exibida na ficha da dor (legado 7812). */
export const DOR_FONTE = 'NRS 0-10. Diferença mínima clinicamente relevante: Farrar JT et al., Pain 2001;94(2):149-158.';
