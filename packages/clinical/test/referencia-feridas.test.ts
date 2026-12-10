/* Valores de referencia das fontes primarias para feridas, dor e IMC, com a
   fonte no nome do teste, e series sinteticas da regra de 4 semanas
   (Sheehan 2003). Nenhum dado real. */
import { describe, expect, it } from 'vitest';
import * as C from '../src/index.js';

const DIA = 86400000;
const T0 = Date.UTC(2026, 2, 1, 12, 0, 0);

describe('PUSH Tool 3.0 (NPUAP 1998, ficha oficial)', () => {
  it('PUSH 3.0: subescore de area, um valor de cada faixa (0 a 10)', () => {
    const casos: Array<[number, number]> = [
      [0, 0], [0.1, 1], [0.29, 1], [0.3, 2], [0.6, 2], [0.7, 3], [1.0, 3], [1.1, 4], [2.0, 4],
      [2.1, 5], [3.0, 5], [3.1, 6], [4.0, 6], [4.1, 7], [8.0, 7], [8.1, 8], [12.0, 8],
      [12.1, 9], [24.0, 9], [24.1, 10], [100, 10],
    ];
    for (const [a, s] of casos) expect([a, C.pushArea(a)]).toEqual([a, s]);
  });
  it('PUSH 3.0: vaos da ficha (0,6-0,7; 1,0-1,1) caem na faixa de cima, como no legado', () => {
    expect(C.pushArea(0.65)).toBe(3);
    expect(C.pushArea(1.05)).toBe(4);
  });
  it('PUSH 3.0: exsudato 0-3 e tecido 0-4 na ordem da ficha', () => {
    expect(C.FER_EXSUD).toEqual(['Nenhum', 'Leve', 'Moderado', 'Grande']);
    expect(C.FER_TECIDO).toEqual(['Fechada (epitelizada)', 'Epitelial', 'Granulação', 'Esfacelo', 'Necrose']);
  });
  it('PUSH 3.0: 4,2 × 2,5 cm = 10,5 cm² (8) + exsudato moderado (2) + granulacao (2) = 12', () => {
    const r = { comp: 4.2, larg: 2.5, exsudato: 2, tecido: 2 };
    expect(C.ferArea(r)).toBeCloseTo(10.5, 10);
    expect(C.ferPush(r)).toBe(12);
    expect(C.ferTextoArea(r)).toBe('4,2 × 2,5 cm = 10,5 cm²');
  });
  it('PUSH 3.0: maximo 17 (area > 24, exsudato grande, necrose)', () => {
    expect(C.ferPush({ comp: 5, larg: 5, exsudato: 3, tecido: 4 })).toBe(17);
  });
  it('PUSH 3.0: sem area, exsudato ou tecido nao ha total', () => {
    expect(C.ferPush({ comp: 1, larg: 1, exsudato: null, tecido: 1 })).toBeNull();
    expect(C.ferPush({ comp: 1, larg: null, exsudato: 1, tecido: 1 })).toBeNull();
  });
});

describe('Sheehan P et al., Diabetes Care 2003;26:1879 — reducao de area em 4 semanas (series sinteticas)', () => {
  const ferida = (etiologia: string, pontos: Array<[number, number, number]>): C.AchadoCorpo => ({
    etiologia,
    registros: pontos.map(([d, comp, larg]) => ({ ts: T0 + d * DIA, comp, larg, tecido: 2, exsudato: 1 })),
  });

  it('Sheehan 2003: 10 -> 4 cm² em 28 dias = 60% de reducao, acima dos 53%', () => {
    const S = C.ferSheehan(ferida('diabetica', [[0, 4, 2.5], [28, 2, 2]]))!;
    expect(S.pct).toBeCloseTo(60, 10);
    expect(S.dias).toBe(28);
    expect(S.acima).toBe(true);
    expect(C.ferTextoSheehan(S)).toBe('Em 4 semanas a área reduziu 60%. Acima dos 53% que, em úlcera de pé diabético, ' +
      'separaram quem cicatrizou em 12 semanas (58%) de quem não cicatrizou (9%).');
  });
  it('Sheehan 2003: 10 -> 6 cm² em 28 dias = 40%, abaixo dos 53%', () => {
    const S = C.ferSheehan(ferida('diabetica', [[0, 4, 2.5], [28, 3, 2]]))!;
    expect(S.pct).toBeCloseTo(40, 10);
    expect(S.acima).toBe(false);
    expect(C.ferTextoSheehan(S)).toMatch(/^Em 4 semanas a área reduziu 40%\. Abaixo dos 53%/);
  });
  it('Sheehan 2003: corte em 53% (100 -> 47 cm² acima; 100 -> 47,01 abaixo), como o legado (>=)', () => {
    expect(C.ferSheehan(ferida('diabetica', [[0, 10, 10], [28, 47, 1]]))!.acima).toBe(true);
    expect(C.ferSheehan(ferida('diabetica', [[0, 10, 10], [28, 47.01, 1]]))!.acima).toBe(false);
  });
  it('Sheehan 2003: area que aumenta aparece como aumento', () => {
    const S = C.ferSheehan(ferida('diabetica', [[0, 2, 2], [28, 3, 2]]))!;
    expect(S.pct).toBeCloseTo(-50, 10);
    expect(C.ferTextoSheehan(S)).toMatch(/^Em 4 semanas a área aumentou 50%\. Abaixo/);
  });
  it('Sheehan 2003: so em pe diabetico (populacao do estudo)', () => {
    for (const e of ['pressao', 'venosa', 'arterial', 'cirurgica', 'trauma', 'outra', '']) {
      expect(C.ferSheehan(ferida(e, [[0, 4, 2.5], [28, 2, 2]]))).toBeNull();
    }
  });
  it('janela 18 a 38 dias: dia 17 e dia 39 nao valem; 18 e 38 valem', () => {
    expect(C.ferQuatroSemanas(ferida('diabetica', [[0, 4, 2.5], [17, 2, 2]]))).toBeNull();
    expect(C.ferQuatroSemanas(ferida('diabetica', [[0, 4, 2.5], [18, 2, 2]]))!.dias).toBe(18);
    expect(C.ferQuatroSemanas(ferida('diabetica', [[0, 4, 2.5], [38, 2, 2]]))!.dias).toBe(38);
    expect(C.ferQuatroSemanas(ferida('diabetica', [[0, 4, 2.5], [39, 2, 2]]))).toBeNull();
  });
  it('serie semanal de 12 semanas: usa a medida do dia 28, nao a ultima', () => {
    /* area cai 10% da inicial por semana: 10, 9, 8, ... cm² */
    const pts: Array<[number, number, number]> = [];
    for (let s = 0; s <= 9; s++) pts.push([s * 7, 10 - s, 1]);
    const a = ferida('diabetica', pts);
    const S = C.ferSheehan(a)!;
    expect(S.dias).toBe(28);
    expect(S.a0).toBe(10);
    expect(S.a1).toBe(6);
    expect(S.pct).toBeCloseTo(40, 10);
    const R = C.ferReducao(a)!;
    expect(R.dias).toBe(63);
    expect(R.pct).toBeCloseTo(90, 10);
    expect(C.ferTextoReducao(R)).toBe('Área com redução de 90% em 63 dias (10,0 → 1,0 cm²).');
  });
  it('mais de um ponto na janela: o mais perto de 28 dias; empate fica com o mais antigo', () => {
    expect(C.ferQuatroSemanas(ferida('diabetica', [[0, 10, 1], [14, 8, 1], [26, 6, 1], [31, 5, 1]]))!.dias).toBe(26);
    expect(C.ferQuatroSemanas(ferida('diabetica', [[0, 10, 1], [30, 5, 1], [26, 6, 1]]))!.dias).toBe(26);
  });
  it('registros fora de ordem sao ordenados pelo tempo', () => {
    const S = C.ferSheehan(ferida('diabetica', [[28, 2, 2], [0, 4, 2.5]]))!;
    expect(S.a0).toBe(10);
    expect(S.a1).toBe(4);
  });
  it('um registro so, ou area inicial zero: sem reducao', () => {
    expect(C.ferReducao(ferida('diabetica', [[0, 4, 2.5]]))).toBeNull();
    expect(C.ferReducao(ferida('diabetica', [[0, 0, 2.5], [28, 1, 1]]))).toBeNull();
  });
});

describe('NRS 0-10 e Farrar JT et al., Pain 2001;94(2):149-158', () => {
  const dor = (pontos: Array<[number, number]>): C.AchadoCorpo<C.RegistroDor> =>
    ({ tipo: 'dor', registros: pontos.map(([d, nrs]) => ({ ts: T0 + d * DIA, nrs })) });

  it('faixas de apoio 0 / 1-3 / 4-6 / 7-10 (corte mais comum, nao consensual)', () => {
    expect([0, 1, 3, 4, 6, 7, 10].map(C.dorFaixa)).toEqual(['Sem dor', 'Leve', 'Leve', 'Moderada', 'Moderada', 'Intensa', 'Intensa']);
    expect(C.dorFaixa(null)).toBeNull();
  });
  it('Farrar 2001: queda de 2 pontos e relevante (6 -> 4 em 14 dias)', () => {
    const D = C.dorDelta(dor([[0, 6], [14, 4]]))!;
    expect(D).toMatchObject({ pts: 2, n0: 6, n1: 4, dias: 14, relevante: true });
    expect(C.dorTextoDelta(D)).toBe('Caiu 2 pontos (33%) em 14 dias: 6 → 4. ' +
      'Chega aos cerca de 2 pontos ou 30% que o doente costuma perceber como melhora relevante.');
  });
  it('Farrar 2001: queda de 30% e relevante mesmo com 1 ponto (3 -> 2)', () => {
    expect(C.dorDelta(dor([[0, 3], [7, 2]]))!.relevante).toBe(true);
  });
  it('Farrar 2001: 1 ponto e < 30% nao chega (10 -> 9)', () => {
    const D = C.dorDelta(dor([[0, 10], [7, 9]]))!;
    expect(D.relevante).toBe(false);
    expect(C.dorTextoDelta(D)).toBe('Caiu 1 ponto (10%) em 7 dias: 10 → 9. ' +
      'Ainda abaixo dos cerca de 2 pontos ou 30% que o doente costuma perceber como melhora relevante.');
  });
  it('dor que sobe ou fica igual nao e "melhora"', () => {
    const D = C.dorDelta(dor([[0, 2], [7, 5]]))!;
    expect(D.relevante).toBe(false);
    expect(C.dorTextoDelta(D)).toBe('Subiu 3 pontos (150%) em 7 dias: 2 → 5. ');
    expect(C.dorTextoDelta(C.dorDelta(dor([[0, 0], [7, 0]]))!)).toBe('Sem mudança de 0 pontos (0%) em 7 dias: 0 → 0. ');
  });
  it('descritores neuropaticos (DN4/LANSS): queimacao, choque, formigamento', () => {
    expect(C.dorNeuro({ carater: ['pontada', 'queimacao'] })).toBe(true);
    expect(C.dorNeuro({ carater: ['pontada', 'colica'] })).toBe(false);
    expect(C.dorNeuro(null)).toBe(false);
  });
  it('cor do ponto de dor segue as mesmas faixas', () => {
    expect([0, 3, 4, 6, 7].map((n) => C.ferCor(dor([[0, n]]) as C.AchadoCorpo<C.RegistroFerida & C.RegistroDor>)))
      .toEqual([C.FER_CORES.verde, C.FER_CORES.amarelo, C.FER_CORES.laranja, C.FER_CORES.laranja, C.FER_CORES.vermelho]);
  });
});

describe('OMS, WHO Technical Report Series 894, 2000, tabela 2.1 — IMC do adulto', () => {
  it('OMS TRS 894: 70 kg, 175 cm -> 22,9 kg/m², normal', () => {
    const v = C.calcImc({ peso: 70, altura: 175 })!;
    expect(v).toBeCloseTo(22.857, 3);
    expect(C.imcCat(v)).toBe('normal');
  });
  it('OMS TRS 894: texto com virgula ("58,5" kg, "172,5" cm)', () => {
    expect(C.calcImc({ peso: '58,5', altura: '172,5' })).toBeCloseTo(58.5 / (1.725 * 1.725), 10);
  });
  it('OMS TRS 894: cortes 18,5 / 25 / 30', () => {
    expect([18.49, 18.5, 24.99, 25, 29.99, 30].map(C.imcCat))
      .toEqual(['abaixo', 'normal', 'normal', 'sobrepeso', 'sobrepeso', 'obesidade']);
  });
  it('sem peso ou altura -> null', () => {
    expect(C.calcImc({ peso: 70 })).toBeNull();
    expect(C.calcImc({ peso: '', altura: 175 })).toBeNull();
  });
});

describe('formularios (regras do legado, renderFerida 7708 e renderDor 7876)', () => {
  it('numCampo: virgula, vazio e invalido', () => {
    expect([C.numCampo('4,2'), C.numCampo(' 2.5 '), C.numCampo(''), C.numCampo('abc'), C.numCampo('0'), C.numCampo(null)])
      .toEqual([4.2, 2.5, null, null, 0, null]);
  });
  it('ferValida: mesma ordem e mesmas mensagens', () => {
    const ok = { comp: 4, larg: 2, tecido: 2, exsudato: 1 };
    expect(C.ferValida(ok)).toBeNull();
    expect(C.ferValida({ ...ok, larg: null })).toBe('Informe o comprimento e a largura.');
    expect(C.ferValida({ ...ok, comp: 0 })).toBe('Comprimento e largura devem estar entre 0 e 60 cm.');
    expect(C.ferValida({ ...ok, comp: 60.01 })).toBe('Comprimento e largura devem estar entre 0 e 60 cm.');
    expect(C.ferValida({ ...ok, comp: 60 })).toBeNull();
    expect(C.ferValida({ ...ok, tecido: null })).toBe('Escolha o tipo de tecido no leito.');
    expect(C.ferValida({ ...ok, exsudato: null })).toBe('Escolha a quantidade de exsudato.');
    expect(C.ferValida({ ...ok, dor: 11 })).toBe('A dor vai de 0 a 10.');
    expect(C.ferValida({ ...ok, dor: 0 })).toBeNull();
  });
  it('dorValida: so a intensidade e obrigatoria', () => {
    expect(C.dorValida({ nrs: null })).toBe('Escolha a intensidade, de 0 a 10.');
    expect(C.dorValida({ nrs: 0 })).toBeNull();
  });
  it('campos dos formularios usam as listas de opcoes exportadas', () => {
    expect(C.FER_CAMPOS.map((c) => c.k)).toEqual(['comp', 'larg', 'prof', 'dor', 'tecido', 'exsudato', 'infec', 'nota']);
    expect(C.DOR_CAMPOS.map((c) => c.k)).toEqual(['nrs', 'carater', 'padrao', 'irradia', 'piora', 'melhora', 'nota']);
    expect(C.FER_CAMPOS_LESAO.find((c) => c.k === 'etiologia')!.opcoes).toBe(C.FER_ETIO);
  });
});
