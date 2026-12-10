/* Ciclo menstrual: porte fiel de legacy/index.html, linhas 5741-5788
   (loadGyneco, stripT, parseISO, addD, fmtDM, phaseOf, renderCiclo, drawCal).
   As contas ficam iguais ao app antigo, inclusive o arredondamento de dias
   (Math.round da diferenca em ms) e o "ciclo regular" de 28/5 dias quando
   nada foi gravado. Isto e calendario, nao conta clinica. */

import { leJson } from "./chaves";

/* mybody_gyneco: { lmp: "AAAA-MM-DD" (pode ser ""), cycle: dias, period: dias } */
export type Ciclo = { lmp?: string; cycle?: number; period?: number };

/* legacy loadGyneco: JSON ou {} */
export function leCiclo(t: string | undefined): Ciclo {
  const g = leJson(t);
  return g && typeof g === "object" && !Array.isArray(g) ? (g as Ciclo) : {};
}

/* o que o app antigo grava ao tocar "Salvar" (cicloSave): vazio ou 0 vira 28 / 5 */
export function cicloParaGravar(lmp: string, cyc: string, per: string): Required<Ciclo> {
  return { lmp, cycle: parseInt(cyc, 10) || 28, period: parseInt(per, 10) || 5 };
}

export const stripT = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export function parseISO(s: string | undefined): Date | null {
  const p = (s || "").split("-");
  return p.length === 3 ? new Date(+p[0]!, +p[1]! - 1, +p[2]!) : null;
}
export function addD(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export const fmtDM = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

export type Fase = "mens" | "ovu" | "fert" | "";

/* legacy phaseOf: dia do ciclo; ovulacao 14 dias antes do proximo;
   fertil de 4 dias antes ate 1 depois da ovulacao */
export function phaseOf(dt: Date, lmp: Date, cyc: number, per: number): Fase {
  const d = Math.round((+stripT(dt) - +stripT(lmp)) / 86400000);
  const dc = ((d % cyc) + cyc) % cyc;
  const ov = cyc - 14;
  if (dc < per) return "mens";
  if (dc === ov) return "ovu";
  if (dc >= ov - 4 && dc <= ov + 1) return "fert";
  return "";
}

/* legacy renderCiclo: proxima menstruacao, ovulacao e janela fertil */
export function previsao(g: Ciclo, hoje = new Date()) {
  const lmp = parseISO(g.lmp);
  if (!g.lmp || !lmp) return null;
  const cyc = g.cycle || 28;
  const today = stripT(hoje);
  const dT = Math.round((+today - +lmp) / 86400000);
  let k = Math.floor(dT / cyc);
  if (dT < 0) k = Math.ceil(dT / cyc);
  const curStart = addD(lmp, k * cyc);
  const proxima = addD(curStart, cyc);
  let ov = addD(curStart, cyc - 14);
  if (ov < today) ov = addD(ov, cyc);
  return { proxima, ovulacao: ov, fertilDe: addD(ov, -5), fertilAte: addD(ov, 1) };
}

export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/* legacy drawCal: as casas do mes (null = casa vazia antes do dia 1) */
export function diasDoMes(g: Ciclo, ano: number, mes: number, hoje = new Date()) {
  const lmp = parseISO(g.lmp);
  const cyc = g.cycle || 28;
  const per = g.period || 5;
  const inicio = new Date(ano, mes, 1).getDay();
  const dim = new Date(ano, mes + 1, 0).getDate();
  const today = stripT(hoje);
  const casas: Array<{ dia: number; fase: Fase; hoje: boolean } | null> = [];
  for (let i = 0; i < inicio; i++) casas.push(null);
  for (let d = 1; d <= dim; d++) {
    const dt = new Date(ano, mes, d);
    casas.push({ dia: d, fase: lmp ? phaseOf(dt, lmp, cyc, per) : "", hoje: +dt === +today });
  }
  return casas;
}
