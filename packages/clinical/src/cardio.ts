/* ===== CORACAO / PRESSAO ===================================================
   Classificacao da pressao arterial, Diretriz Brasileira de Hipertensao
   Arterial 2025 (SBC/SBH/SBN). Mudou em relacao a 2020: a categoria "PA otima"
   foi removida e a pre-hipertensao passou a comecar em 120/80. Classifica-se
   pelo MAIOR entre sistolica e diastolica.
   Porte fiel de legacy/index.html, linhas 7953-7969.
   ========================================================================== */
import type { Status } from './numero.js';

/** Classe da PA de consultorio (mmHg): normal <120 e <80; pre-hipertensao
 *  120–139 ou 80–89; estagio 1 140–159 ou 90–99; estagio 2 160–179 ou
 *  100–109; estagio 3 ≥180 ou ≥110. Vale a pior das duas.
 *  Fonte: Diretriz Brasileira de Hipertensao Arterial 2025, tabela de
 *  classificacao da PA de consultorio (≥ 18 anos). Legado 7957. */
export function classePA(pasMmHg: number, padMmHg: number): { c: string; d: string; st: Status } {
  const pas = pasMmHg, pad = padMmHg;
  if (pas >= 180 || pad >= 110) return { c: 'HA estágio 3', d: 'hipertensão grave', st: 'alert' };
  if (pas >= 160 || pad >= 100) return { c: 'HA estágio 2', d: 'hipertensão moderada', st: 'alert' };
  if (pas >= 140 || pad >= 90) return { c: 'HA estágio 1', d: 'hipertensão leve', st: 'alert' };
  if (pas >= 120 || pad >= 80) return { c: 'Pré-hipertensão', d: 'acima do normal', st: 'warn' };
  return { c: 'PA normal', d: 'dentro do normal', st: 'ok' };
}

/** Frequencia cardiaca em repouso (bpm): <60 bradicardia, >100 taquicardia.
 *  Fonte: faixa de repouso do adulto (60–100 bpm) usada pelo legado, sem
 *  diretriz citada (legado 7964). */
export function classeFC(fcBpm: number | null | undefined): { c: string; d: string } | null {
  if (fcBpm == null || isNaN(fcBpm)) return null;
  if (fcBpm < 60) return { c: 'Bradicardia', d: 'FC abaixo de 60 bpm' };
  if (fcBpm > 100) return { c: 'Taquicardia', d: 'FC acima de 100 bpm' };
  return { c: 'FC normal', d: 'entre 60 e 100 bpm' };
}
