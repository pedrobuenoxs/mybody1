/* ===== FERIDAS ==============================================================
   Escala PUSH 3.0, area, reducao de area e o preditor de 4 semanas.
   Porte fiel de legacy/index.html, linhas 7250-7382 (pushArea ate
   ferQuatroSemanas), mais as regras e os textos de renderFerida (7527-7720).

   PUSH Tool 3.0 (NPUAP/NPIAP, 1998; ficha oficial): area em cm² pela maior
   extensao vezes a maior largura (subescore 0 a 10), exsudato 0 a 3, tipo
   de tecido 0 a 4; total 0 a 17, zero = cicatrizada; caindo, melhora.
   O PUSH foi validado em ULCERA POR PRESSAO; o app calcula para qualquer
   etiologia e diz isso na tela (FER_NOTAS).

   Preditor de 4 semanas: Sheehan P et al., Diabetes Care 2003;26(6):1879-82
   (203 ulceras de pe diabetico nao infectadas e nao isquemicas): reducao de
   area em 4 semanas acima de 53% -> 58% cicatrizadas em 12 semanas; abaixo
   -> 9%. So vale em pe diabetico.

   Nada aqui diagnostica: devolve a conta e o criterio.
   ========================================================================== */
import { numBR } from './numero.js';

/** Uma avaliacao de ferida (achado.registros[i] no legado, gravada em 7716). */
export interface RegistroFerida {
  ts?: number;
  /** maior extensao, cm */
  comp?: number | null;
  /** maior largura perpendicular, cm */
  larg?: number | null;
  /** profundidade, cm (opcional; nao entra no PUSH) */
  prof?: number | null;
  /** dor na ferida, NRS 0 a 10 (opcional) */
  dor?: number | null;
  /** indice em FER_TECIDO = subescore PUSH de tecido (0 a 4) */
  tecido?: number | null;
  /** indice em FER_EXSUD = subescore PUSH de exsudato (0 a 3) */
  exsudato?: number | null;
  infec?: boolean;
  nota?: string;
  foto?: string | null;
}

/** Um achado marcado no corpo (achados.itens[i] no legado): ferida ou dor. */
export interface AchadoCorpo<R = RegistroFerida> {
  id?: string;
  tipo?: 'ferida' | 'dor' | string;
  titulo?: string;
  regiao?: string;
  /** data de inicio, AAAA-MM-DD */
  inicio?: string | null;
  /** data em que foi marcada cicatrizada / resolvida (AAAA-MM-DD) ou null */
  fechado?: string | null | boolean;
  /** chave de FER_ETIO (so ferida) */
  etiologia?: string | null;
  registros?: R[] | null;
}

/** Subescore de AREA do PUSH 3.0 (cm²).
 *  Ficha oficial: 0 = 0; 1 = <0,3; 2 = 0,3-0,6; 3 = 0,7-1,0; 4 = 1,1-2,0;
 *  5 = 2,1-3,0; 6 = 3,1-4,0; 7 = 4,1-8,0; 8 = 8,1-12,0; 9 = 12,1-24,0;
 *  10 = >24,0. A ficha tem vaos de 0,1 entre faixas (0,6-0,7, 1,0-1,1...);
 *  aqui o vao cai na faixa de cima (0,65 -> 3), como no legado.
 *  Area nao positiva (ou NaN) -> 0.
 *  Fonte: PUSH Tool 3.0, NPUAP 1998. Legado pushArea (7266). */
export function pushArea(a: number): number {
  if (!(a > 0)) return 0;
  if (a < 0.3) return 1; if (a <= 0.6) return 2; if (a <= 1.0) return 3;
  if (a <= 2.0) return 4; if (a <= 3.0) return 5; if (a <= 4.0) return 6;
  if (a <= 8.0) return 7; if (a <= 12.0) return 8; if (a <= 24.0) return 9;
  return 10;
}

/** Tipo de tecido no leito; o indice e o subescore PUSH (0 a 4).
 *  Fonte: PUSH Tool 3.0. Legado FER_TECIDO (7273). */
export const FER_TECIDO: readonly string[] = ['Fechada (epitelizada)', 'Epitelial', 'Granulação', 'Esfacelo', 'Necrose'];

/** Quantidade de exsudato; o indice e o subescore PUSH (0 a 3).
 *  Fonte: PUSH Tool 3.0. Legado FER_EXSUD (7274). */
export const FER_EXSUD: readonly string[] = ['Nenhum', 'Leve', 'Moderado', 'Grande'];

/** Etiologias: [chave gravada, rotulo]. Legado FER_ETIO (7275). */
export const FER_ETIO: ReadonlyArray<readonly [string, string]> = [
  ['pressao', 'Pressão'], ['venosa', 'Venosa'], ['arterial', 'Arterial'],
  ['diabetica', 'Pé diabético'], ['cirurgica', 'Cirúrgica'],
  ['trauma', 'Trauma'], ['outra', 'Outra'],
];

/** Rotulo da etiologia; chave desconhecida -> 'Não definida'.
 *  Legado etioNome (7278). */
export function etioNome(k: unknown): string {
  for (let i = 0; i < FER_ETIO.length; i++) if (FER_ETIO[i]![0] === k) return FER_ETIO[i]![1];
  return 'Não definida';
}

/** Area em cm² = comprimento × largura (o retangulo que contem a ferida,
 *  como o PUSH manda medir; superestima ferida irregular).
 *  Sem comprimento ou largura -> null.
 *  Fonte: PUSH Tool 3.0, instrucao de medida. Legado ferArea (7330). */
export function ferArea(r: RegistroFerida | null | undefined): number | null {
  if (r == null || r.comp == null || r.larg == null) return null;
  return r.comp * r.larg;
}

/** PUSH total = subescore de area + exsudato + tecido (0 a 17).
 *  Sem area, exsudato ou tecido -> null.
 *  Fonte: PUSH Tool 3.0, NPUAP 1998. Legado ferPush (7334). */
export function ferPush(r: RegistroFerida | null | undefined): number | null {
  const a = ferArea(r); if (a == null) return null;
  if (r!.exsudato == null || r!.tecido == null) return null;
  return pushArea(a) + r!.exsudato + r!.tecido;
}

/** Registros em ordem de tempo (ts ausente conta como 0; ordenacao estavel).
 *  Nao altera o achado. Legado ferRegs (7339). */
export function ferRegs<R extends { ts?: number | null }>(a: { registros?: R[] | null }): R[] {
  return (a.registros || []).slice().sort((x, y) => (x.ts || 0) - (y.ts || 0));
}

/** O registro mais recente, ou null. Legado ferUltimo (7342). */
export function ferUltimo<R extends { ts?: number | null }>(a: { registros?: R[] | null }): R | null {
  const r = ferRegs(a); return r.length ? r[r.length - 1]! : null;
}

/** Cores do ponto no corpo (legado ferCor, 7343). */
export const FER_CORES = {
  verde: '#2e9e6b',
  amarelo: '#b08a2e',
  laranja: '#d98324',
  vermelho: '#c2302b',
} as const;

/** Cor do ponto no corpo.
 *  - fechado (cicatrizada / resolvida): verde;
 *  - dor: sem registro amarelo; NRS 0 verde; 1-3 amarelo; 4-6 laranja;
 *    7-10 vermelho (mesmas faixas de dorFaixa);
 *  - ferida: sem PUSH amarelo; sinais de infeccao vermelho; PUSH >= 12
 *    vermelho; >= 7 laranja; senao amarelo.
 *  ATENCAO: os cortes 7 e 12 do PUSH sao do legado, sem fonte publicada (o
 *  PUSH nao tem faixas de gravidade); servem so para a cor do ponto.
 *  Legado ferCor (7343). */
export function ferCor(a: AchadoCorpo<RegistroFerida & { nrs?: number | null }>): string {
  if (a.fechado) return '#2e9e6b';
  const u = ferUltimo(a);
  if (a.tipo === 'dor') {
    const n = u ? u.nrs : null;
    if (n == null) return '#b08a2e';
    if (n <= 0) return '#2e9e6b';
    return n <= 3 ? '#b08a2e' : (n <= 6 ? '#d98324' : '#c2302b');
  }
  const p = u ? ferPush(u) : null;
  if (p == null) return '#b08a2e';
  if (u && u.infec) return '#c2302b';
  return p >= 12 ? '#c2302b' : (p >= 7 ? '#d98324' : '#b08a2e');
}

/** Dias desde o inicio (meio-dia local da data de inicio ate agora),
 *  arredondado, nunca negativo. Achado nulo -> null.
 *  ATENCAO (paridade): inicio ausente ou invalido da NaN, como no legado.
 *  Legado ferDias (7357); `agora` substitui o Date.now() do legado. */
export function ferDias(a: { inicio?: string | null } | null | undefined, agora: number = Date.now()): number | null {
  try {
    const i = new Date(String(a!.inicio) + 'T12:00:00').getTime();
    return Math.max(0, Math.round((agora - i) / 86400000));
  } catch {
    return null;
  }
}

/** Reducao de area entre o primeiro registro e outro. */
export interface ReducaoArea {
  /** (a0 - a1) / a0 × 100; negativo = a area aumentou */
  pct: number;
  /** dias entre os dois registros, arredondado */
  dias: number;
  /** area inicial, cm² */
  a0: number;
  /** area final, cm² */
  a1: number;
}

/** Reducao percentual de area entre o PRIMEIRO registro e `ate` (por
 *  padrao, o ultimo). Precisa de 2 registros e area inicial > 0.
 *  Fonte: % de mudanca de area, Sheehan 2003. Legado ferReducao (7362). */
export function ferReducao(a: AchadoCorpo, ate?: RegistroFerida | null): ReducaoArea | null {
  const r = ferRegs(a); if (r.length < 2) return null;
  const a0 = ferArea(r[0]); if (!(a0! > 0)) return null;
  const alvo = ate || r[r.length - 1]!; const a1 = ferArea(alvo);
  if (a1 == null) return null;
  return { pct: (a0! - a1) / a0! * 100, dias: Math.round(((alvo.ts || 0) - (r[0]!.ts || 0)) / 86400000), a0: a0!, a1 };
}

/** Reducao de area no registro mais proximo de 28 dias apos o primeiro
 *  (empate: o mais antigo), so se ele cair entre 18 e 38 dias.
 *  O chamador decide se a etiologia e pe diabetico (ver ferSheehan).
 *  Fonte: Sheehan et al., Diabetes Care 2003;26:1879. Legado
 *  ferQuatroSemanas (7371). */
export function ferQuatroSemanas(a: AchadoCorpo): (ReducaoArea & { alvo: RegistroFerida }) | null {
  const r = ferRegs(a); if (r.length < 2) return null;
  const t0 = r[0]!.ts || 0; let alvo: RegistroFerida | null = null, melhor = 1e18;
  for (let i = 1; i < r.length; i++) {
    const dd = Math.abs(((r[i]!.ts || 0) - t0) / 86400000 - 28);
    if (dd < melhor) { melhor = dd; alvo = r[i]!; }
  }
  if (!alvo || melhor > 10) return null; /* so entre 18 e 38 dias */
  const R = ferReducao(a, alvo); if (!R) return null;
  return { ...R, alvo };
}

/** Corte de Sheehan 2003: 53% de reducao de area em 4 semanas.
 *  O legado testa pct >= 53 (renderFerida, 7555). */
export const SHEEHAN_CORTE_PCT = 53;

/** O preditor de 4 semanas como o legado o mostra: so para etiologia
 *  'diabetica' (a populacao do estudo), com `acima` = pct >= 53.
 *  Fonte: Sheehan et al., Diabetes Care 2003;26:1879. Legado renderFerida
 *  (7531 e 7555). */
export function ferSheehan(a: AchadoCorpo): (ReducaoArea & { alvo: RegistroFerida; acima: boolean }) | null {
  const S = a.etiologia === 'diabetica' ? ferQuatroSemanas(a) : null;
  if (!S) return null;
  return { ...S, acima: S.pct >= SHEEHAN_CORTE_PCT };
}

/* ---- textos dos achados (sem HTML), iguais aos de renderFerida ---------- */

/** "Área com redução de 40% em 28 dias (10,0 → 6,0 cm²)."
 *  Legado renderFerida (7550). */
export function ferTextoReducao(R: ReducaoArea): string {
  const sinal = R.pct >= 0 ? 'redução' : 'aumento';
  return 'Área com ' + sinal + ' de ' + numBR(Math.abs(R.pct), 0) + '% em ' +
    R.dias + ' dias (' + numBR(R.a0, 1) + ' → ' + numBR(R.a1, 1) + ' cm²).';
}

/** O achado de 4 semanas, nos termos de Sheehan 2003.
 *  Legado renderFerida (7555). */
export function ferTextoSheehan(S: ReducaoArea): string {
  const bom = S.pct >= SHEEHAN_CORTE_PCT;
  return 'Em 4 semanas a área ' + (S.pct >= 0 ? 'reduziu' : 'aumentou') + ' ' +
    numBR(Math.abs(S.pct), 0) + '%. ' + (bom ? 'Acima' : 'Abaixo') + ' dos 53% que, em úlcera de pé diabético, ' +
    'separaram quem cicatrizou em 12 semanas (58%) de quem não cicatrizou (9%).';
}

/** "4,2 × 2,5 cm = 10,5 cm²". Legado renderFerida (7574). */
export function ferTextoArea(r: RegistroFerida): string | null {
  const aa = ferArea(r);
  return aa == null ? null : numBR(r.comp, 1) + ' × ' + numBR(r.larg, 1) + ' cm = ' + numBR(aa, 1) + ' cm²';
}

/* ---- o formulario ------------------------------------------------------- */

/** Le um campo numerico do formulario da ferida: apara, troca a primeira
 *  virgula por ponto, parseFloat; vazio ou invalido -> null.
 *  (Difere de parseNum: "0" -> 0 e vazio -> null.) Legado renderFerida,
 *  funcao num (7703); a da dor usa so botoes. */
export function numCampo(texto: unknown): number | null {
  const t = String(texto ?? '').trim().replace(',', '.');
  if (!t) return null;
  const v = parseFloat(t); return isNaN(v) ? null : v;
}

/** Campos do formulario de avaliacao da ferida, na ordem do legado (7590). */
export const FER_CAMPOS = [
  { k: 'comp', rot: 'Comprimento (cm)', un: 'cm', tipo: 'decimal', placeholder: 'ex.: 4,2', obrigatorio: true },
  { k: 'larg', rot: 'Largura (cm)', un: 'cm', tipo: 'decimal', placeholder: 'ex.: 2,5', obrigatorio: true },
  { k: 'prof', rot: 'Profundidade (cm)', un: 'cm', tipo: 'decimal', placeholder: 'opcional', obrigatorio: false },
  { k: 'dor', rot: 'Dor (0 a 10)', un: '/10', tipo: 'numeric', placeholder: 'opcional', obrigatorio: false },
  { k: 'tecido', rot: 'Tipo de tecido no leito', tipo: 'escolha', opcoes: FER_TECIDO, obrigatorio: true },
  { k: 'exsudato', rot: 'Quantidade de exsudato', tipo: 'escolha', opcoes: FER_EXSUD, obrigatorio: true },
  { k: 'infec', rot: 'Sinais de infecção', tipo: 'simnao', opcoes: ['Não', 'Sim'], obrigatorio: false },
  { k: 'nota', rot: 'Observação', tipo: 'texto', placeholder: 'opcional', obrigatorio: false },
] as const;

/** Campos do cabecalho da lesao (legado 7621). */
export const FER_CAMPOS_LESAO = [
  { k: 'titulo', rot: 'Nome', tipo: 'texto' },
  { k: 'regiao', rot: 'Região', tipo: 'texto' },
  { k: 'etiologia', rot: 'Etiologia', tipo: 'escolha', opcoes: FER_ETIO },
  { k: 'inicio', rot: 'Início', tipo: 'data' },
] as const;

/** Limite de comprimento e largura aceitos no formulario, cm (legado 7710). */
export const FER_MAX_CM = 60;

/** Entrada do formulario: numeros ja lidos (use numCampo) e os indices de
 *  tecido / exsudato (null = nao escolhido). */
export interface EntradaFerida {
  comp: number | null;
  larg: number | null;
  prof?: number | null;
  dor?: number | null;
  tecido: number | null;
  exsudato: number | null;
}

/** Valida a avaliacao como o legado (mesma ordem, mesmas mensagens).
 *  Devolve a mensagem de erro, ou null se esta valida.
 *  Legado renderFerida, feGo (7708-7713). */
export function ferValida(e: EntradaFerida): string | null {
  const { comp, larg, dor } = e;
  if (comp == null || larg == null) return 'Informe o comprimento e a largura.';
  if (comp <= 0 || larg <= 0 || comp > FER_MAX_CM || larg > FER_MAX_CM) return 'Comprimento e largura devem estar entre 0 e 60 cm.';
  if (e.tecido == null) return 'Escolha o tipo de tecido no leito.';
  if (e.exsudato == null) return 'Escolha a quantidade de exsudato.';
  if (dor != null && (dor < 0 || dor > 10)) return 'A dor vai de 0 a 10.';
  return null;
}

/** Notas que ficam na ficha da ferida (legado 7613-7620, sem HTML). */
export const FER_NOTAS: readonly string[] = [
  'O PUSH foi desenvolvido e validado em úlcera por pressão. É usado em ferida venosa e de pé diabético, com menos evidência. Aqui ele é calculado para qualquer etiologia — leia com isso em mente.',
  'A área é comprimento × largura, como o PUSH manda medir. Isso mede o retângulo que contém a ferida, então superestima ferida irregular. Serve para comparar a mesma ferida ao longo do tempo, não para medir a ferida.',
  'A região foi sugerida pela posição do ponto e pode ser corrigida. O ponto é exato e está preso à anatomia; o nome é um palpite, calibrado em proporção adulta — em bebê e criança erra com mais facilidade.',
];

/** A fonte exibida na ficha da ferida (legado 7620). */
export const FER_FONTE =
  'PUSH Tool 3.0 — NPUAP. Preditor de 4 semanas: Sheehan et al., Diabetes Care 2003;26:1879 (203 úlceras de pé diabético não infectadas e não isquêmicas).';

/** Rotulo ao lado do PUSH (legado 7544). */
export const FER_PUSH_ROT = 'de 17; zero é cicatrizada';
