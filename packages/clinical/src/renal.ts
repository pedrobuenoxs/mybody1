/* ===== RIM =================================================================
   CKD-EPI 2021 -> NIDDK/NIH (equacoes de TFG para adultos, sem termo de raca);
                   Inker e cols., N Engl J Med 2021;385:1737-49
   Estagios G e A -> KDIGO 2012 (CKD), via National Kidney Foundation
   Mapa de risco  -> grade de prognostico KDIGO 2012 (G x A), figura 2
   Porte fiel de legacy/index.html, linhas 7923-7951.
   ========================================================================== */
import type { Status } from './numero.js';

/** TFG estimada em mL/min/1,73 m² pela CKD-EPI 2021 (creatinina, sem raca).
 *  TFGe = 142 × min(Scr/κ,1)^α × max(Scr/κ,1)^−1,200 × 0,9938^idade × 1,012 [mulher]
 *  κ = 0,7 (mulher) / 0,9 (homem); α = −0,241 (mulher) / −0,302 (homem).
 *  Creatinina em mg/dL, idade em anos (18 ou mais).
 *  Fonte: NIDDK, "Estimating GFR: adults" (CKD-EPI 2021); Inker 2021. Legado 7923. */
export function tfgCkdEpi2021(creatMgDl: number, idadeAnos: number, feminino: boolean): number {
  const k = feminino ? 0.7 : 0.9;
  const a = feminino ? -0.241 : -0.302;
  const r = creatMgDl / k;
  let g = 142 * Math.pow(Math.min(r, 1), a) * Math.pow(Math.max(r, 1), -1.2) * Math.pow(0.9938, idadeAnos);
  if (feminino) g *= 1.012;
  return g;
}

export type EstagioG = 'G1' | 'G2' | 'G3a' | 'G3b' | 'G4' | 'G5';
export type CategoriaA = 'A1' | 'A2' | 'A3';

/** Estagio G pela TFG (mL/min/1,73 m²): ≥90 G1, 60–89 G2, 45–59 G3a,
 *  30–44 G3b, 15–29 G4, <15 G5.
 *  Fonte: KDIGO 2012, item 1.2.4, tabela 5 (categorias de TFG). Legado 7929. */
export function estagioG(tfg: number): { c: EstagioG; d: string } {
  if (tfg >= 90) return { c: 'G1', d: 'TFG normal ou alta' };
  if (tfg >= 60) return { c: 'G2', d: 'redução leve' };
  if (tfg >= 45) return { c: 'G3a', d: 'redução leve a moderada' };
  if (tfg >= 30) return { c: 'G3b', d: 'redução moderada a grave' };
  if (tfg >= 15) return { c: 'G4', d: 'redução grave' };
  return { c: 'G5', d: 'falência renal' };
}

/** Categoria A pela relacao albumina/creatinina urinaria (mg/g):
 *  <30 A1, 30–300 A2, >300 A3. null/NaN -> null.
 *  Fonte: KDIGO 2012, item 1.2.4, tabela 6 (categorias de albuminuria). Legado 7937. */
export function categoriaA(racMgG: number | null | undefined): { c: CategoriaA; d: string } | null {
  if (racMgG == null || isNaN(racMgG)) return null;
  if (racMgG < 30) return { c: 'A1', d: 'normal a levemente aumentada' };
  if (racMgG <= 300) return { c: 'A2', d: 'moderadamente aumentada' };
  return { c: 'A3', d: 'gravemente aumentada' };
}

export type RiscoKdigo = 'baixo' | 'moderado' | 'alto' | 'muito alto';

/** Grade de prognostico G × A (verde / amarelo / laranja / vermelho).
 *  Fonte: KDIGO 2012, figura 2 ("Prognosis of CKD by GFR and albuminuria
 *  categories"). Legado 7943. */
export const KDIGO_RISCO: Record<EstagioG, Record<CategoriaA, RiscoKdigo>> = {
  G1: { A1: 'baixo', A2: 'moderado', A3: 'alto' },
  G2: { A1: 'baixo', A2: 'moderado', A3: 'alto' },
  G3a: { A1: 'moderado', A2: 'alto', A3: 'muito alto' },
  G3b: { A1: 'alto', A2: 'muito alto', A3: 'muito alto' },
  G4: { A1: 'muito alto', A2: 'muito alto', A3: 'muito alto' },
  G5: { A1: 'muito alto', A2: 'muito alto', A3: 'muito alto' },
};

/** Cor do orgao a partir do risco KDIGO (decisao do app, nao da diretriz).
 *  Fonte: legado, RISCO_ST (linha 7951). */
export const RISCO_ST: Record<RiscoKdigo, Status> = {
  baixo: 'ok',
  moderado: 'warn',
  alto: 'alert',
  'muito alto': 'alert',
};
