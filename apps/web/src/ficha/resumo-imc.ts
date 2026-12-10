/* IMC: porte fiel de legacy calcImc e imcCat (linhas 4495-4496).
   Faixas da OMS: abaixo de 18,5 baixo peso; 18,5 a 24,9 normal; 25 a 29,9
   sobrepeso; 30 ou mais obesidade. Fonte: WHO, Obesity: preventing and
   managing the global epidemic, Technical Report Series 894, 2000.
   (Pendente: mover para @mybody/clinical com teste de paridade.)
   O "risco cardiovascular pelo IMC" do app antigo (cardioRisk) NAO veio:
   era uma heuristica sem escore validado; aguarda decisao do medico. */

import { parseNum } from "@mybody/clinical";
import type { Perfil } from "./chaves";

/* peso em kg, altura em cm; null se faltar um dos dois */
export function calcImc(p: Perfil): number | null {
  const w = parseNum(p.peso);
  const h = parseNum(p.altura) / 100;
  if (!w || !h) return null;
  return w / (h * h);
}

export function imcCat(v: number): string {
  if (v < 18.5) return "abaixo";
  if (v < 25) return "normal";
  if (v < 30) return "sobrepeso";
  return "obesidade";
}

/* So na tela: "abaixo" sozinho nao e categoria. A chave de imcCat (porte
   fiel do legado) nao muda; aqui so o nome mostrado. */
const NOME_IMC: Record<string, string> = { abaixo: "baixo peso", normal: "peso normal" };
export const imcCatTexto = (v: number) => NOME_IMC[imcCat(v)] ?? imcCat(v);

/* a mesma fonte no Resumo e em Dados */
export const FONTE_IMC = "Faixas do IMC: OMS (WHO TRS 894, 2000): baixo peso < 18,5; peso normal 18,5–24,9; sobrepeso 25–29,9; obesidade ≥ 30.";

/* como o app antigo mostra: uma casa, virgula */
export const imcTexto = (v: number) => v.toFixed(1).replace(".", ",");
