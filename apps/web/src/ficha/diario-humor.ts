/* Humor relatado pelo paciente: porte de legacy/index.html, linhas 5789-5826
   (MOODS, moodColor, moodLabel, renderMood) e do check-in diario, que grava
   na mesma lista. O clima saiu (mandava a localizacao do aparelho para um
   servico de fora); registros antigos que ja tem temperatura continuam
   mostrando o que foi gravado. */

import { leLista } from "./chaves";

/* um item de mybody_mood_v1, no formato do app antigo */
export type RegistroHumor = {
  m?: number; /* 1 a 5 (MOODS) */
  date?: string; /* "dd/mm" */
  ts?: number;
  pain?: number; /* 0 a 3: nenhuma, leve, moderada, forte (check-in) */
  painLoc?: string[];
  note?: string;
  temp?: number; /* so em registros antigos (clima) */
  code?: number;
  cond?: string;
};

export const MOODS = [
  { m: 1, l: "Muito mal", c: "#e0463c" },
  { m: 2, l: "Mal", c: "#f0883c" },
  { m: 3, l: "Neutro", c: "#d9b62a" },
  { m: 4, l: "Bem", c: "#6cc24a" },
  { m: 5, l: "Muito bem", c: "#1aa06f" },
] as const;

export const moodColor = (m: number) => MOODS.find((x) => x.m === m)?.c ?? "#888";
export const moodLabel = (m: number) => MOODS.find((x) => x.m === m)?.l ?? "";

export const leHumor = (t: string | undefined) => leLista<RegistroHumor>(t);

/* o registro que o app antigo cria ao tocar num humor (sem clima) */
export function novoHumor(m: number, agora = new Date()): RegistroHumor {
  const ds = `${String(agora.getDate()).padStart(2, "0")}/${String(agora.getMonth() + 1).padStart(2, "0")}`;
  return { m, date: ds, ts: agora.getTime() };
}

const DOR = ["", "leve", "moderada", "forte"];

/* linha de cima do registro: "Bem · dor leve (cabeça) · 24°" */
export function tituloHumor(e: RegistroHumor): string {
  const tt: string[] = [];
  if (e.m) tt.push(moodLabel(e.m));
  if (e.pain) tt.push("dor " + (DOR[e.pain] ?? "") + (e.painLoc && e.painLoc.length ? " (" + e.painLoc.join(", ").toLowerCase() + ")" : ""));
  if (e.temp != null) tt.push(e.temp + "°");
  return tt.join(" · ") || "Registro";
}

/* linha de baixo: a nota; sem nota, a condicao do tempo gravada */
export const detalheHumor = (e: RegistroHumor) => e.note || e.cond || "";

/* cor do ponto: a do humor; registro sem humor (so dor) fica cinza */
export const corHumor = (e: RegistroHumor) => (e.m ? moodColor(e.m) : "#c9ccd6");
