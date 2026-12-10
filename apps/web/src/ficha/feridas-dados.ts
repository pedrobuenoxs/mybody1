/* Feridas e dor marcadas no corpo: os dados (porte de legacy/index.html,
   linhas 7054-7113 e 7202-7250, criaAchado 7448).

   Chaves e formatos IGUAIS aos do app antigo (os dados ja gravados
   continuam valendo):
   - mybody_achados_v1 = {v:1, itens:[achado]}; achado = {id, tipo, titulo,
     etiologia, uv:[u,v], regiao, inicio, fechado, registros:[...]}.
   - mybody_fotos_v1 = {<id da foto>: "data:image/jpeg;base64,..."}; o
     registro da ferida guarda so o id (foto: "f<ts>").
   As regras e os textos clinicos (PUSH, area, Sheehan, NRS, Farrar) estao
   em @mybody/clinical; aqui ha so armazenamento, nome da regiao e foto. */

import type { AchadoCorpo, RegistroDor, RegistroFerida } from "@mybody/clinical";
import { leJson } from "./chaves";

export const CHAVE_ACHADOS = "mybody_achados_v1";
export const CHAVE_FOTOS = "mybody_fotos_v1";

export type Registro = RegistroFerida & RegistroDor;
export type Achado = AchadoCorpo<Registro> & {
  id: string;
  tipo: "ferida" | "dor";
  titulo: string;
  etiologia: string;
  uv: [number, number];
  regiao: string;
  inicio: string;
  fechado: string | null;
  registros: Registro[];
};
export type Achados = { v: 1; itens: Achado[] };
export type Fotos = Record<string, string>;

/** legado loadAchados: so os itens, o resto e refeito */
export function leAchados(t: string | undefined): Achados {
  const r = leJson(t) as { itens?: unknown } | null;
  return { v: 1, itens: r && Array.isArray(r.itens) ? (r.itens as Achado[]) : [] };
}
/** legado loadFotos */
export function leFotos(t: string | undefined): Fotos {
  const r = leJson(t);
  if (!r || typeof r !== "object") return {};
  /* so fotos embutidas: um endereco de fora faria o aparelho do paciente
     pedir algo a terceiros ao abrir a ferida */
  const limpo: Fotos = {};
  for (const [k, v] of Object.entries(r)) if (typeof v === "string" && v.startsWith("data:image/")) limpo[k] = v;
  return limpo;
}

/** legado achadoNovoId */
export const novoId = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** AAAA-MM-DD de hoje, no fuso do aparelho (legado criaAchado / faFech) */
export function hojeIso(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/** legado criaAchado: mesmo formato e mesma ordem de chaves */
export function novoAchado(tipo: "ferida" | "dor", uv: [number, number], p: { x: number; y: number; z: number }): Achado {
  const a: Achado = { id: novoId(), tipo, titulo: "", etiologia: "", uv: [uv[0], uv[1]], regiao: nomeDaRegiao(p), inicio: hojeIso(), fechado: null, registros: [] };
  a.titulo = a.regiao.charAt(0).toUpperCase() + a.regiao.slice(1);
  return a;
}

/* ---- nome da regiao (legado nomeDaRegiao, 7202) -----------------------
   Sugestao, nao verdade: o nome sai de uma regra geometrica e o campo
   fica editavel. O ponto e exato; a palavra e um palpite.
   LADO: na malha do corpo, +x e a ESQUERDA DO PACIENTE (convencao do
   atlas); quem olha a tela ve essa metade a sua direita. Por isso a
   etiqueta vem da coordenada, nunca da tela. */
export function nomeDaRegiao(p: { x: number; y: number; z: number }): string {
  const { x, y, z } = p;
  const lado = x > 0.022 ? "esquerd" : x < -0.022 ? "direit" : null;
  const L = (m?: string) => (lado ? " " + lado + (m || "o") : "");
  const frente = z >= 0;
  const face = frente ? "face anterior" : "face posterior";
  /* braco: fora da largura do tronco, do ombro para baixo */
  if (Math.abs(x) > 0.215 && y > -0.2) {
    if (Math.abs(x) > 0.63) return "mão" + L("a");
    if (Math.abs(x) > 0.54) return "punho" + L("o");
    if (Math.abs(x) > 0.4) return "antebraço" + L("o") + ", " + face;
    if (Math.abs(x) > 0.345) return "cotovelo" + L("o");
    if (Math.abs(x) > 0.245) return "braço" + L("o") + ", " + face;
    return "ombro" + L("o");
  }
  if (y > 0.72) return "couro cabeludo";
  if (y > 0.635) return frente ? "face" + (lado ? ", lado " + lado + "o" : "") : "região occipital";
  if (y > 0.545) return frente ? "região cervical anterior" : "nuca";
  if (y > 0.46) return (frente ? "região supraclavicular" : "dorso alto") + L("o");
  if (y > 0.26) return frente ? "tórax" + L("o") : "dorso" + L("o");
  if (y > 0.08) return frente ? "abdome" + (lado ? ", flanco " + lado + "o" : "") : "região lombar" + L("o");
  if (y > -0.04) return frente ? "região inguinal" + L("a") : "região sacral";
  if (y > -0.1) return "região glútea" + L("a");
  if (y > -0.42) return "coxa" + L("a") + ", " + face;
  if (y > -0.5) return frente ? "joelho" + L("o") : "fossa poplítea" + L("a");
  if (y > -0.76) return "perna" + L("a") + ", " + face;
  if (y > -0.83) return frente ? "tornozelo" + L("o") : "calcâneo" + L("o");
  return frente ? "dorso do pé" + L("o") : "planta do pé" + L("o");
}

/* ---- tamanho da marca (legado alturaReal / raioLocal / desenhaFeridas) ----
   A malha tem 1,80 unidades de altura seja qual for a altura real, entao
   centimetro vira unidade pela regra de tres. */
export function alturaReal(altura: unknown): number {
  const h = parseFloat(String(altura ?? ""));
  return h && h > 30 && h < 260 ? h : 170;
}
export function raioLocal(cm: number, altura: number): number {
  const u = cm / 100 / (altura / 100) * 1.8;
  return Math.max(0.011, Math.min(0.075, u / 2));
}
/** raio da marca: a ferida pelo maior lado medido (1,6 cm sem medida); a dor
 *  nao tem tamanho, o circulo cresce um pouco com a intensidade (NRS 5 sem registro) */
export function raioDaMarca(a: Achado, u: Registro | null, altura: number): number {
  if (a.tipo === "dor") {
    const n = u && u.nrs != null ? u.nrs : 5;
    return raioLocal(1.1 + n * 0.22, altura);
  }
  const larg = u && u.larg != null && u.comp != null ? Math.max(u.comp, u.larg) : 1.6;
  return raioLocal(larg, altura);
}

/* ---- datas (legado dataBR / dataCurta) ---- */
export function dataBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const p = String(iso).split("-");
  return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : iso;
}
export function dataCurta(ts: number | undefined): string {
  const d = new Date(ts || Date.now());
  return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
}

/* ---- fotos (legado FOTO_LADO / FOTO_Q / FOTO_TETO, reduzirFoto) ----------
   As fotos ficam DENTRO da ficha (mybody_fotos_v1), entao sao reduzidas no
   aparelho e o total tem teto: 640 px no lado maior, JPEG 0,62, 700 KB por
   paciente. O servidor aceita ate 1,9 MB por chave. */
export const FOTO_LADO = 640;
export const FOTO_Q = 0.62;
export const FOTO_TETO = 700 * 1024;

export function fotosBytes(f: Fotos): number {
  let t = 0;
  for (const k in f) if (Object.prototype.hasOwnProperty.call(f, k) && f[k]) t += f[k]!.length;
  return Math.round(t * 0.75); /* base64 -> bytes */
}
export function fotoKb(n: number): string {
  return n / 1024 < 1024 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1).replace(".", ",") + " MB";
}
/** reduz a imagem como o legado; null se nao deu para ler */
export function reduzirFoto(file: File): Promise<string | null> {
  return new Promise((ok) => {
    try {
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          try {
            const k = Math.min(1, FOTO_LADO / Math.max(im.width, im.height));
            const w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
            const cv = document.createElement("canvas");
            cv.width = w;
            cv.height = h;
            cv.getContext("2d")!.drawImage(im, 0, 0, w, h);
            ok(cv.toDataURL("image/jpeg", FOTO_Q));
          } catch {
            ok(null);
          }
        };
        im.onerror = () => ok(null);
        im.src = String(fr.result);
      };
      fr.onerror = () => ok(null);
      fr.readAsDataURL(file);
    } catch {
      ok(null);
    }
  });
}
