/* Paridade legado x TS das calculadoras (legacy/index.html 4494, 7918-8116).
   Grades densas, incluindo cada corte exato e ±0,01. Dados sinteticos. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { carregarLegado } from './legado.js';
import { centesimos, compararGrade, emVolta, prng, unicos, escolher } from './util.js';
import * as C from '../src/index.js';

const L = carregarLegado();
let total = 0;
afterAll(() => { console.log(`[paridade-calculadoras] ${total} entradas comparadas`); });

const AGORA = Date.UTC(2026, 5, 15, 12, 0, 0);
beforeAll(() => { vi.spyOn(Date, 'now').mockReturnValue(AGORA); L.definirAgora(AGORA); });

describe('paridade: calculadoras do legado', () => {
  it('o recorte do legado contem as funcoes esperadas', () => {
    for (const nome of ['parseNum', 'numBR', 'tfgCkdEpi2021', 'estagioG', 'categoriaA', 'classePA', 'classeFC',
      'tendenciaAno', 'classeSpO2', 'classeFR', 'gradGOLD', 'piorStatus', 'valorR', 'fib4', 'classeFib4',
      'childPugh', 'meld3', 'meemFaixa', 'classeRankin', 'serieSis', 'emDias', 'achadoLRA', 'achadosDRC',
      'achadosVariacao', 'analiseLongitudinal']) {
      expect(L.fonte).toContain('function ' + nome + '(');
    }
  });

  it('o comparador acusa uma diferenca (controle do proprio teste)', () => {
    expect(() => compararGrade([89.99, 90], (t) => L.chamar('estagioG', t), (t) => C.estagioG(t + 0.01))).toThrow();
  });

  it('parseNum (virgula decimal)', () => {
    const e: unknown[] = ['1,5', '1.5', '1,5,3', ' 2,0 ', '', null, undefined, 0, '0', '0,0', 'abc', '1.234,56',
      '-3,2', '12,', ',5', '1e3', '1,2e2', 'Infinity', '7 mg', 5, 5.25, false, true, '  ', '٣'];
    total += compararGrade(e, (x) => L.chamar('parseNum', x), (x) => C.parseNum(x));
  });

  it('numBR', () => {
    const xs = [null, undefined, NaN, 0, -0, 1, -1, 0.5, 1.5, 2.5, -2.5, -0.5, 1.005, 1.045, 1.25, 1.35, 2.675,
      99.995, 123456.789, -12.345, 1e-7, 0.05, 0.15, ...centesimos(-5, 5, 7)];
    const e = xs.flatMap((x) => [0, 1, 2, 3].map((c) => [x, c] as const));
    total += compararGrade(e, ([x, c]) => L.chamar('numBR', x, c), ([x, c]) => C.numBR(x as number, c));
  });

  it('tfgCkdEpi2021 (CKD-EPI 2021) sobre creatinina x idade x sexo', () => {
    const creat = unicos([...centesimos(0.1, 6, 3), ...emVolta([0.7, 0.9]), 8, 10, 15, 20, 30]);
    const idades = [18, 19, 25, 30, 40, 50, 60, 65, 70, 80, 90, 100];
    const e = creat.flatMap((c) => idades.flatMap((i) => [true, false].map((f) => [c, i, f] as const)));
    total += compararGrade(e, ([c, i, f]) => L.chamar('tfgCkdEpi2021', c, i, f), ([c, i, f]) => C.tfgCkdEpi2021(c, i, f));
  });

  it('estagioG (KDIGO), 0 a 130 de 0,01 em 0,01', () => {
    const e = [...centesimos(-1, 130), NaN];
    total += compararGrade(e, (t) => L.chamar('estagioG', t), (t) => C.estagioG(t));
  });

  it('categoriaA (KDIGO), 0 a 400 de 0,01 em 0,01, mais 5000 e vazios', () => {
    const e = [...centesimos(0, 400), 5000, 20000, null, undefined, NaN];
    total += compararGrade(e, (x) => L.chamar('categoriaA', x), (x) => C.categoriaA(x));
  });

  it('KDIGO_RISCO e RISCO_ST sao a mesma tabela', () => {
    expect(C.KDIGO_RISCO).toEqual(L.avaliar('KDIGO_RISCO'));
    expect(C.RISCO_ST).toEqual(L.avaliar('RISCO_ST'));
    total += 2;
  });

  it('classePA (Diretriz Brasileira 2025), PAS x PAD com cortes ±0,01', () => {
    const pas = unicos([...Array.from({ length: 51 }, (_, i) => 50 + i * 5), ...emVolta([120, 140, 160, 180])]);
    const pad = unicos([...Array.from({ length: 35 }, (_, i) => 30 + i * 5), ...emVolta([80, 90, 100, 110])]);
    const e = pas.flatMap((s) => pad.map((d) => [s, d] as const));
    total += compararGrade(e, ([s, d]) => L.chamar('classePA', s, d), ([s, d]) => C.classePA(s, d));
  });

  it('classeFC', () => {
    const e = [...centesimos(20, 250, 3), ...emVolta([60, 100]), null, undefined, NaN];
    total += compararGrade(e, (x) => L.chamar('classeFC', x), (x) => C.classeFC(x));
  });

  it('classeSpO2, 50 a 100 de 0,01 em 0,01', () => {
    const e = [...centesimos(50, 100), null, undefined, NaN];
    total += compararGrade(e, (x) => L.chamar('classeSpO2', x), (x) => C.classeSpO2(x));
  });

  it('classeFR, 5 a 60 de 0,01 em 0,01', () => {
    const e = [...centesimos(5, 60), null, undefined, NaN];
    total += compararGrade(e, (x) => L.chamar('classeFR', x), (x) => C.classeFR(x));
  });

  it('gradGOLD, 0 a 160 de 0,01 em 0,01', () => {
    const e = [...centesimos(0, 160), NaN];
    total += compararGrade(e, (x) => L.chamar('gradGOLD', x), (x) => C.gradGOLD(x));
  });

  it('piorStatus', () => {
    const s = [undefined, null, 'ok', 'warn', 'alert'] as const;
    const e = s.flatMap((a) => s.flatMap((b) => s.map((c) => [a, b, c])));
    e.push([], ['alert'], ['warn', 'ok']);
    total += compararGrade(e, (xs) => L.chamar('piorStatus', ...xs), (xs) => C.piorStatus(...(xs as C.Status[])));
  });

  it('valorR (EASL 2019), com R exatamente 2 e 5 e ±0,01', () => {
    const e: Array<[unknown, unknown, unknown, unknown]> = [];
    const tgps = [null, 0, 10, 39, 40, 41, 80, 119, 120, 121, 199, 200, 201, 400, 1000, 5000];
    const fas = [null, 0, 60, 119, 120, 121, 240, 360, 600];
    for (const t of tgps) for (const f of fas) for (const lt of [40, 35, 0, null, -1]) for (const lf of [120, 100, 0, null]) e.push([t, f, lt, lf]);
    /* R exatamente 2 e 5 (e logo acima/abaixo) com LSN 40 / 120: FA 120 -> 1×,
       entao TGP = R × 40. */
    for (const R of emVolta([2, 5])) e.push([R * 40, 120, 40, 120]);
    for (const R of emVolta([2, 5])) e.push([Math.round(R * 4000) / 100, 120, 40, 120]);
    total += compararGrade(e, (a) => L.chamar('valorR', ...a), (a) => C.valorR(...(a as [number, number, number, number])));
  });

  it('fib4 e classeFib4 (Sterling 2006, AASLD 2023)', () => {
    const e: Array<[unknown, unknown, unknown, unknown]> = [];
    for (const idade of [null, 17, 18, 35, 50, 64, 65, 66, 80]) for (const tgo of [null, 0, 20, 40, 80, 200])
      for (const tgp of [null, 0, 15, 36, 100]) for (const plaq of [null, 0, 50, 150, 300]) e.push([idade, tgo, tgp, plaq]);
    total += compararGrade(e, (a) => L.chamar('fib4', ...a), (a) => C.fib4(...(a as [number, number, number, number])));
    const f = unicos([...centesimos(0, 6), ...emVolta([1.3, 2.0, 2.67])]);
    const e2 = f.flatMap((x) => [null, undefined, 30, 64, 65, 65.01, 66, 90].map((i) => [x, i] as const));
    total += compararGrade(e2, ([x, i]) => L.chamar('classeFib4', x, i), ([x, i]) => C.classeFib4(x, i));
  });

  it('childPugh (Pugh 1973 / INR), cada corte ±0,01', () => {
    const bt = unicos([null, 0.5, 1, ...emVolta([2, 3]), 5, 10]);
    const alb = unicos([null, 1.5, ...emVolta([2.8, 3.5]), 4.5]);
    const inr = unicos([null, 1, ...emVolta([1.7, 2.2, 2.3]), 2.25, 3]);
    const g = [null, 0, 1, 2, 3, 1.5, -1];
    const e: unknown[][] = [];
    for (const b of bt) for (const a of alb) for (const i of inr) for (const as of g) for (const en of [null, 0, 1, 2, 3]) e.push([b, a, i, as, en]);
    total += compararGrade(e, (a) => L.chamar('childPugh', ...a), (a) => C.childPugh(...(a as [number, number, number, number, number])));
  });

  it('meld3 (MELD 3.0 / OPTN), limites e cortes ±0,01', () => {
    const bt = [null, 0.3, ...emVolta([1]), 2, 5, 20, 40];
    const inr = [null, 0.8, ...emVolta([1]), 1.5, 2.5, 4];
    const cr = [null, 0.5, ...emVolta([1, 3]), 2, 5, 10];
    const alb = [null, 1, ...emVolta([1.5, 3.5]), 2.5, 5];
    const na = [null, 110, ...emVolta([125, 137]), 131, 150];
    const e: unknown[][] = [];
    for (const b of bt) for (const i of inr) for (const c of cr) for (const a of alb) for (const n of na) for (const f of [true, false]) e.push([b, i, c, a, n, f]);
    total += compararGrade(e, (a) => L.chamar('meld3', ...a), (a) => C.meld3(...(a as [number, number, number, number, number, boolean])));
  });

  it('meemFaixa (Brucki 2003)', () => {
    const pts = [null, ...centesimos(0, 30, 50), 23.5, 22.5, 25.5];
    const esc = [null, 0, 1, 2, 3, 4, 5, 1.5, -1];
    const e = pts.flatMap((p) => esc.map((s) => [p, s] as const));
    total += compararGrade(e, ([p, s]) => L.chamar('meemFaixa', p, s), ([p, s]) => C.meemFaixa(p, s));
  });

  it('classeRankin (van Swieten 1988)', () => {
    const e = [null, undefined, 0, 1, 2, 3, 4, 5, 6, 7, 1.5, -1];
    total += compararGrade(e, (x) => L.chamar('classeRankin', x), (x) => C.classeRankin(x));
  });

  it('MEEM_MEDIANA, MEEM_ESC, RANKIN, PIOR sao as mesmas tabelas', () => {
    expect(C.MEEM_MEDIANA).toEqual(L.avaliar('MEEM_MEDIANA'));
    expect(C.MEEM_ESC).toEqual(L.avaliar('MEEM_ESC'));
    expect(C.RANKIN).toEqual(L.avaliar('RANKIN'));
    expect(C.PIOR).toEqual(L.avaliar('PIOR'));
    total += 4;
  });

  it('tendenciaAno: 2000 series sinteticas (inclui pontos sem data, NaN, janela < 1 mes)', () => {
    const r = prng(20261210);
    const e: Array<[unknown, unknown, unknown]> = [];
    for (let k = 0; k < 2000; k++) {
      const n = Math.floor(r() * 7);
      const hist: unknown[] = [];
      let t = AGORA - Math.floor(r() * 3 * 365) * 86400000;
      for (let j = 0; j < n; j++) {
        t += Math.floor(r() * 120 * 86400000);
        const tipo = r();
        if (tipo < 0.05) hist.push(null);
        else if (tipo < 0.1) hist.push({ ts: t });
        else if (tipo < 0.13) hist.push({ ts: t, out: { serie: NaN } });
        else if (tipo < 0.16) hist.push({ out: { serie: 50 } });
        else hist.push({ ts: t, out: { serie: Math.round(r() * 12000) / 100 } });
      }
      const atual = escolher(r, [null, undefined, NaN, 40, 55.5, 90, 120]);
      const ts = escolher(r, [null, 0, AGORA, t + 86400000, t + 10 * 86400000]);
      e.push([hist, atual, ts]);
    }
    total += compararGrade(e, (a) => L.chamar('tendenciaAno', ...a),
      (a) => C.tendenciaAno(...(a as Parameters<typeof C.tendenciaAno>)));
  });
});
