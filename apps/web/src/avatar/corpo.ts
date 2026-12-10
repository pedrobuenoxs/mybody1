/* Regras do avatar copiadas do app antigo (legacy/index.html), sem
   three.js: qual corpo carregar, cor da pele, cor do cabelo, ritmo da
   respiracao. Mudou aqui, tem que mudar igual la (e vice-versa) enquanto
   os dois existirem. Nada aqui e calculo clinico. */
import type { Perfil } from "../api";

/* onde ficam os arquivos 3D. A versao vai no caminho porque o celular
   guarda GLB por muito tempo: arquivo novo, pasta nova (v1 -> v2).
   scripts/prontuario.mjs confere que este texto e o mesmo de la. */
export const BASE_3D = "/3d/v1/";

/* idade em anos completos (legacy ageNumber/getAge) */
export function idade(p: Perfil | null, hoje = new Date()): number | null {
  if (!p) return null;
  if (p.idade != null && !isNaN(Number(p.idade))) return Number(p.idade);
  if (!p.nascimento) return null;
  const b = new Date(p.nascimento);
  if (isNaN(b.getTime())) return null;
  let a = hoje.getFullYear() - b.getFullYear();
  const m = hoje.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < b.getDate())) a--;
  return a >= 0 ? a : null;
}

/* legacy faixaEtaria */
export function faixaEtaria(a: number | null) {
  if (a == null) return "adulto";
  if (a < 3) return "bebe";
  if (a < 12) return "crianca";
  if (a < 18) return "adolescente";
  if (a < 65) return "adulto";
  return "idoso";
}

function numero(v: unknown) {
  return parseFloat(String(v ?? "").replace(",", "."));
}

/* legacy porteDoCorpo: IMC so no adulto/idoso; crianca fica no porte medio
   (as curvas de IMC por idade da OMS ainda nao estao no app) */
export function porteDoCorpo(faixa: string, p: Perfil | null) {
  if (faixa === "bebe" || faixa === "crianca" || faixa === "adolescente") return "normal";
  const peso = numero(p?.peso);
  let alt = numero(p?.altura);
  if (!(peso > 0) || !(alt > 0)) return "normal";
  if (alt > 3) alt = alt / 100;
  const imc = peso / (alt * alt);
  if (!(imc > 0) || !isFinite(imc)) return "normal";
  /* cortes de IMC do adulto: OMS, WHO Technical Report Series 894 (2000).
     So escolhem o formato do corpo desenhado; nao aparecem na tela. */
  if (imc < 18.5) return "magro";
  if (imc >= 30) return "gordo";
  return "normal";
}

/* legacy corpoChave: "adulto-f-normal" etc. (30 corpos em corpos/) */
export function corpoChave(p: Perfil | null) {
  const faixa = faixaEtaria(idade(p));
  return `${faixa}-${p?.sexo === "Feminino" ? "f" : "m"}-${porteDoCorpo(faixa, p)}`;
}

/* legacy skinColor: 0..100 ao longo de 8 tons */
const SKIN_STOPS = ["#ffe7d0", "#f8d0ad", "#eab38a", "#d39466", "#b87844", "#9b5e30", "#7a4724", "#5a3318"];
function hxc(h: string) {
  return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)];
}
export function corDaPele(p: Perfil | null): string {
  if (p?.skin == null) return "#e7b59c"; /* legacy bodyParams: sem escolha */
  const t = Math.max(0, Math.min(1, (Number(p.skin) || 0) / 100));
  const n = SKIN_STOPS.length - 1;
  const f = t * n;
  const i = Math.floor(f);
  if (i >= n) return SKIN_STOPS[n]!;
  const a = hxc(SKIN_STOPS[i]!);
  const b = hxc(SKIN_STOPS[i + 1]!);
  const k = f - i;
  const c = (x: number) => Math.round(a[x]! + (b[x]! - a[x]!) * k);
  return `rgb(${c(0)},${c(1)},${c(2)})`;
}

/* legacy bodyParams.hairColor (as faixas daqui sao as do bodyParams, nao as de faixaEtaria) */
export function corDoCabelo(a: number | null) {
  const cat = a == null ? "adult" : a < 2 ? "baby" : a < 13 ? "child" : a < 60 ? "adult" : "elder";
  return cat === "elder" ? "#dadad6" : cat === "baby" ? "#d8b88a" : "#3a2a20";
}

/* legacy respDaIdade: ciclos por segundo, so para a animacao parecer
   natural; nunca e mostrado como medida do paciente */
export function respDaIdade(a: number | null) {
  if (a == null) return 14 / 60;
  if (a < 1) return 38 / 60;
  if (a < 3) return 28 / 60;
  if (a < 6) return 24 / 60;
  if (a < 12) return 20 / 60;
  if (a < 18) return 16 / 60;
  if (a < 65) return 14 / 60;
  return 16 / 60;
}
