/* Paridade legado x TS dos modulos por sistema FISIO.{snc,gastro,resp,cardio,renal}
   (legacy/index.html 8118-8425): campos, fonte, titulo e calc(v,hist).
   O legado le idade/sexo de `profile` e a hora de Date.now(); o porte recebe
   os mesmos valores em ctx. Dados sinteticos. */
import { afterAll, describe, expect, it } from 'vitest';
import { carregarLegado } from './legado.js';
import { compararGrade, emVolta, prng, escolher, unicos, centesimos } from './util.js';
import { FISIO, type SistemaFisio, type Valores } from '../src/index.js';
import type { Registro } from '../src/tendencia.js';

const L = carregarLegado();
let total = 0;
afterAll(() => { console.log(`[paridade-fisio] ${total} entradas comparadas`); });

const DIA = 86400000;
const AGORA = Date.UTC(2026, 5, 15, 12, 0, 0);

interface Caso { v: Valores; hist: Registro[] | null; idade: number | null; sexo: string | null }

function rodar(id: SistemaFisio, casos: Caso[]): number {
  return compararGrade(casos,
    (c) => L.calcFisio(id, c.v, c.hist, { idade: c.idade, sexo: c.sexo }, AGORA),
    (c) => FISIO[id].calc(c.v, c.hist, { idade: c.idade, sexo: c.sexo, agora: AGORA }));
}

/** Historicos sinteticos: vazio, nulo, um ponto, serie em queda rapida,
 *  serie subindo, e serie com janela curta (< 1 mes). */
function historicos(base: number, passoAno: number): Array<Registro[] | null> {
  const serie = (n: number, mesesEntre: number, inclinacao: number): Registro[] =>
    Array.from({ length: n }, (_, i) => {
      const ts = AGORA - (n - i) * mesesEntre * 30.44 * DIA;
      const anos = (ts - AGORA) / (365.25 * DIA);
      return { ts, out: { serie: base + inclinacao * anos } };
    });
  return [
    [],
    null,
    [{ ts: AGORA - 200 * DIA, out: { serie: base } }],
    serie(4, 4, -passoAno),
    serie(5, 3, passoAno),
    serie(3, 0.2, -passoAno * 20),
  ];
}

describe('paridade: FISIO', () => {
  it('titulo, fonte e campos sao os mesmos do legado', () => {
    for (const id of ['snc', 'gastro', 'resp', 'cardio', 'renal'] as const) {
      expect(FISIO[id].titulo).toBe(L.avaliar(`FISIO.${id}.titulo`));
      expect(FISIO[id].fonte).toBe(L.avaliar(`FISIO.${id}.fonte`));
      expect(FISIO[id].campos).toEqual(L.avaliar(`FISIO.${id}.campos`));
      total += 3;
    }
    expect(Object.keys(FISIO).sort()).toEqual(L.avaliar<string[]>('Object.keys(FISIO)').sort());
  });

  it('cardio.calc: PAS x PAD (cortes ±0,01) x FC', () => {
    const pas = unicos([null, NaN, 50, 90, 110, ...emVolta([120, 140, 160, 180]), 200, 250, 300]);
    const pad = unicos([null, NaN, 30, 60, 70, ...emVolta([80, 90, 100, 110]), 130, 200]);
    const fc = [null, NaN, 40, ...emVolta([60, 100]), 72, 150];
    const casos: Caso[] = [];
    for (const s of pas) for (const d of pad) for (const f of fc) casos.push({ v: { pas: s, pad: d, fc: f }, hist: [], idade: 50, sexo: 'Masculino' });
    casos.push({ v: {}, hist: null, idade: null, sexo: null });
    total += rodar('cardio', casos);
  });

  it('renal.calc: creatinina x RAC x idade x sexo x historico', () => {
    const creat = unicos([null, NaN, 0, -1, ...centesimos(0.1, 3, 7), ...emVolta([0.7, 0.9]), 4, 6, 10, 30]);
    const rac = [null, NaN, 0, ...emVolta([30, 300]), 1000];
    const idades = [null, 17, 18, 45, 70, 90];
    const sexos = [null, '', 'Feminino', 'Masculino'];
    const hs = historicos(60, 8);
    const casos: Caso[] = [];
    for (const c of creat) for (const r of rac) for (const i of idades) for (const s of sexos) for (const h of hs)
      casos.push({ v: { creat: c, rac: r }, hist: h, idade: i, sexo: s });
    total += rodar('renal', casos);
  });

  it('resp.calc: SpO2 x FR x espirometria x historico', () => {
    const spo2 = [null, NaN, 50, ...emVolta([91, 95]), 90, 100];
    const fr = [null, NaN, ...emVolta([12, 20, 24]), 30];
    const rel = [null, NaN, 0.5, ...emVolta([0.7])];
    const vef1 = [null, NaN, ...emVolta([30, 50, 80]), 100];
    const cvf = [null, ...emVolta([80]), 100];
    const hs = historicos(95, 2);
    const casos: Caso[] = [];
    for (const s of spo2) for (const f of fr) for (const r of rel) for (const v1 of vef1) for (const cv of cvf) for (const h of [hs[0]!, hs[3]!, hs[4]!])
      casos.push({ v: { spo2: s, fr: f, rel: r, vef1: v1, cvf: cv }, hist: h, idade: 60, sexo: 'Feminino' });
    total += rodar('resp', casos);
  });

  it('snc.calc: MEEM x escolaridade x Rankin x historico', () => {
    const meem = [null, NaN, ...centesimos(0, 30, 100), 26.5, 23.5];
    const esc = [null, NaN, 0, 1, 2, 3, 4];
    const rnk = [null, NaN, 0, 1, 2, 3, 4, 5, 6];
    const hs = historicos(26, 2);
    const casos: Caso[] = [];
    for (const m of meem) for (const e of esc) for (const r of rnk) for (const h of hs)
      casos.push({ v: { meem: m, esc: e, rnk: r }, hist: h, idade: 75, sexo: 'Masculino' });
    /* escolaridade fora de 0-4: o legado lanca TypeError; o porte tambem */
    casos.push({ v: { meem: 20, esc: 7, rnk: null }, hist: [], idade: 75, sexo: 'Masculino' });
    total += rodar('snc', casos);
  });

  it('gastro.calc: 40 000 combinacoes sorteadas dos cortes (R, FIB-4, Child-Pugh, MELD 3.0)', () => {
    const r = prng(8176);
    const op = {
      tgp: [null, NaN, 10, 39, 40, 41, 119.99, 120, 120.01, 199.99, 200, 200.01, 400, 2000],
      tgo: [null, 0, 20, 40, 80, 300],
      fa: [null, 60, 119, 120, 121, 239.99, 240, 240.01, 400],
      ltgp: [null, 0, 35, 40, 50],
      lfa: [null, 0, 100, 120],
      plaq: [null, 0, 40, 90, 150, 250],
      bt: [null, 0.5, 1, 1.99, 2, 2.01, 2.99, 3, 3.01, 6],
      alb: [null, 1.2, 2.79, 2.8, 2.81, 3.49, 3.5, 3.51, 4.2],
      inr: [null, 0.9, 1.69, 1.7, 1.71, 2.19, 2.2, 2.21, 2.29, 2.3, 2.31, 3],
      nav: [null, 120, 124.99, 125, 130, 137, 137.01, 145],
      crt: [null, 0.6, 1, 2.99, 3, 3.01, 5],
      asc: [null, 0, 1, 2],
      enc: [null, 0, 1, 2],
    } as const;
    const idades = [null, 10, 17, 18, 40, 64, 65, 66, 80];
    const casos: Caso[] = [];
    for (let k = 0; k < 40000; k++) {
      const v: Valores = {};
      for (const [chave, lista] of Object.entries(op)) v[chave] = escolher(r, lista as readonly (number | null)[]);
      casos.push({ v, hist: [], idade: escolher(r, idades), sexo: escolher(r, [null, 'Feminino', 'Masculino']) });
    }
    total += rodar('gastro', casos);
  });
});
