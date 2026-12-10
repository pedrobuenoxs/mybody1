/* Os 5 sistemas na aba Corpo: ler, aplicar a ultima avaliacao, gravar.
   Porte de legacy/index.html: saveSys (4471), fisAplica / fisAplicaTodos
   (8436-8447) e o "salvar" de renderSheet (8540-8572).

   A chave mybody_systems_v1 continua com o MESMO formato do app antigo
   (a tela antiga ainda le e grava nela). O app antigo grava o objeto SYS
   inteiro, com fr, tech, pos e note de DEF junto: aqui gravamos igual.
   Nenhuma regra clinica mora aqui: a conta e o estado vem de FISIO
   (@mybody/clinical). */

import { FISIO, numBR, type Campo, type Saida, type Valores } from "@mybody/clinical";
import { SISTEMAS, type Avaliacao, type Estado, type Perfil, type Sistema, type Sistemas } from "./chaves";
import { idadeDe } from "./chaves";

export const CHAVE_SISTEMAS = "mybody_systems_v1";

/* legacy STX / STBG / STTX / HEX (linhas 4447-4450) */
export const STX: Record<Estado, string> = { ok: "Sem alerta", warn: "Acompanhar", alert: "Atenção", none: "Sem dados" };
export const STBG: Record<Estado, string> = { ok: "#e3f8ef", warn: "#fcf0d8", alert: "#ffe6e2", none: "#eef1f3" };
export const STTX: Record<Estado, string> = { ok: "#0d7a55", warn: "#9a6a10", alert: "#b53528", none: "#566069" };
export const HEX: Record<Estado, string> = { ok: "#36d39a", warn: "#f2b13c", alert: "#ff6b5e", none: "#8896a0" };

/* legacy DEF[k].pos: so existe para o app antigo (posicao da marca no corpo
   antigo), mas vai junto no JSON que ele grava. Mantido para o JSON ficar igual. */
const POS: Record<Sistema, [number, number, number]> = {
  snc: [0, 0.75, 0.07],
  cardio: [0.03, 0.41, 0.06],
  resp: [-0.09, 0.4, 0.06],
  gastro: [0, 0.22, 0.05],
  renal: [0.13, 0.27, -0.03],
};

export function clona(s: Sistemas): Sistemas {
  return JSON.parse(JSON.stringify(s)) as Sistemas;
}

export function ultima(s: Sistemas, id: Sistema): Avaliacao | null {
  const a = s[id].fis;
  return a.length ? a[a.length - 1]! : null;
}

/* legacy fisAplica: o estado do sistema segue a ultima avaliacao, salvo se
   o medico marcou na mao. Devolve true se mudou. */
export function fisAplica(s: Sistemas, id: Sistema): boolean {
  const u = ultima(s, id);
  if (!u || !u.out || !u.out.status) return false;
  if (s[id].manual) return false;
  if (s[id].status !== u.out.status) {
    s[id].status = u.out.status;
    return true;
  }
  return false;
}

/* legacy fisAplicaTodos: roda ao abrir a ficha (ptOpen, linha 5147) */
export function fisAplicaTodos(s: Sistemas): boolean {
  let mudou = false;
  for (const k of SISTEMAS) if (fisAplica(s, k)) mudou = true;
  return mudou;
}

/* o que vai para mybody_systems_v1: o JSON.stringify(SYS) do app antigo,
   mesma ordem de chaves (DEF: fr, tech, pos, status, note, log; depois fis
   e manual, que o loadSys acrescenta). "manual" so aparece se existir no
   objeto (no legado, false fica gravado depois de "voltar ao calculado"). */
export function paraGravar(s: Sistemas): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const k of SISTEMAS) {
    const x = s[k];
    const o: Record<string, unknown> = { fr: x.fr, tech: x.tech, pos: POS[k], status: x.status, note: x.note, log: x.log, fis: x.fis };
    if (x.manual !== undefined) o.manual = x.manual;
    r[k] = o;
  }
  return r;
}

/* ---- o formulario de uma avaliacao (legacy renderSheet, "salvar") ---- */

/* valor inicial de um campo de texto: o padrao (c.pad) ja escrito com virgula */
export function valorInicial(c: Campo): string {
  return c.pad != null ? numBR(c.pad, c.casas == null ? 2 : c.casas) : "";
}

/* Le os campos exatamente como o legado: texto com a 1a virgula trocada por
   ponto e parseFloat; vazio vira null (erro se obrigatorio); fora da faixa
   min-max e erro mesmo em campo opcional. Opcao nao escolhida vira null. */
export function leCampos(
  campos: Campo[],
  texto: Record<string, string>,
  opcao: Record<string, string>,
): { v: Valores; faltou: Campo | null } {
  const v: Valores = {};
  let faltou: Campo | null = null;
  for (const c of campos) {
    if (c.opcoes) {
      const e = opcao[c.k] ?? "";
      if (e === "") {
        if (c.req) faltou = faltou || c;
        v[c.k] = null;
        continue;
      }
      v[c.k] = parseFloat(e);
      continue;
    }
    const raw = (texto[c.k] ?? "").trim().replace(",", ".");
    if (raw === "") {
      if (c.req) faltou = faltou || c;
      v[c.k] = null;
      continue;
    }
    const n = parseFloat(raw);
    if (isNaN(n) || n < c.min || n > c.max) {
      faltou = faltou || c;
      v[c.k] = null;
      continue;
    }
    v[c.k] = n;
  }
  return { v, faltou };
}

export function erroDoCampo(c: Campo): string {
  return `Confira o campo “${c.rot}”: informe um valor entre ${numBR(c.min, 2)} e ${numBR(c.max, 0)} ${c.un}.`;
}

/* data das avaliacoes: "dd/mm/aaaa"; dos registros livres: "dd/mm" (legado) */
function dois(n: number) {
  return String(n).padStart(2, "0");
}
export function dataLonga(d: Date) {
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
}
export function dataCurta(d: Date) {
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
}

/* Calcular e salvar. Devolve o novo SYS, ou o erro a mostrar.
   Igual ao legado: calc(v, historico ate aqui), empurra {ts,date,v,out},
   desfaz a marcacao manual e o estado volta a seguir a avaliacao. */
export function novaAvaliacao(
  atual: Sistemas,
  id: Sistema,
  v: Valores,
  perfil: Perfil | null,
  agora = new Date(),
): { sys: Sistemas } | { erro: string } {
  const M = FISIO[id];
  const out: Saida = M.calc(v, atual[id].fis, { idade: idadeDe(perfil, agora), sexo: perfil?.sexo ?? null, agora: agora.getTime() });
  if ("erro" in out) return { erro: out.erro };
  const s = clona(atual);
  s[id].fis.push({ ts: agora.getTime(), date: dataLonga(agora), v, out: out as unknown as Avaliacao["out"] });
  s[id].manual = false;
  fisAplica(s, id);
  return { sys: s };
}

/* botoes de estado: marca na mao (todos os 5 sistemas tem modulo FISIO) */
export function marcaNaMao(atual: Sistemas, id: Sistema, st: Estado): Sistemas {
  const s = clona(atual);
  s[id].status = st;
  if (FISIO[id]) s[id].manual = true;
  return s;
}

/* "voltar ao calculado" */
export function voltaAoCalculado(atual: Sistemas, id: Sistema): Sistemas {
  const s = clona(atual);
  s[id].manual = false;
  fisAplica(s, id);
  return s;
}

/* "Registrar medicao": texto livre com data dd/mm */
export function novoRegistro(atual: Sistemas, id: Sistema, texto: string, agora = new Date()): Sistemas | null {
  const value = texto.trim();
  if (!value) return null;
  const s = clona(atual);
  s[id].log.push({ date: dataCurta(agora), ts: agora.getTime(), value });
  return s;
}

export function apagaRegistro(atual: Sistemas, id: Sistema, i: number): Sistemas {
  const s = clona(atual);
  s[id].log.splice(i, 1);
  return s;
}
