/* ===== FIGADO ==============================================================
   Valor R    — EASL Clinical Practice Guidelines: Drug-induced liver injury
                (J Hepatol 2019;70:1222-61)
   FIB-4      — Sterling e cols., Hepatology 2006;43:1317-25; cortes da AASLD
                2023 (corte de idosos de McPherson e cols., Am J Gastroenterol 2017)
   Child-Pugh — Pugh e cols., Br J Surg 1973, adaptado ao INR
   MELD 3.0   — Kim e cols., Gastroenterology 2021;161:1887-95 (versao da OPTN)
   Porte fiel de legacy/index.html, linhas 8028-8081.
   ========================================================================== */
import { numBR, type Status } from './numero.js';

/** Valor R = (TGP ÷ LSN da TGP) ÷ (FA ÷ LSN da FA), em ×LSN.
 *  R ≥ 5 hepatocelular; R ≤ 2 colestatico; entre 2 e 5 misto.
 *  Sem TGP, FA ou LSN positivo -> null.
 *  Fonte: EASL 2019 (DILI), definicao do padrao de lesao. Legado 8028. */
export function valorR(
  tgpUL: number | null | undefined,
  faUL: number | null | undefined,
  lsnTgpUL: number | null | undefined,
  lsnFaUL: number | null | undefined,
): { R: number; vezesTgp: number; vezesFa: number; c: string; d: string } | null {
  if (tgpUL == null || faUL == null || !(lsnTgpUL != null && lsnTgpUL > 0) || !(lsnFaUL != null && lsnFaUL > 0)) return null;
  const a = tgpUL / lsnTgpUL, b = faUL / lsnFaUL;
  if (!(b > 0)) return null;
  const R = a / b;
  const p = R >= 5 ? { c: 'Padrão hepatocelular', d: 'R de ' + numBR(R, 1) }
    : (R <= 2 ? { c: 'Padrão colestático', d: 'R de ' + numBR(R, 1) }
      : { c: 'Padrão misto', d: 'R de ' + numBR(R, 1) });
  return { R, vezesTgp: a, vezesFa: b, c: p.c, d: p.d };
}

/** FIB-4 = (idade × TGO) ÷ (plaquetas × √TGP); idade em anos, TGO/TGP em
 *  U/L, plaquetas em mil/mm³ (10⁹/L). Sem algum dado positivo -> null.
 *  Fonte: Sterling e cols., Hepatology 2006. Legado 8038. */
export function fib4(
  idadeAnos: number | null | undefined,
  tgoUL: number | null | undefined,
  tgpUL: number | null | undefined,
  plaqMilMm3: number | null | undefined,
): number | null {
  if (idadeAnos == null || !(tgoUL != null && tgoUL > 0) || !(tgpUL != null && tgpUL > 0) || !(plaqMilMm3 != null && plaqMilMm3 > 0)) return null;
  return (idadeAnos * tgoUL) / (plaqMilMm3 * Math.sqrt(tgpUL));
}

/** Faixa do FIB-4: abaixo do corte baixo (1,3; ou 2,0 se idade > 65) fibrose
 *  avancada improvavel; ate 2,67 indeterminado; acima de 2,67 risco alto.
 *  Fonte: AASLD 2023 (MASLD practice guidance); corte de 2,0 nos idosos de
 *  McPherson 2017. O legado aplica 2,0 so ACIMA de 65 (ver relatorio: o
 *  artigo usa ≥ 65). Legado 8042. */
export function classeFib4(f: number, idadeAnos: number | null | undefined): { c: string; d: string; st: Status } {
  const baixo = (idadeAnos != null && idadeAnos > 65) ? 2.0 : 1.3;
  if (f < baixo) return { c: 'Fibrose avançada improvável', d: 'FIB-4 abaixo de ' + numBR(baixo, baixo === 2 ? 1 : 1), st: 'ok' };
  if (f <= 2.67) return { c: 'FIB-4 indeterminado', d: 'pede elastografia ou ELF', st: 'warn' };
  return { c: 'Risco de fibrose avançada', d: 'FIB-4 acima de 2,67', st: 'alert' };
}

const PONTOS_123 = [1, 2, 3];

/** Child-Pugh (5 a 15 pontos; A 5–6, B 7–9, C 10–15).
 *  Bilirrubina (mg/dL) <2 / 2–3 / >3; albumina (g/dL) >3,5 / 2,8–3,5 / <2,8;
 *  INR <1,7 / 1,7–2,3 / >2,3; ascite e encefalopatia 0/1/2 -> 1/2/3 pontos
 *  (valor fora de 0–2 conta 1 ponto, como no legado).
 *  `duvida` marca INR entre 2,2 e 2,3, onde as fontes divergem (StatPearls
 *  da 3 pontos acima de 2,2).
 *  Fonte: Pugh e cols., Br J Surg 1973, adaptado ao INR. Legado 8050. */
export function childPugh(
  btMgDl: number | null | undefined,
  albGDl: number | null | undefined,
  inr: number | null | undefined,
  ascite: number | null | undefined,
  encef: number | null | undefined,
): { pontos: number; classe: 'A' | 'B' | 'C'; duvida: boolean; st: Status } | null {
  if (btMgDl == null || albGDl == null || inr == null || ascite == null || encef == null) return null;
  let p = 0;
  p += btMgDl < 2 ? 1 : (btMgDl <= 3 ? 2 : 3);
  p += albGDl > 3.5 ? 1 : (albGDl >= 2.8 ? 2 : 3);
  /* As fontes divergem aqui: a versao mais citada da 3 pontos acima de 2,3,
     o StatPearls acima de 2,2. Uso a mais citada e aviso o medico quando o
     INR cai justamente na faixa em que as duas discordam. */
  p += inr < 1.7 ? 1 : (inr <= 2.3 ? 2 : 3);
  p += PONTOS_123[ascite] || 1;
  p += PONTOS_123[encef] || 1;
  const cl = p <= 6 ? 'A' : (p <= 9 ? 'B' : 'C');
  return { pontos: p, classe: cl, duvida: (inr > 2.2 && inr <= 2.3), st: cl === 'A' ? 'warn' : 'alert' };
}

/** MELD 3.0 (adultos, 18 anos ou mais), inteiro de 6 a 40.
 *  1,33·[mulher] + 4,56·ln(BT) + 0,82·(137−Na) − 0,24·(137−Na)·ln(BT)
 *  + 9,09·ln(INR) + 11,14·ln(Cr) + 1,85·(3,5−Alb) − 1,83·(3,5−Alb)·ln(Cr) + 6
 *  Limites: BT, INR e Cr abaixo de 1 -> 1; Cr no maximo 3,0; Na 125–137
 *  mEq/L; albumina 1,5–3,5 g/dL; resultado arredondado e limitado a 6–40.
 *  Nao aplica a regra da OPTN de Cr = 3,0 para quem dialisou 2 vezes (ou 24 h
 *  de CVVHD) na semana anterior: o app nao pergunta dialise (ver relatorio).
 *  Fonte: Kim e cols., Gastroenterology 2021; OPTN MELD/PELD calculator
 *  user guide. Legado 8065. */
export function meld3(
  btMgDl: number | null | undefined,
  inr: number | null | undefined,
  creatMgDl: number | null | undefined,
  albGDl: number | null | undefined,
  naMEqL: number | null | undefined,
  feminino: boolean,
): number | null {
  if (btMgDl == null || inr == null || creatMgDl == null || albGDl == null || naMEqL == null) return null;
  const b = Math.max(1, btMgDl), i = Math.max(1, inr);
  const c = Math.max(1, Math.min(3, creatMgDl));
  const a = Math.max(1.5, Math.min(3.5, albGDl));
  const s = Math.max(125, Math.min(137, naMEqL));
  const m = (feminino ? 1.33 : 0)
    + 4.56 * Math.log(b)
    + 0.82 * (137 - s)
    - 0.24 * (137 - s) * Math.log(b)
    + 9.09 * Math.log(i)
    + 11.14 * Math.log(c)
    + 1.85 * (3.5 - a)
    - 1.83 * (3.5 - a) * Math.log(c)
    + 6;
  return Math.max(6, Math.min(40, Math.round(m)));
}
