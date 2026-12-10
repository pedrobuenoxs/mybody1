/* ================= ANALISE LONGITUDINAL (v41) =================
   Le o que ja esta guardado e aponta o que MUDOU no tempo.
   Porte fiel de legacy/index.html, linhas 5441-5557.

   Por que deterministica, e nao um modelo de linguagem: aqui cada achado
   mostra a conta e cita o criterio publicado, entao da para conferir linha
   por linha.

   E por que ela nao nomeia doenca em lugar nenhum: a ANVISA (RDC 657/2022)
   trata como dispositivo medico o software que sugere diagnostico, enquanto
   um que mostra ao medico o protocolo e a conta inteiros e lido como livro de
   referencia eletronico. O que sai daqui e sempre "a variacao atende ao
   criterio X" — quem conclui e o medico.

   Diferenca de forma (nao de resultado): no legado as funcoes liam o global
   SYS; aqui recebem `sys` (o mesmo objeto: { [sistema]: { fis: [...] } }).
   ========================================================================== */
import { numBR } from './numero.js';
import { estagioG } from './renal.js';
import { tendenciaAno, type Registro } from './tendencia.js';

export type Grau = 'alerta' | 'atencao' | 'info';

export interface Achado {
  grau: Grau;
  sis: string;
  titulo: string;
  conta: string;
  quando?: string;
  nota?: string;
  fonte?: string;
}

/** O estado guardado dos sistemas (SYS do legado); so `fis` interessa aqui. */
export type Sistemas = Record<string, { fis?: Array<Registro | null | undefined> | null; [k: string]: unknown } | null | undefined>;

export const DIA = 86400000;

/** Registros com data de um sistema, em ordem cronologica.
 *  Fonte: legado, serieSis (linha 5441). */
export function serieSis(sys: Sistemas, id: string): Registro[] {
  const s = sys[id];
  const l = (s && s.fis) || [];
  return (l.filter((h) => !!(h && h.ts)) as Registro[]).slice().sort((a, b) => (a.ts as number) - (b.ts as number));
}

/** Intervalo em palavras: dias ate 59, depois meses (30,44 d) ate 23, depois
 *  anos (365,25 d). Fonte: legado, emDias (linha 5446). */
export function emDias(ms: number): string {
  const d = Math.round(ms / DIA);
  if (d < 1) return 'menos de um dia';
  if (d < 60) return d + ' dia' + (d === 1 ? '' : 's');
  const m = Math.round(d / 30.44);
  return m < 24 ? (m + ' mes' + (m === 1 ? '' : 'es')) : (Math.round(d / 365.25) + ' anos');
}

/** LRA pelo criterio de creatinina do KDIGO 2012 (secao 2.1, item 2.1.1 e
 *  tabela 2 de estagios): alta ≥ 0,3 mg/dL em 48 h, ou ≥ 1,5× a basal em
 *  7 dias. Estagio 1: 1,5–1,9× (ou ≥ 0,3 em 48 h); 2: 2,0–2,9×;
 *  3: ≥ 3,0× ou creatinina ≥ 4,0 mg/dL (desde que o criterio de LRA esteja
 *  atendido).
 *  O KDIGO compara com a creatinina BASAL do doente. O app nao sabe qual e a
 *  basal, entao usa a MENOR do periodo (48 h / 7 dias antes) como
 *  aproximacao — e diz isso na tela. Devolve o ULTIMO ponto que atende o
 *  criterio (nao o pior). Comparacoes em ponto flutuante cru, como no
 *  legado (ver relatorio: 0,4 -> 0,7 NAO dispara).
 *  Fonte: KDIGO Clinical Practice Guideline for AKI, 2012. Legado 5458. */
export function achadoLRA(sys: Sistemas): Achado | null {
  const cr = serieSis(sys, 'renal')
    .filter((h) => !!(h.v && h.v.creat != null && !isNaN(Number(h.v.creat))))
    .map((h) => ({ ts: h.ts as number, c: parseFloat(String(h.v!.creat)) }));
  if (cr.length < 2) return null;
  let achado: Achado | null = null;
  for (let i = 1; i < cr.length; i++) {
    const ci = cr[i]!;
    let base48: number | null = null, base7: number | null = null;
    for (let j = 0; j < i; j++) {
      const cj = cr[j]!;
      const dt = ci.ts - cj.ts;
      if (dt > 0 && dt <= 2 * DIA && (base48 == null || cj.c < base48)) base48 = cj.c;
      if (dt > 0 && dt <= 7 * DIA && (base7 == null || cj.c < base7)) base7 = cj.c;
    }
    const subiu = (base48 != null) && (ci.c - base48 >= 0.3);
    const raz = (base7 != null && base7 > 0) ? (ci.c / base7) : null;
    if (!subiu && !(raz != null && raz >= 1.5)) continue;
    let est = 1, porque: string;
    if (raz != null && raz >= 3.0) { est = 3; }
    else if (raz != null && raz >= 2.0) { est = 2; }
    if (ci.c >= 4.0 && (subiu || (raz != null && raz >= 1.5))) est = Math.max(est, 3);
    if (raz != null && raz >= 1.5) {
      porque = 'a creatinina foi de ' + numBR(base7, 2) + ' para ' + numBR(ci.c, 2) +
        ' mg/dL (' + numBR(raz, 2).replace('.', ',') + '× a menor dos 7 dias anteriores)';
    } else {
      porque = 'a creatinina subiu ' + numBR(ci.c - (base48 as number), 2) + ' mg/dL em 48 h (' +
        numBR(base48, 2) + ' → ' + numBR(ci.c, 2) + ')';
    }
    achado = { grau: est >= 2 ? 'alerta' : 'atencao', sis: 'renal',
      titulo: 'Variação de creatinina compatível com o estágio ' + est + ' do KDIGO',
      conta: porque + '.',
      quando: 'em ' + new Date(ci.ts).toLocaleDateString('pt-BR'),
      nota: 'O KDIGO compara com a creatinina basal do doente. Aqui a basal é aproximada ' +
        'pela menor medida da janela, porque o app não sabe qual é a basal real — ' +
        'confira antes de concluir.',
      fonte: 'KDIGO 2012, critério de creatinina: alta ≥ 0,3 mg/dL em 48 h, ou ≥ 1,5× a basal em 7 dias. ' +
        'Estágio 1: 1,5–1,9×. Estágio 2: 2,0–2,9×. Estágio 3: ≥ 3,0× ou creatinina ≥ 4,0 mg/dL.' };
  }
  return achado;
}

/** Progressao da DRC sobre a serie de TFG guardada (out.serie do renal):
 *  (a) reta de minimos quadrados com queda maior que 5 mL/min/1,73 m²/ano,
 *      com pelo menos 3 registros e 6 meses entre o primeiro e o ultimo
 *      (3 registros e 6 meses sao escolhas do app, nao do KDIGO);
 *  (b) mudanca de categoria G com queda ≥ 25% do primeiro para o ultimo.
 *  Fonte: KDIGO 2012 CKD, item 2.1.3. Legado 5498. */
export function achadosDRC(sys: Sistemas): Achado[] {
  const out: Achado[] = [];
  const s = serieSis(sys, 'renal').filter((h) => !!(h.out && h.out.serie != null && !isNaN(h.out.serie)));
  if (s.length < 3) return out;
  const primeiro = s[0]!, ultimo = s[s.length - 1]!;
  const span = (ultimo.ts as number) - (primeiro.ts as number);
  const T = tendenciaAno(s, null, null);
  const meses = span / (30.44 * DIA);
  if (T && T.porAno < -5 && meses >= 6) {
    out.push({ grau: 'alerta', sis: 'renal',
      titulo: 'Queda da TFG acima do limite de progressão rápida do KDIGO',
      conta: 'a TFG estimada cai ' + numBR(Math.abs(T.porAno), 1) + ' mL/min/1,73 m² por ano, ' +
        'pela reta dos ' + T.n + ' registros de ' + emDias(span) + '.',
      nota: 'O próprio KDIGO lembra (2.1.2) que pequenas flutuações da TFG são comuns e não ' +
        'significam progressão por si. Vale pela tendência sustentada, não por um ponto.',
      fonte: 'KDIGO 2012, item 2.1.3: progressão rápida é queda sustentada da TFG maior que ' +
        '5 mL/min/1,73 m² por ano.' });
  }
  const p = primeiro.out!.serie as number, u = ultimo.out!.serie as number;
  const queda = (p - u) / p * 100;
  const g0 = estagioG(p), g1 = estagioG(u);
  if (queda >= 25 && g0.c !== g1.c) {
    out.push({ grau: 'alerta', sis: 'renal',
      titulo: 'Queda da TFG com mudança de categoria',
      conta: 'a TFG foi de ' + numBR(p, 0) + ' (' + g0.c + ') para ' + numBR(u, 0) + ' (' + g1.c + ') mL/min/1,73 m², ' +
        'queda de ' + numBR(queda, 0) + '% em ' + emDias(span) + '.',
      fonte: 'KDIGO 2012, item 2.1.3: queda relevante é mudança de categoria de TFG acompanhada ' +
        'de queda de 25% ou mais em relação à basal.' });
  }
  return out;
}

/** O que mudou em cada sistema entre as duas ultimas avaliacoes, sem julgar
 *  (grau 'info'). Fonte: legado, achadosVariacao (linha 5529). */
export function achadosVariacao(sys: Sistemas): Achado[] {
  const out: Achado[] = [];
  Object.keys(sys).forEach((id) => {
    const s = serieSis(sys, id).filter((h) => !!(h.out && h.out.serie != null && !isNaN(h.out.serie)));
    if (s.length < 2) return;
    const a = s[s.length - 2]!, b = s[s.length - 1]!;
    const av = a.out!.serie as number, bv = b.out!.serie as number;
    const rot = (b.out!.principal && b.out!.principal.rot) || id;
    const un = (b.out!.principal && b.out!.principal.un) || '';
    const dv = bv - av;
    if (Math.abs(dv) < 1e-9) return;
    const pct = av !== 0 ? (dv / Math.abs(av) * 100) : null;
    out.push({ grau: 'info', sis: id,
      titulo: rot + (dv > 0 ? ' subiu' : ' caiu'),
      conta: numBR(av, 1) + ' → ' + numBR(bv, 1) + (un ? (' ' + un) : '') +
        (pct != null ? (' (' + (dv > 0 ? '+' : '−') + numBR(Math.abs(pct), 0) + '%)') : '') +
        ', em ' + emDias((b.ts as number) - (a.ts as number)) + '.' });
  });
  return out;
}

/** Junta os achados (LRA, DRC, variacoes) do mais grave ao informativo; uma
 *  parte que falhar nao derruba as outras. Fonte: legado, linha 5549. */
export function analiseLongitudinal(sys: Sistemas): Achado[] {
  let L: Achado[] = [];
  try { const a = achadoLRA(sys); if (a) L.push(a); } catch { /* como no legado */ }
  try { L = L.concat(achadosDRC(sys)); } catch { /* como no legado */ }
  try { L = L.concat(achadosVariacao(sys)); } catch { /* como no legado */ }
  const ordem: Record<Grau, number> = { alerta: 0, atencao: 1, info: 2 };
  L.sort((x, y) => ordem[x.grau] - ordem[y.grau]);
  return L;
}
