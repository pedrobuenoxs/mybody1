/* ===== IMC ==================================================================
   Indice de massa corporal e a classificacao do ADULTO.
   Porte fiel de legacy/index.html, linhas 4495-4496 (calcImc, imcCat).
   Fonte: OMS, Obesity: preventing and managing the global epidemic, WHO
   Technical Report Series 894, 2000, tabela 2.1 (adultos): baixo peso
   < 18,5; normal 18,5-24,9; sobrepeso (pre-obeso) 25,0-29,9; obesidade
   >= 30,0 kg/m².
   Em crianca e adolescente o corte certo vem das curvas de IMC por idade da
   OMS (2006/2007), que este modulo NAO tem.
   ========================================================================== */
import { parseNum } from './numero.js';

/** IMC em kg/m² a partir do perfil: peso em kg, altura em CENTIMETROS
 *  (texto com virgula aceito, via parseNum). Peso ou altura ausente, zero
 *  ou invalido -> null.
 *  Fonte: IMC = peso / altura², OMS TRS 894 (2000). Legado calcImc (4495). */
export function calcImc(p: { peso?: unknown; altura?: unknown }): number | null {
  const w = parseNum(p.peso), h = parseNum(p.altura) / 100;
  if (!w || !h) return null;
  return w / (h * h);
}

export type CategoriaImc = 'abaixo' | 'normal' | 'sobrepeso' | 'obesidade';

/** Categoria do IMC no adulto: < 18,5 'abaixo'; < 25 'normal';
 *  < 30 'sobrepeso'; senao 'obesidade'.
 *  Fonte: OMS, WHO TRS 894, 2000, tabela 2.1. Legado imcCat (4496). */
export function imcCat(v: number): CategoriaImc {
  if (v < 18.5) return 'abaixo';
  if (v < 25) return 'normal';
  if (v < 30) return 'sobrepeso';
  return 'obesidade';
}

/** A fonte, para mostrar na tela ao lado do IMC. */
export const IMC_FONTE = 'OMS, WHO Technical Report Series 894, 2000 (adultos).';
