/* Carrega as funcoes clinicas do app antigo (legacy/index.html) num sandbox
   node:vm, recortando o texto do <script> por marcadores (nunca copiado a mao).
   Os testes de paridade chamam o legado e o porte TS com as mesmas entradas.

   Trechos recortados:
     - getAge, ageNumber, parseNum (uma linha cada, perto da linha 4481-4494)
     - de "function numBR(" ate "function fisList(" (7918-8425): calculadoras
       e FISIO
     - de "function serieSis(" ate "function renderAnalise(" (5441-5557):
       analise longitudinal
     - de "function pushArea(a){" ate "/* ---- marcas no corpo" (7266-7383):
       feridas e dor (FER_*, DOR_*, ferReducao, ferQuatroSemanas...)
     - calcImc e imcCat (uma linha cada, 4495-4496)
   O legado le globais: profile (idade/sexo), SYS (registros) e Date.now().
   Aqui eles sao variaveis do sandbox, ajustadas por teste. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const CAMINHO = new URL('../../../legacy/index.html', import.meta.url);

function unico(html: string, marcador: string): number {
  const i = html.indexOf(marcador);
  if (i < 0) throw new Error('marcador não encontrado no legado: ' + marcador);
  if (html.indexOf(marcador, i + 1) >= 0) throw new Error('marcador repetido no legado: ' + marcador);
  return i;
}

/** Texto de `inicio` (inclusive) ate `fim` (exclusive). */
function trecho(html: string, inicio: string, fim: string): string {
  const a = unico(html, inicio), b = unico(html, fim);
  if (b <= a) throw new Error('trecho invertido: ' + inicio + ' .. ' + fim);
  return html.slice(a, b);
}

/** A linha inteira que contem `marcador` (funcoes de uma linha so). */
function linha(html: string, marcador: string): string {
  const i = unico(html, marcador);
  const a = html.lastIndexOf('\n', i) + 1;
  const b = html.indexOf('\n', i);
  return html.slice(a, b < 0 ? undefined : b);
}

export interface Legado {
  /** Chama uma funcao global do legado e devolve o resultado clonado para
   *  este realm (structuredClone preserva NaN, undefined, -0). */
  chamar<T = unknown>(nome: string, ...args: unknown[]): T;
  /** Avalia uma expressao no sandbox do legado (resultado clonado). */
  avaliar<T = unknown>(expr: string): T;
  /** FISIO[id].calc(v, hist), com profile e Date.now ajustados antes. */
  calcFisio(id: string, v: unknown, hist: unknown, paciente: { idade: number | null; sexo?: string | null }, agora: number): unknown;
  definirSys(sys: unknown): void;
  definirAgora(agora: number): void;
  /** O codigo-fonte recortado (para conferir que o recorte e o esperado). */
  fonte: string;
}

export function carregarLegado(): Legado {
  const html = readFileSync(CAMINHO, 'utf8');
  const partes = [
    linha(html, 'function getAge(){'),
    linha(html, 'function ageNumber(d){'),
    linha(html, 'function parseNum(s){'),
    trecho(html, 'function numBR(x,casas){', 'function fisList(id){'),
    trecho(html, 'function serieSis(id){', 'function renderAnalise(){'),
    trecho(html, 'function pushArea(a){', '/* ---- marcas no corpo'),
    linha(html, 'function calcImc(p){'),
    linha(html, 'function imcCat(v){'),
  ];
  const fonte = partes.join('\n');
  const ctx = vm.createContext({});
  vm.runInContext(
    'var profile=null, SYS={}, __agora=0;\n' +
    'Date.now=function(){return __agora;};\n' +
    fonte +
    '\nvar __calcFisio=function(id,v,hist){return FISIO[id].calc(v,hist);};',
    ctx,
    { filename: 'legacy/index.html (recorte)' },
  );
  const g = ctx as Record<string, unknown>;
  const fn = (nome: string) => {
    const f = g[nome];
    if (typeof f !== 'function') throw new Error('o legado não define a função ' + nome);
    return f as (...a: unknown[]) => unknown;
  };
  return {
    chamar: <T,>(nome: string, ...args: unknown[]) => structuredClone(fn(nome)(...args)) as T,
    avaliar: <T,>(expr: string) => structuredClone(vm.runInContext(expr, ctx)) as T,
    calcFisio(id, v, hist, paciente, agora) {
      g.profile = paciente;
      g.__agora = agora;
      return structuredClone(fn('__calcFisio')(id, v, hist));
    },
    definirSys(sys) { g.SYS = sys; },
    definirAgora(agora) { g.__agora = agora; },
    fonte,
  };
}
