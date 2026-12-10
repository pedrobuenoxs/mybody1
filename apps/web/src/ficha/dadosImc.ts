/* IMC da aba Dados: o mesmo do Resumo (resumo-imc.ts, porte fiel de
   legacy calcImc / imcCat; faixas da OMS, WHO Technical Report Series 894,
   2000). Um so lugar para os cortes; nao mudar sem o clinical-logic. */

export { calcImc, imcCat, imcCatTexto, imcTexto, FONTE_IMC } from "./resumo-imc";

/* iniciais do cartao: primeira letra das DUAS primeiras palavras
   (legacy initials, linha 5377; diferente de iniciais() de componentes.tsx) */
export function iniciaisDoPerfil(n: string): string {
  const p = n.trim().split(/\s+/);
  return ((p[0]?.[0] || "") + (p[1] ? p[1][0] : "")).toUpperCase();
}
