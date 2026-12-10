/* Valores de referencia das fontes primarias, com a fonte no nome do teste.
   Onde a fonte nao traz exemplo resolvido, o valor esperado foi calculado a
   mao a partir da equacao publicada (dito no nome do teste). */
import { describe, expect, it } from 'vitest';
import * as C from '../src/index.js';

describe('CKD-EPI 2021 (NIDDK, equacao publicada; Inker NEJM 2021) — TFGe arredondada', () => {
  const casos: Array<[number, number, boolean, number]> = [
    /* creatinina mg/dL, idade, mulher, TFGe esperada (mL/min/1,73 m²) */
    [1.0, 50, false, 92],
    [1.0, 50, true, 69],
    [0.7, 40, true, 112],
    [0.9, 40, false, 111],
    [1.5, 60, false, 53],
    [1.5, 60, true, 40],
    [2.0, 70, false, 35],
    [4.0, 65, true, 12],
  ];
  for (const [cr, idade, f, esperado] of casos) {
    it(`NIDDK CKD-EPI 2021: ${f ? 'mulher' : 'homem'} ${idade} anos, Scr ${cr} mg/dL -> ${esperado}`, () => {
      expect(Math.round(C.tfgCkdEpi2021(cr, idade, f))).toBe(esperado);
    });
  }
  it('NIDDK CKD-EPI 2021: no joelho (Scr = κ) os dois termos valem 1 -> 142 × 0,9938^idade (× 1,012)', () => {
    expect(C.tfgCkdEpi2021(0.9, 0, false)).toBeCloseTo(142, 10);
    expect(C.tfgCkdEpi2021(0.7, 0, true)).toBeCloseTo(142 * 1.012, 10);
  });
});

describe('KDIGO 2012 CKD, tabelas 5 e 6 e figura 2', () => {
  it('KDIGO 2012 tabela 5: categorias de TFG nos limites (90/60/45/30/15)', () => {
    const g = (t: number) => C.estagioG(t).c;
    expect([g(90), g(89.99), g(60), g(59.99), g(45), g(44.99), g(30), g(29.99), g(15), g(14.99)])
      .toEqual(['G1', 'G2', 'G2', 'G3a', 'G3a', 'G3b', 'G3b', 'G4', 'G4', 'G5']);
  });
  it('KDIGO 2012 tabela 6: albuminuria <30 A1, 30–300 A2, >300 A3 (mg/g)', () => {
    const a = (x: number) => C.categoriaA(x)?.c;
    expect([a(29.99), a(30), a(300), a(300.01)]).toEqual(['A1', 'A2', 'A2', 'A3']);
    expect(C.categoriaA(null)).toBeNull();
  });
  it('KDIGO 2012 figura 2: mapa de prognostico G x A', () => {
    expect(C.KDIGO_RISCO.G2.A1).toBe('baixo');
    expect(C.KDIGO_RISCO.G1.A2).toBe('moderado');
    expect(C.KDIGO_RISCO.G3a.A1).toBe('moderado');
    expect(C.KDIGO_RISCO.G3a.A2).toBe('alto');
    expect(C.KDIGO_RISCO.G3b.A1).toBe('alto');
    expect(C.KDIGO_RISCO.G3a.A3).toBe('muito alto');
    expect(C.KDIGO_RISCO.G4.A1).toBe('muito alto');
  });
});

describe('Diretriz Brasileira de Hipertensao Arterial 2025 — classificacao da PA de consultorio', () => {
  const c = (s: number, d: number) => C.classePA(s, d).c;
  it('Diretriz BR 2025: normal <120 e <80; pre-hipertensao comeca em 120 ou 80', () => {
    expect(c(119, 79)).toBe('PA normal');
    expect(c(120, 70)).toBe('Pré-hipertensão');
    expect(c(110, 80)).toBe('Pré-hipertensão');
    expect(c(139, 89)).toBe('Pré-hipertensão');
  });
  it('Diretriz BR 2025: estagios 1/2/3 em 140/90, 160/100, 180/110, pelo maior dos dois', () => {
    expect(c(140, 70)).toBe('HA estágio 1');
    expect(c(130, 90)).toBe('HA estágio 1');
    expect(c(159, 99)).toBe('HA estágio 1');
    expect(c(160, 80)).toBe('HA estágio 2');
    expect(c(130, 100)).toBe('HA estágio 2');
    expect(c(180, 80)).toBe('HA estágio 3');
    expect(c(150, 110)).toBe('HA estágio 3');
  });
});

describe('GOLD Report — gravidade da limitacao ao fluxo (VEF1 % do previsto)', () => {
  it('GOLD: ≥80 GOLD 1, 50–79 GOLD 2, 30–49 GOLD 3, <30 GOLD 4', () => {
    const g = (x: number) => C.gradGOLD(x).c;
    expect([g(80), g(79.99), g(50), g(49.99), g(30), g(29.99)])
      .toEqual(['GOLD 1', 'GOLD 2', 'GOLD 2', 'GOLD 3', 'GOLD 3', 'GOLD 4']);
  });
});

describe('EASL DILI 2019 — valor R', () => {
  it('EASL 2019: R ≥ 5 hepatocelular, R ≤ 2 colestatico, entre 2 e 5 misto', () => {
    expect(C.valorR(200, 120, 40, 120)).toMatchObject({ R: 5, c: 'Padrão hepatocelular', d: 'R de 5,0' });
    expect(C.valorR(80, 120, 40, 120)).toMatchObject({ R: 2, c: 'Padrão colestático' });
    expect(C.valorR(120, 120, 40, 120)).toMatchObject({ R: 3, c: 'Padrão misto' });
    expect(C.valorR(400, 240, 40, 120)).toMatchObject({ R: 5, vezesTgp: 10, vezesFa: 2 });
  });
  it('EASL 2019: sem LSN positivo nao ha R', () => {
    expect(C.valorR(200, 120, 0, 120)).toBeNull();
    expect(C.valorR(200, null, 40, 120)).toBeNull();
  });
});

describe('FIB-4 — Sterling, Hepatology 2006; cortes AASLD 2023 / McPherson 2017', () => {
  it('Sterling 2006: (50 × 40) ÷ (200 × √36) = 1,667', () => {
    expect(C.fib4(50, 40, 36, 200)).toBeCloseTo(2000 / 1200, 12);
  });
  it('AASLD 2023: <1,3 baixo risco; 1,3–2,67 indeterminado; >2,67 alto', () => {
    expect(C.classeFib4(1.29, 50).st).toBe('ok');
    expect(C.classeFib4(1.3, 50).st).toBe('warn');
    expect(C.classeFib4(2.67, 50).st).toBe('warn');
    expect(C.classeFib4(2.68, 50).st).toBe('alert');
  });
  it('McPherson 2017: acima de 65 anos o corte baixo e 2,0 (legado usa > 65; o artigo usa ≥ 65)', () => {
    expect(C.classeFib4(1.9, 66).st).toBe('ok');
    expect(C.classeFib4(2.0, 66).st).toBe('warn');
    /* paridade com o legado: 65 anos exatos ainda usam 1,3 (ver relatorio) */
    expect(C.classeFib4(1.9, 65).st).toBe('warn');
  });
});

describe('Child-Pugh — Pugh, Br J Surg 1973 (com INR)', () => {
  it('Pugh 1973: tudo no melhor grau = 5 pontos, classe A', () => {
    expect(C.childPugh(1, 4, 1, 0, 0)).toMatchObject({ pontos: 5, classe: 'A' });
  });
  it('Pugh 1973: tudo no pior grau = 15 pontos, classe C', () => {
    expect(C.childPugh(5, 2.5, 3, 2, 2)).toMatchObject({ pontos: 15, classe: 'C' });
  });
  it('Pugh 1973: A ate 6, B 7–9, C 10 ou mais', () => {
    expect(C.childPugh(2, 4, 1, 0, 0)?.classe).toBe('A'); /* 6 */
    expect(C.childPugh(2, 3.5, 1, 0, 0)).toMatchObject({ pontos: 7, classe: 'B' });
    expect(C.childPugh(3.5, 3.5, 2.3, 0, 0)).toMatchObject({ pontos: 9, classe: 'B' });
    expect(C.childPugh(3.5, 3.5, 2.3, 1, 0)).toMatchObject({ pontos: 10, classe: 'C' });
  });
  it('Pugh 1973: cortes BT 2/3 mg/dL, albumina 3,5/2,8 g/dL, INR 1,7/2,3', () => {
    const p = (bt: number, alb: number, inr: number) => C.childPugh(bt, alb, inr, 0, 0)!.pontos - 2;
    expect([p(1.99, 4, 1), p(2, 4, 1), p(3, 4, 1), p(3.01, 4, 1)]).toEqual([3, 4, 4, 5]);
    expect([p(1, 3.51, 1), p(1, 3.5, 1), p(1, 2.8, 1), p(1, 2.79, 1)]).toEqual([3, 4, 4, 5]);
    expect([p(1, 4, 1.69), p(1, 4, 1.7), p(1, 4, 2.3), p(1, 4, 2.31)]).toEqual([3, 4, 4, 5]);
  });
  it('INR entre 2,2 e 2,3: fontes divergem (StatPearls), o app marca duvida', () => {
    expect(C.childPugh(1, 4, 2.2, 0, 0)?.duvida).toBe(false);
    expect(C.childPugh(1, 4, 2.25, 0, 0)?.duvida).toBe(true);
    expect(C.childPugh(1, 4, 2.3, 0, 0)?.duvida).toBe(true);
    expect(C.childPugh(1, 4, 2.31, 0, 0)?.duvida).toBe(false);
  });
});

describe('MELD 3.0 — Kim, Gastroenterology 2021; limites da OPTN', () => {
  it('Kim 2021, caso ilustrativo: homem, BT 6,0, Na 131, INR 1,5, Cr 1,5, albumina 3,5 -> 25', () => {
    expect(C.meld3(6, 1.5, 1.5, 3.5, 131, false)).toBe(25);
  });
  it('Kim 2021, caso ilustrativo: o mesmo com albumina 2,2 -> 26', () => {
    expect(C.meld3(6, 1.5, 1.5, 2.2, 131, false)).toBe(26);
  });
  it('OPTN: valores normais dao o piso 6 (homem) e 7 com o termo feminino 1,33', () => {
    expect(C.meld3(1, 1, 1, 3.5, 137, false)).toBe(6);
    expect(C.meld3(1, 1, 1, 3.5, 137, true)).toBe(7);
    expect(C.meld3(0.4, 0.9, 0.5, 4.5, 140, false)).toBe(6);
  });
  it('OPTN: BT, INR e Cr abaixo de 1 entram como 1', () => {
    expect(C.meld3(0.5, 0.8, 0.6, 3, 130, false)).toBe(C.meld3(1, 1, 1, 3, 130, false));
  });
  it('OPTN: creatinina limitada a 3,0', () => {
    expect(C.meld3(3, 1.8, 10, 2.8, 130, false)).toBe(C.meld3(3, 1.8, 3, 2.8, 130, false));
  });
  it('OPTN: sodio limitado a 125–137 e albumina a 1,5–3,5', () => {
    expect(C.meld3(3, 1.8, 1.5, 2.8, 110, false)).toBe(C.meld3(3, 1.8, 1.5, 2.8, 125, false));
    expect(C.meld3(3, 1.8, 1.5, 2.8, 150, false)).toBe(C.meld3(3, 1.8, 1.5, 2.8, 137, false));
    expect(C.meld3(3, 1.8, 1.5, 0.8, 130, false)).toBe(C.meld3(3, 1.8, 1.5, 1.5, 130, false));
    expect(C.meld3(3, 1.8, 1.5, 5, 130, false)).toBe(C.meld3(3, 1.8, 1.5, 3.5, 130, false));
  });
  it('OPTN: teto 40', () => {
    expect(C.meld3(30, 4, 5, 1, 120, true)).toBe(40);
  });
  it('MELD 3.0 equacao publicada, conta a mao: BT 3, INR 1,8, Cr 1,5, Alb 2,8, Na 130, homem -> 26 (25,54)', () => {
    expect(C.meld3(3, 1.8, 1.5, 2.8, 130, false)).toBe(26);
  });
});

describe('MEEM — Brucki e cols., Arq Neuropsiquiatr 2003 (medianas por escolaridade)', () => {
  it('Brucki 2003: medianas 20 / 25 / 26,5 / 28 / 29', () => {
    expect([0, 1, 2, 3, 4].map((e) => C.meemFaixa(30, e)!.med)).toEqual([20, 25, 26.5, 28, 29]);
  });
  it('Brucki 2003: na mediana fica "dentro do esperado"; abaixo, a diferenca aparece', () => {
    expect(C.meemFaixa(20, 0)).toMatchObject({ st: 'ok', d: 'mediana 20 para analfabeto' });
    expect(C.meemFaixa(25, 2)).toMatchObject({ st: 'warn', dif: -1.5, d: '1,5 ponto(s) abaixo da mediana da escolaridade' });
    expect(C.meemFaixa(24, 4)).toMatchObject({ st: 'alert', dif: -5 });
  });
});

describe('Rankin modificada — van Swieten, Stroke 1988', () => {
  it('van Swieten 1988: graus 0 a 6 com a descricao', () => {
    expect(C.classeRankin(0)).toEqual({ c: 'Rankin 0', d: 'Sem sintomas', st: 'ok' });
    expect(C.classeRankin(3)?.st).toBe('warn');
    expect(C.classeRankin(4)?.st).toBe('alert');
    expect(C.classeRankin(6)?.d).toBe('Óbito');
  });
});

describe('parseNum — entrada brasileira com virgula decimal', () => {
  it('legado parseNum: "1,40" -> 1,4; "1.234,56" -> 1,234 (ponto de milhar nao e entendido)', () => {
    expect(C.parseNum('1,40')).toBe(1.4);
    expect(C.parseNum('1.234,56')).toBe(1.234);
    expect(C.parseNum('')).toBeNaN();
  });
});

describe('FISIO.renal — mostra a conta (CKD-EPI 2021)', () => {
  it('NIDDK CKD-EPI 2021 + KDIGO: homem 50 anos, Scr 1,00, RAC 45 -> 92, G1/A2, risco moderado', () => {
    const r = C.FISIO.renal.calc({ creat: 1, rac: 45 }, [], { idade: 50, sexo: 'Masculino', agora: 0 });
    expect(r).toMatchObject({
      principal: { val: '92', un: 'mL/min/1,73 m²' },
      tags: [{ t: 'G1' }, { t: 'A2' }],
      risco: 'Risco KDIGO moderado',
      status: 'warn',
      conta: 'TFGe = 142 × min(1,00/0,9 ; 1)^-0,302 × max(1,00/0,9 ; 1)^−1,200 × 0,9938^50  —  homem, 50 anos',
    });
  });
});
