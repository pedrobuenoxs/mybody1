/* ===== PULMAO ==============================================================
   Graduacao GOLD (VEF1 % do previsto, com VEF1/CVF < 0,70 pos-BD):
   GOLD 2024/2025 Report, tabela "Classification of airflow limitation
   severity in COPD". SpO2 e FR: faixas do legado, sem diretriz citada.
   Porte fiel de legacy/index.html, linhas 7993-8011.
   ========================================================================== */
import type { Status } from './numero.js';

/** SpO2 em %: ≥95 normal, 91–94 limitrofe, abaixo de 91 hipoxemia.
 *  Fonte: faixas do legado (linha 7993), sem diretriz citada no app. */
export function classeSpO2(spo2Pct: number | null | undefined): { c: string; d: string; st: Status } | null {
  const x = spo2Pct;
  if (x == null || isNaN(x)) return null;
  if (x >= 95) return { c: 'SpO₂ normal', d: '95% ou mais', st: 'ok' };
  if (x >= 91) return { c: 'SpO₂ limítrofe', d: 'entre 91 e 94%', st: 'warn' };
  return { c: 'Hipoxemia', d: '90% ou menos', st: 'alert' };
}

/** Frequencia respiratoria em irpm: <12 bradipneia, 12–20 normal,
 *  >20 ate 24 no limite, >24 taquipneia.
 *  Fonte: faixas do legado (linha 7999), sem diretriz citada no app. */
export function classeFR(frIrpm: number | null | undefined): { c: string; d: string; st: Status } | null {
  const x = frIrpm;
  if (x == null || isNaN(x)) return null;
  if (x < 12) return { c: 'Bradipneia', d: 'abaixo de 12 irpm', st: 'warn' };
  if (x > 24) return { c: 'Taquipneia', d: 'acima de 24 irpm', st: 'warn' };
  if (x > 20) return { c: 'FR no limite', d: 'entre 21 e 24 irpm', st: 'warn' };
  return { c: 'FR normal', d: 'entre 12 e 20 irpm', st: 'ok' };
}

/** Grau GOLD pelo VEF1 % do previsto (so quando VEF1/CVF < 0,70):
 *  ≥80 GOLD 1, 50–79 GOLD 2, 30–49 GOLD 3, <30 GOLD 4.
 *  Fonte: GOLD Report (2024/2025), gravidade da limitacao ao fluxo aereo.
 *  Legado 8006. */
export function gradGOLD(vef1PctPrevisto: number): { c: string; d: string; st: Status } {
  const v = vef1PctPrevisto;
  if (v >= 80) return { c: 'GOLD 1', d: 'obstrução leve', st: 'warn' };
  if (v >= 50) return { c: 'GOLD 2', d: 'obstrução moderada', st: 'warn' };
  if (v >= 30) return { c: 'GOLD 3', d: 'obstrução grave', st: 'alert' };
  return { c: 'GOLD 4', d: 'obstrução muito grave', st: 'alert' };
}
