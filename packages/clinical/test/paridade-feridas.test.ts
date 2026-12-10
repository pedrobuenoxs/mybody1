/* Paridade legado x TS de feridas, dor e IMC (legacy/index.html 7266-7383 e
   4495-4496). Entradas sinteticas: grades densas com os cortes ±0,01 e
   achados aleatorios com semente. Nenhum dado real. */
import { afterAll, describe, expect, it } from 'vitest';
import { carregarLegado } from './legado.js';
import { centesimos, compararGrade, emVolta, escolher, prng, unicos } from './util.js';
import * as C from '../src/index.js';

const L = carregarLegado();
let total = 0;
afterAll(() => { console.log(`[paridade-feridas] ${total} entradas comparadas`); });

const DIA = 86400000;
const T0 = Date.UTC(2026, 2, 1, 12, 0, 0);

describe('paridade: definicoes', () => {
  it('FER_TECIDO, FER_EXSUD, FER_ETIO, DOR_CARATER, DOR_PADRAO, DOR_NEURO iguais ao legado', () => {
    expect(C.FER_TECIDO).toEqual(L.avaliar('FER_TECIDO'));
    expect(C.FER_EXSUD).toEqual(L.avaliar('FER_EXSUD'));
    expect(C.FER_ETIO).toEqual(L.avaliar('FER_ETIO'));
    expect(C.DOR_CARATER).toEqual(L.avaliar('DOR_CARATER'));
    expect(C.DOR_PADRAO).toEqual(L.avaliar('DOR_PADRAO'));
    expect(C.DOR_NEURO).toEqual(L.avaliar('DOR_NEURO'));
    total += 6;
  });
});

describe('paridade: PUSH 3.0', () => {
  it('pushArea: 0 a 30 cm² de 0,01 em 0,01, cortes ±0,01, vaos e extremos', () => {
    const cortes = [0.3, 0.6, 0.7, 1.0, 1.1, 2.0, 2.1, 3.0, 3.1, 4.0, 4.1, 8.0, 8.1, 12.0, 12.1, 24.0, 24.1];
    const xs = unicos([...centesimos(0, 30), ...emVolta(cortes), 0.65, 1.05, 0.001, -0.01, -5, NaN, Infinity, -Infinity, 1e6, null, undefined]);
    total += compararGrade(xs, (a) => L.chamar('pushArea', a), (a) => C.pushArea(a as number));
  });

  it('ferArea e ferPush: comprimento x largura x tecido x exsudato', () => {
    const med = [null, undefined, 0, 0.1, 0.29, 0.5, 0.55, 0.6, 0.7, 1, 1.05, 1.1, 2, 3.3, 4.9, 5, 10, 24.01, 60, -1, NaN];
    const tec = [null, undefined, 0, 1, 2, 3, 4];
    const exs = [null, undefined, 0, 1, 2, 3];
    const casos: Array<C.RegistroFerida | null> = [null];
    for (const comp of med) for (const larg of med) for (const tecido of tec) for (const exsudato of exs)
      casos.push({ comp, larg, tecido, exsudato });
    total += compararGrade(casos, (r) => L.chamar('ferArea', r), (r) => C.ferArea(r));
    total += compararGrade(casos, (r) => L.chamar('ferPush', r), (r) => C.ferPush(r));
  });

  it('etioNome', () => {
    const ks = [...C.FER_ETIO.map((e) => e[0]), 'x', '', null, undefined, 'Pressão'];
    total += compararGrade(ks, (k) => L.chamar('etioNome', k), (k) => C.etioNome(k));
  });
});

describe('paridade: dor', () => {
  it('dorFaixa: -1 a 11 de 0,01 em 0,01, cortes 0/3/6 ±0,01, nulos e NaN', () => {
    const xs = unicos([...centesimos(-1, 11), ...emVolta([0, 3, 6]), null, undefined, NaN, Infinity]);
    total += compararGrade(xs, (n) => L.chamar('dorFaixa', n), (n) => C.dorFaixa(n as number | null));
  });

  it('dorCarNome, dorPadNome', () => {
    const ks = [...C.DOR_CARATER.map((e) => e[0]), ...C.DOR_PADRAO.map((e) => e[0]), 'x', '', null, undefined];
    total += compararGrade(ks, (k) => L.chamar('dorCarNome', k), (k) => C.dorCarNome(k));
    total += compararGrade(ks, (k) => L.chamar('dorPadNome', k), (k) => C.dorPadNome(k));
  });

  it('dorNeuro: todos os subconjuntos do carater', () => {
    const chaves = C.DOR_CARATER.map((e) => e[0]);
    const casos: Array<{ carater?: string[] | null } | null> = [null, {}, { carater: null }, { carater: [] }, { carater: ['x'] }];
    for (let m = 0; m < 1 << chaves.length; m++) casos.push({ carater: chaves.filter((_, i) => m & (1 << i)) });
    total += compararGrade(casos, (r) => L.chamar('dorNeuro', r), (r) => C.dorNeuro(r));
  });
});

/** Achados sinteticos: n registros fora de ordem, alguns sem ts ou sem medida. */
function achadosAleatorios(semente: number, n: number): Array<C.AchadoCorpo<C.RegistroFerida & C.RegistroDor>> {
  const r = prng(semente);
  const out: Array<C.AchadoCorpo<C.RegistroFerida & C.RegistroDor>> = [];
  const dias = [0, 1, 7, 14, 17, 17.99, 18, 18.01, 21, 27, 28, 29, 35, 37.99, 38, 38.01, 39, 45, 60, 90];
  for (let k = 0; k < n; k++) {
    const nr = Math.floor(r() * 6);
    const regs: Array<C.RegistroFerida & C.RegistroDor> = [];
    for (let i = 0; i < nr; i++) {
      const reg: C.RegistroFerida & C.RegistroDor = {};
      if (r() > 0.05) reg.ts = T0 + escolher(r, dias) * DIA;
      if (r() > 0.1) reg.comp = escolher(r, [0, 0.4, 1, 1.5, 2, 3, 4.2, 5, 6.5, 10, 12]);
      if (r() > 0.1) reg.larg = escolher(r, [0, 0.4, 1, 1.5, 2, 2.5, 3, 5, 8]);
      if (r() > 0.1) reg.tecido = Math.floor(r() * 5);
      if (r() > 0.1) reg.exsudato = Math.floor(r() * 4);
      reg.infec = r() < 0.15;
      if (r() > 0.1) reg.nrs = Math.floor(r() * 11);
      if (r() > 0.5) reg.carater = C.DOR_CARATER.filter(() => r() < 0.3).map((e) => e[0]);
      regs.push(reg);
    }
    const a: C.AchadoCorpo<C.RegistroFerida & C.RegistroDor> = {
      tipo: escolher(r, ['ferida', 'dor', undefined]),
      etiologia: escolher(r, ['diabetica', 'pressao', 'venosa', null]),
      fechado: r() < 0.1 ? '2026-04-01' : null,
      inicio: escolher(r, ['2026-01-15', '2026-03-01', '2027-01-01', '', undefined, 'lixo']),
    };
    if (r() > 0.03) a.registros = regs;
    out.push(a);
  }
  return out;
}

describe('paridade: series de feridas e dor', () => {
  const achados = achadosAleatorios(20261210, 4000);

  it('ferRegs, ferUltimo, ferCor', () => {
    total += compararGrade(achados, (a) => L.chamar('ferRegs', a), (a) => C.ferRegs(a));
    total += compararGrade(achados, (a) => L.chamar('ferUltimo', a), (a) => C.ferUltimo(a));
    total += compararGrade(achados, (a) => L.chamar('ferCor', a), (a) => C.ferCor(a));
  });

  it('ferCor: dor com NRS 0 a 10 e PUSH 0 a 17 (cortes 7 e 12) com e sem infeccao', () => {
    const casos: C.AchadoCorpo<C.RegistroFerida & C.RegistroDor>[] = [];
    for (let n = -1; n <= 11; n += 0.5) casos.push({ tipo: 'dor', registros: [{ ts: T0, nrs: n }] });
    for (const comp of [0.2, 0.5, 1, 1.5, 2.5, 3.5, 6, 10, 20, 30]) for (let t = 0; t <= 4; t++) for (let e = 0; e <= 3; e++)
      for (const infec of [false, true]) casos.push({ tipo: 'ferida', registros: [{ ts: T0, comp, larg: 1, tecido: t, exsudato: e, infec }] });
    total += compararGrade(casos, (a) => L.chamar('ferCor', a), (a) => C.ferCor(a));
  });

  it('ferReducao (ate o ultimo e ate cada registro), ferQuatroSemanas, dorDelta', () => {
    total += compararGrade(achados, (a) => L.chamar('ferReducao', a), (a) => C.ferReducao(a));
    total += compararGrade(achados, (a) => L.chamar('ferQuatroSemanas', a), (a) => C.ferQuatroSemanas(a));
    total += compararGrade(achados, (a) => L.chamar('dorDelta', a), (a) => C.dorDelta(a));
    const pares: Array<[C.AchadoCorpo, C.RegistroFerida | undefined]> = [];
    for (const a of achados.slice(0, 800)) for (const r of [undefined, ...(a.registros || [])]) pares.push([a, r]);
    total += compararGrade(pares, ([a, r]) => L.chamar('ferReducao', a, r), ([a, r]) => C.ferReducao(a, r));
  });

  it('ferQuatroSemanas: a janela 18-38 dias de 0,01 em 0,01 dia', () => {
    const casos: C.AchadoCorpo[] = [];
    for (const d of unicos([...centesimos(0, 50, 5), ...emVolta([18, 28, 38])])) {
      casos.push({ registros: [{ ts: T0, comp: 4, larg: 2.5 }, { ts: T0 + d * DIA, comp: 3, larg: 2 }] });
      /* empate a 28 ± d: fica o mais antigo */
      casos.push({ registros: [{ ts: T0, comp: 4, larg: 2.5 }, { ts: T0 + (28 + d / 10) * DIA, comp: 2, larg: 2 }, { ts: T0 + (28 - d / 10) * DIA, comp: 3, larg: 2 }] });
    }
    total += compararGrade(casos, (a) => L.chamar('ferQuatroSemanas', a), (a) => C.ferQuatroSemanas(a));
  });

  it('ferDias: inicio x agora', () => {
    const inicios = ['2026-01-15', '2026-03-01', '2026-03-02', '2027-01-01', '', undefined, null, 'lixo'];
    const agoras = [T0 - DIA, T0, T0 + 0.49 * DIA, T0 + 0.51 * DIA, T0 + 100 * DIA];
    const casos: Array<[C.AchadoCorpo | null, number]> = [[null, T0]];
    for (const i of inicios) for (const t of agoras) casos.push([{ inicio: i }, t]);
    total += compararGrade(casos, ([a, t]) => { L.definirAgora(t); return L.chamar('ferDias', a); }, ([a, t]) => C.ferDias(a, t));
  });

  it('achado nulo: os dois lados lancam o mesmo erro', () => {
    for (const f of ['ferRegs', 'ferUltimo', 'ferCor', 'ferReducao', 'ferQuatroSemanas', 'dorDelta'] as const) {
      total += compararGrade([null], (a) => L.chamar(f, a), (a) => (C[f] as (x: unknown) => unknown)(a));
    }
  });
});

describe('paridade: IMC', () => {
  it('calcImc: peso x altura (numero e texto com virgula)', () => {
    const pesos = [null, undefined, '', 0, '0', 3.5, 40, '58,5', 70, '70', 82.4, 120, 200, 'abc', -10];
    const alturas = [null, undefined, '', 0, 50, 120, '150', 160, '172,5', 175, 190, 1.75, '1,75', 'x'];
    const casos: Array<{ peso?: unknown; altura?: unknown }> = [{}];
    for (const peso of pesos) for (const altura of alturas) casos.push({ peso, altura });
    total += compararGrade(casos, (p) => L.chamar('calcImc', p), (p) => C.calcImc(p));
    total += compararGrade([null], (p) => L.chamar('calcImc', p), (p) => C.calcImc(p as never));
  });

  it('imcCat: 10 a 45 de 0,01 em 0,01, cortes 18,5/25/30 ±0,01, NaN e nulo', () => {
    const xs = unicos([...centesimos(10, 45), ...emVolta([18.5, 25, 30]), NaN, null, -1, Infinity]);
    total += compararGrade(xs, (v) => L.chamar('imcCat', v), (v) => C.imcCat(v as number));
  });
});
