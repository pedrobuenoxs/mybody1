/* Series longitudinais sinteticas (nenhum dado real) para os criterios:
   - LRA, KDIGO 2012 (AKI), criterio de creatinina e estagios 1-3
   - DRC, KDIGO 2012 (CKD) item 2.1.3: progressao rapida (> 5/ano, ≥ 6 meses,
     ≥ 3 pontos) e mudanca de categoria com queda ≥ 25 %
   - variacao entre as duas ultimas medidas */
import { describe, expect, it } from 'vitest';
import * as C from '../src/index.js';

const DIA = 86400000, HORA = 3600000, ANO = 365.25 * DIA;
const T0 = Date.UTC(2026, 2, 2, 12, 0, 0);

/** Prontuario so com creatinina (mg/dL) em instantes relativos a T0. */
function creatininas(...pts: Array<[number, number]>): C.Sistemas {
  return { renal: { fis: pts.map(([dt, c]) => ({ ts: T0 + dt, v: { creat: c } })) } };
}
/** Prontuario so com TFGe (out.serie) em anos relativos a T0. */
function tfgs(...pts: Array<[number, number]>): C.Sistemas {
  return { renal: { fis: pts.map(([anos, tfg]) => ({ ts: T0 + Math.round(anos * ANO), out: { serie: tfg, principal: { rot: 'TFG estimada', un: 'mL/min/1,73 m²' } } })) } };
}

describe('KDIGO 2012 AKI — criterio de creatinina (achadoLRA)', () => {
  it('KDIGO AKI: alta de 0,3 mg/dL em 24 h (1,0 -> 1,3) atende, estagio 1', () => {
    const a = C.achadoLRA(creatininas([0, 1.0], [24 * HORA, 1.3]));
    expect(a).toMatchObject({ grau: 'atencao', titulo: 'Variação de creatinina compatível com o estágio 1 do KDIGO' });
    expect(a!.conta).toBe('a creatinina subiu 0,30 mg/dL em 48 h (1,00 → 1,30).');
    expect(a!.nota).toContain('aproximada pela menor medida da janela');
  });
  it('KDIGO AKI: alta de 0,29 em 24 h nao atende', () => {
    expect(C.achadoLRA(creatininas([0, 1.0], [24 * HORA, 1.29]))).toBeNull();
  });
  it('KDIGO AKI: alta de 0,3 em exatamente 48 h atende; em 49 h (e < 1,5×) nao', () => {
    expect(C.achadoLRA(creatininas([0, 1.0], [48 * HORA, 1.3]))).not.toBeNull();
    expect(C.achadoLRA(creatininas([0, 1.0], [49 * HORA, 1.3]))).toBeNull();
  });
  it('KDIGO AKI: 1,5× a basal em 6 dias atende, estagio 1', () => {
    const a = C.achadoLRA(creatininas([0, 1.0], [6 * DIA, 1.5]));
    expect(a?.titulo).toContain('estágio 1');
    expect(a?.conta).toBe('a creatinina foi de 1,00 para 1,50 mg/dL (1,50× a menor dos 7 dias anteriores).');
  });
  it('KDIGO AKI: 1,49× em 6 dias (sem 0,3 em 48 h) nao atende', () => {
    expect(C.achadoLRA(creatininas([0, 1.0], [6 * DIA, 1.49]))).toBeNull();
  });
  it('KDIGO AKI: 1,5× em 8 dias esta fora da janela de 7 dias', () => {
    expect(C.achadoLRA(creatininas([0, 1.0], [8 * DIA, 1.5]))).toBeNull();
  });
  it('KDIGO AKI: 2,0× -> estagio 2 (alerta); 1,99× -> estagio 1', () => {
    expect(C.achadoLRA(creatininas([0, 1.0], [5 * DIA, 2.0]))).toMatchObject({ grau: 'alerta', titulo: expect.stringContaining('estágio 2') });
    expect(C.achadoLRA(creatininas([0, 1.0], [5 * DIA, 1.99]))?.titulo).toContain('estágio 1');
  });
  it('KDIGO AKI: 3,0× -> estagio 3; 2,99× -> estagio 2', () => {
    expect(C.achadoLRA(creatininas([0, 1.0], [5 * DIA, 3.0]))?.titulo).toContain('estágio 3');
    expect(C.achadoLRA(creatininas([0, 1.0], [5 * DIA, 2.99]))?.titulo).toContain('estágio 2');
  });
  it('KDIGO AKI: creatinina ≥ 4,0 com criterio atendido -> estagio 3 (3,0 -> 4,0 em 24 h, 1,33×)', () => {
    expect(C.achadoLRA(creatininas([0, 3.0], [24 * HORA, 4.0]))?.titulo).toContain('estágio 3');
    expect(C.achadoLRA(creatininas([0, 3.0], [24 * HORA, 3.99]))?.titulo).toContain('estágio 1');
  });
  it('KDIGO AKI: creatinina ≥ 4,0 sem alta que atenda o criterio nao e achado', () => {
    expect(C.achadoLRA(creatininas([0, 4.0], [24 * HORA, 4.1]))).toBeNull();
  });
  it('KDIGO AKI: a basal e a MENOR da janela (1,5; 1,0; 1,6 em 3 dias -> 1,6× de 1,0)', () => {
    const a = C.achadoLRA(creatininas([0, 1.5], [1 * DIA, 1.0], [3 * DIA, 1.6]));
    expect(a?.conta).toBe('a creatinina foi de 1,00 para 1,60 mg/dL (1,60× a menor dos 7 dias anteriores).');
  });
  it('KDIGO AKI: menos de 2 medidas -> sem achado', () => {
    expect(C.achadoLRA(creatininas([0, 1.0]))).toBeNull();
    expect(C.achadoLRA({})).toBeNull();
  });
  it('legado (paridade): devolve o ULTIMO ponto que atende, nao o pior (estagio 3 seguido de estagio 1 -> 1)', () => {
    const a = C.achadoLRA(creatininas([0, 1.0], [2 * DIA, 3.0], [20 * DIA, 3.0], [21 * DIA, 3.5]));
    expect(a?.titulo).toContain('estágio 1');
  });
  it('legado (paridade, DISCREPANCIA): 2,0 -> 2,3 em 24 h NAO dispara, por ponto flutuante (2,3 − 2,0 = 0,2999…)', () => {
    expect(2.3 - 2.0 >= 0.3).toBe(false);
    expect(C.achadoLRA(creatininas([0, 2.0], [24 * HORA, 2.3]))).toBeNull();
    expect(C.achadoLRA(creatininas([0, 0.68], [24 * HORA, 0.98]))).toBeNull();
    /* com basal baixa a razao (≥ 1,5×) cobre: 0,4 -> 0,7 dispara por 1,75× */
    expect(C.achadoLRA(creatininas([0, 0.4], [24 * HORA, 0.7]))?.titulo).toContain('estágio 1');
  });
});

describe('KDIGO 2012 CKD item 2.1.3 — progressao (achadosDRC)', () => {
  it('KDIGO 2.1.3: queda de 10/ano em 3 pontos ao longo de 1 ano -> progressao rapida', () => {
    const L = C.achadosDRC(tfgs([0, 60], [0.5, 55], [1, 50]));
    expect(L).toHaveLength(1);
    expect(L[0]).toMatchObject({ grau: 'alerta', titulo: 'Queda da TFG acima do limite de progressão rápida do KDIGO' });
    expect(L[0]!.conta).toBe('a TFG estimada cai 10,0 mL/min/1,73 m² por ano, pela reta dos 3 registros de 12 meses.');
  });
  it('KDIGO 2.1.3: queda de 5,1/ano atende (> 5); 4,9/ano nao', () => {
    expect(C.achadosDRC(tfgs([0, 60], [0.5, 57.45], [1, 54.9]))).toHaveLength(1);
    expect(C.achadosDRC(tfgs([0, 60], [0.5, 57.55], [1, 55.1]))).toHaveLength(0);
  });
  it('app: so 2 pontos nao bastam, mesmo com queda forte', () => {
    expect(C.achadosDRC(tfgs([0, 60], [1, 40]))).toHaveLength(0);
  });
  it('app: menos de 6 meses entre o primeiro e o ultimo nao bastam para a reta', () => {
    const L = C.achadosDRC(tfgs([0, 90], [0.2, 85], [0.4, 80]));
    expect(L.find((a) => a.titulo.includes('progressão rápida'))).toBeUndefined();
  });
  it('KDIGO 2.1.3: mudanca de categoria com queda ≥ 25 % (64 G2 -> 47 G3a, 26,6 %)', () => {
    const L = C.achadosDRC(tfgs([0, 64], [0.1, 60], [0.2, 47]));
    const a = L.find((x) => x.titulo === 'Queda da TFG com mudança de categoria');
    expect(a?.conta).toBe('a TFG foi de 64 (G2) para 47 (G3a) mL/min/1,73 m², queda de 27% em 2 meses.');
  });
  it('KDIGO 2.1.3: mudanca de categoria com queda < 25 % nao atende (64 -> 50)', () => {
    const L = C.achadosDRC(tfgs([0, 64], [0.1, 60], [0.2, 50]));
    expect(L.find((x) => x.titulo.includes('mudança de categoria'))).toBeUndefined();
  });
  it('KDIGO 2.1.3: queda ≥ 25 % sem mudar de categoria nao atende (120 -> 90, ambos G1)', () => {
    const L = C.achadosDRC(tfgs([0, 120], [0.1, 100], [0.2, 90]));
    expect(L.find((x) => x.titulo.includes('mudança de categoria'))).toBeUndefined();
  });
  it('KDIGO 2.1.3: queda de exatamente 25 % com mudanca G1 -> G2 atende (100 -> 75)', () => {
    const L = C.achadosDRC(tfgs([0, 100], [0.1, 90], [0.2, 75]));
    expect(L.find((x) => x.titulo.includes('mudança de categoria'))).toBeDefined();
  });
});

describe('variacao entre as duas ultimas medidas e ordem da analise', () => {
  it('cardio 140 -> 120 em 30 dias: "caiu", com a conta e o percentual', () => {
    const sys: C.Sistemas = { cardio: { fis: [
      { ts: T0, out: { serie: 140, principal: { rot: 'Pressão arterial de consultório', un: 'mmHg' } } },
      { ts: T0 + 30 * DIA, out: { serie: 120, principal: { rot: 'Pressão arterial de consultório', un: 'mmHg' } } },
    ] } };
    expect(C.achadosVariacao(sys)).toEqual([{ grau: 'info', sis: 'cardio',
      titulo: 'Pressão arterial de consultório caiu', conta: '140,0 → 120,0 mmHg (−14%), em 30 dias.' }]);
  });
  it('sem mudanca nao vira achado', () => {
    const sys: C.Sistemas = { resp: { fis: [{ ts: T0, out: { serie: 96 } }, { ts: T0 + DIA, out: { serie: 96 } }] } };
    expect(C.achadosVariacao(sys)).toEqual([]);
  });
  it('analiseLongitudinal: alerta antes de atencao antes de info', () => {
    const sys: C.Sistemas = {
      cardio: { fis: [{ ts: T0, out: { serie: 120 } }, { ts: T0 + DIA, out: { serie: 150 } }] },
      renal: { fis: [
        { ts: T0, v: { creat: 1.0 }, out: { serie: 64 } },
        { ts: T0 + 30 * DIA, v: { creat: 1.0 }, out: { serie: 60 } },
        { ts: T0 + 60 * DIA, v: { creat: 1.0 }, out: { serie: 47 } },
        { ts: T0 + 61 * DIA, v: { creat: 1.3 }, out: { serie: 46 } },
      ] },
    };
    const L = C.analiseLongitudinal(sys);
    expect(L.map((a) => a.grau)).toEqual(['alerta', 'atencao', 'info', 'info']);
    expect(L[1]!.titulo).toContain('estágio 1');
  });
  it('nenhum achado diz um diagnostico: titulos falam em "compatível com" / criterio', () => {
    const L = C.analiseLongitudinal({ renal: { fis: [
      { ts: T0, v: { creat: 1.0 }, out: { serie: 90 } },
      { ts: T0 + DIA, v: { creat: 3.0 }, out: { serie: 25 } },
    ] } });
    for (const a of L) expect(a.titulo).not.toMatch(/\b(diagnóstico de|tem lesão|insuficiência renal aguda)\b/i);
    expect(L[0]!.titulo).toBe('Variação de creatinina compatível com o estágio 3 do KDIGO');
  });
});
