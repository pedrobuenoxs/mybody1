/* Cores e nomes do estado de cada sistema, iguais ao app antigo
   (legacy/index.html, linhas 4446-4450: HEX, STX, STBG, STTX).
   O estado e o que esta gravado na ficha; aqui nada e recalculado. */

import type { Estado } from "./chaves";

export const HEX_ESTADO: Record<Estado, string> = { ok: "#36d39a", warn: "#f2b13c", alert: "#ff6b5e", none: "#8896a0" };
export const STX: Record<Estado, string> = { ok: "Sem alerta", warn: "Acompanhar", alert: "Atenção", none: "Sem dados" };
export const STBG: Record<Estado, string> = { ok: "#e3f8ef", warn: "#fcf0d8", alert: "#ffe6e2", none: "#eef1f3" };
export const STTX: Record<Estado, string> = { ok: "#0d7a55", warn: "#9a6a10", alert: "#b53528", none: "#566069" };

/* So para mostrar (nada e gravado): um sistema sem avaliacao, sem registro
   e sem marcacao do medico aparece como "Sem dados", e nao "Sem alerta".
   O estado gravado na ficha continua o mesmo (revisao de UX, dez/2026). */
export function estadoMostrado(s: { status: Estado; fis?: unknown[]; log?: unknown[]; manual?: boolean }): Estado {
  if (!s.fis?.length && !s.log?.length && !s.manual) return "none";
  return s.status;
}
