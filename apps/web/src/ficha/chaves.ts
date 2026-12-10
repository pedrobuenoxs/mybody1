/* As chaves da ficha, no MESMO formato que o app antigo grava (cada uma e
   um texto JSON em /api/prontuario/:id). Enquanto as telas antigas e as
   novas convivem, os dados precisam ser os mesmos dos dois lados.
   Cada leitor repete o "load" do app antigo (legacy/index.html), com o
   mesmo padrao quando a chave nao existe. */

import type { Perfil, Sistema, Estado } from "../api";
export { SISTEMAS } from "../api";
export type { Perfil, Sistema, Estado } from "../api";

export function leJson(texto: string | undefined): unknown {
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/* ---- mybody_profile (legacy loadProfile) ---- */
export function lePerfil(t: string | undefined): Perfil | null {
  const p = leJson(t);
  return p && typeof p === "object" ? (p as Perfil) : null;
}

/* ---- mybody_systems_v1 (legacy DEF + loadSys, linhas 4454-4472) ---- */
export type Registro = { value: string; date: string; ts?: number };
/* uma avaliacao de um modulo (FISIO): entradas e o que o calculo devolveu */
export type Avaliacao = { ts: number; date: string; v: Record<string, unknown>; out: Record<string, unknown> & { status?: Estado } };
export type EstadoSistema = {
  fr: string;
  tech: string;
  status: Estado;
  note: string;
  log: Registro[];
  fis: Avaliacao[];
  manual?: boolean;
};
export const DEF_SISTEMAS: Record<Sistema, Omit<EstadoSistema, "fis">> = {
  snc: { fr: "Sistema neurológico", tech: "Cérebro e medula espinhal", status: "ok", note: "Sem queixas relevantes no último período.", log: [] },
  cardio: { fr: "Sistema cardiovascular", tech: "Coração, aorta e circulação", status: "ok", note: "Acompanhe pressão e colesterol periodicamente.", log: [] },
  resp: { fr: "Sistema respiratório", tech: "Pulmões, traqueia e brônquios", status: "ok", note: "Respiração dentro do esperado.", log: [] },
  gastro: { fr: "Sistema gastrointestinal", tech: "Estômago, fígado e intestinos", status: "ok", note: "Sem alterações registradas.", log: [] },
  renal: { fr: "Sistema renal", tech: "Rins, ureteres e bexiga", status: "ok", note: "Acompanhe creatinina e exame de urina.", log: [] },
};
export type Sistemas = Record<Sistema, EstadoSistema>;
export function leSistemas(t: string | undefined): Sistemas {
  const b = JSON.parse(JSON.stringify(DEF_SISTEMAS)) as Sistemas;
  const s = leJson(t) as Record<string, Partial<EstadoSistema>> | null;
  if (s && typeof s === "object")
    for (const k of Object.keys(b) as Sistema[]) {
      const x = s[k];
      if (!x) continue;
      if (x.status) b[k].status = x.status;
      if (x.log) b[k].log = x.log;
      if (x.fis) b[k].fis = x.fis;
      if (x.manual) b[k].manual = true;
    }
  for (const k of Object.keys(b) as Sistema[]) b[k].fis = b[k].fis || [];
  return b;
}

/* ---- mybody_clinical_v1 (legacy loadClinical) ---- */
export const LISTAS_CLINICAS = ["comorbidades", "medicamentos", "doencas", "cirurgias"] as const;
export type ListaClinica = (typeof LISTAS_CLINICAS)[number];
export type Clinico = Record<ListaClinica, string[]>;
export function leClinico(t: string | undefined): Clinico {
  const d: Clinico = { comorbidades: [], medicamentos: [], doencas: [], cirurgias: [] };
  const r = (leJson(t) ?? {}) as Record<string, unknown>;
  for (const k of LISTAS_CLINICAS) if (Array.isArray(r[k])) d[k] = r[k] as string[];
  return d;
}

/* ---- mybody_exams_v1 (legacy loadExams): f=1 quando tem anexo no R2 ---- */
export type Exame = { nome: string; resultado?: string; laudo?: string; data: string; ts: number; f?: 1; fn?: string };
export function leExames(t: string | undefined): Exame[] {
  const r = leJson(t);
  return Array.isArray(r) ? (r as Exame[]) : [];
}

/* le uma lista generica (humor, achados, fotos...) */
export function leLista<T>(t: string | undefined): T[] {
  const r = leJson(t);
  return Array.isArray(r) ? (r as T[]) : [];
}

/* idade: legacy getAge + ageNumber (linhas 4482 e 4492), igual ao
   original, ate no jeito de ler a data (new Date("AAAA-MM-DD") e meia-noite
   UTC). A idade entra no CKD-EPI: mudar aqui muda resultado clinico. */
export function idadeDe(p: Perfil | null, n = new Date()): number | null {
  if (p && p.idade != null && !isNaN(p.idade)) return p.idade;
  const d = p?.nascimento;
  if (!d) return null;
  const b = new Date(d);
  let a = n.getFullYear() - b.getFullYear();
  const m = n.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && n.getDate() < b.getDate())) a--;
  return a >= 0 ? a : null;
}

/* data de hoje como o app antigo grava ("dd/mm/aaaa") */
export function hojeBR(d = new Date()): string {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/* So na tela: os textos de @mybody/clinical dizem "doente" (iguais ao app
   antigo, comparados nos testes de paridade). Para o leitor brasileiro,
   "paciente". Muda so a palavra, nunca numero ou corte. */
export const comPaciente = (t: string) => t.replace(/\bdoente(s?)\b/g, "paciente$1");
