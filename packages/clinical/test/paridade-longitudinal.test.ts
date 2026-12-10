/* Paridade legado x TS da analise longitudinal (legacy/index.html 5441-5557):
   serieSis, emDias, achadoLRA, achadosDRC, achadosVariacao,
   analiseLongitudinal. Prontuarios sinteticos sorteados. */
import { afterAll, describe, it } from 'vitest';
import { carregarLegado } from './legado.js';
import { compararGrade, prng, escolher } from './util.js';
import * as C from '../src/index.js';

const L = carregarLegado();
let total = 0;
afterAll(() => { console.log(`[paridade-longitudinal] ${total} entradas comparadas`); });

const DIA = 86400000;
const HORA = 3600000;
const T0 = Date.UTC(2025, 0, 10, 9, 0, 0);

/** Um prontuario sintetico: renal com creatinina e TFG, e outros sistemas
 *  com uma serie numerica qualquer. Inclui lixo que o legado tolera. */
function sistemaSorteado(r: () => number): C.Sistemas {
  const sys: C.Sistemas = {};
  const nRenal = Math.floor(r() * 8);
  const fis: Array<C.Registro | null> = [];
  let t = T0 + Math.floor(r() * 30) * DIA;
  let creat = escolher(r, [0.6, 0.8, 1, 1.2, 1.5, 2, 3]);
  for (let i = 0; i < nRenal; i++) {
    t += escolher(r, [6 * HORA, 20 * HORA, 30 * HORA, 47 * HORA, 48 * HORA, 49 * HORA, 3 * DIA, 7 * DIA, 8 * DIA, 60 * DIA, 120 * DIA]);
    creat = Math.max(0.2, Math.round((creat + escolher(r, [-0.3, -0.1, 0, 0.1, 0.29, 0.3, 0.31, 0.5, 1, creat, 2 * creat])) * 100) / 100);
    const serie = Math.round(escolher(r, [120, 95, 90, 75, 60, 59, 45, 44, 30, 29, 15, 14, 8]) * 100 - r() * 300) / 100;
    const tipo = r();
    if (tipo < 0.04) fis.push(null);
    else if (tipo < 0.08) fis.push({ v: { creat }, out: { serie } });
    else if (tipo < 0.12) fis.push({ ts: t, v: { creat: String(creat).replace('.', ',') }, out: { serie } });
    else if (tipo < 0.16) fis.push({ ts: t, v: { creat: null }, out: { serie: NaN } });
    else fis.push({ ts: t, v: { creat }, out: { serie, principal: { rot: 'TFG estimada', un: 'mL/min/1,73 m²', val: '' } } });
  }
  /* ordem de insercao embaralhada as vezes: serieSis ordena por ts */
  if (r() < 0.2) fis.reverse();
  sys.renal = { fis };
  for (const id of ['cardio', 'resp', 'snc']) {
    if (r() < 0.3) continue;
    const n = Math.floor(r() * 4);
    const lista: C.Registro[] = [];
    let tt = T0;
    for (let i = 0; i < n; i++) {
      tt += escolher(r, [HORA, DIA, 59 * DIA, 60 * DIA, 400 * DIA, 800 * DIA]);
      const serie = escolher(r, [0, 0, 100, 140, 140, 96.5, 26]);
      lista.push({ ts: tt, out: { serie, principal: r() < 0.7 ? { rot: id + ' rot', un: r() < 0.5 ? 'mmHg' : '' } : null } });
    }
    sys[id] = r() < 0.1 ? { fis: null } : { fis: lista };
  }
  if (r() < 0.05) sys.gastro = null;
  return sys;
}

describe('paridade: analise longitudinal', () => {
  const r = prng(5429);
  const prontuarios = Array.from({ length: 6000 }, () => sistemaSorteado(r));

  for (const nome of ['achadoLRA', 'achadosDRC', 'achadosVariacao', 'analiseLongitudinal'] as const) {
    it(`${nome} em 6000 prontuarios sinteticos`, () => {
      total += compararGrade(prontuarios,
        (s) => { L.definirSys(s); return L.chamar(nome); },
        (s) => (C[nome] as (x: C.Sistemas) => unknown)(s));
    });
  }

  it('serieSis', () => {
    total += compararGrade(prontuarios.slice(0, 2000),
      (s) => { L.definirSys(s); return L.chamar('serieSis', 'renal'); },
      (s) => C.serieSis(s, 'renal'));
  });

  it('emDias, de 0 a 5 anos', () => {
    const e: number[] = [];
    for (let h = 0; h <= 72; h++) e.push(h * HORA);
    for (let d = 0; d <= 5 * 366; d++) e.push(d * DIA, d * DIA + 12 * HORA, d * DIA - 1);
    total += compararGrade(e, (ms) => L.chamar('emDias', ms), (ms) => C.emDias(ms));
  });
});
