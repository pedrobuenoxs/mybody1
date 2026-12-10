/* ===== VELOCIDADE DE MUDANCA ===============================================
   Quanto a variavel anda por ano: minimos quadrados sobre (tempo, valor).
   E o sinal longitudinal: no rim, o KDIGO 2012 (item 2.1.3) chama de
   progressao rapida uma queda sustentada maior que 5 mL/min/1,73 m² ao ano.
   Porte fiel de legacy/index.html, linha 7973.
   ========================================================================== */

/** Um registro guardado de avaliacao (SYS[id].fis[i] no legado). */
export interface Registro {
  ts?: number;
  date?: string;
  v?: Record<string, unknown> | null;
  out?: {
    serie?: number | null;
    principal?: { val?: string; un?: string; rot?: string } | null;
    status?: string;
    [k: string]: unknown;
  } | null;
}

export const MS_ANO = 365.25 * 24 * 3600 * 1000;
export const MS_MES = 30.44 * 24 * 3600 * 1000;

/** Inclinacao da reta de minimos quadrados, em unidades por ano.
 *  Usa os registros com out.serie numerica e ts, mais o valor atual (no
 *  instante tsAtual, ou agora). Precisa de 2 pontos e de pelo menos 1 mes
 *  entre o PRIMEIRO e o ULTIMO ponto (na ordem recebida; nao reordena).
 *  t0 = primeiro ponto; ano = 365,25 dias; mes = 30,44 dias.
 *  Fonte: regressao linear simples; uso clinico pelo KDIGO 2012, item 2.1.3.
 *  Legado 7973. */
export function tendenciaAno(
  hist: ReadonlyArray<Registro | null | undefined> | null | undefined,
  valorAtual: number | null | undefined,
  tsAtual: number | null | undefined,
): { porAno: number; n: number; meses: number } | null {
  const pts: Array<{ t: number; v: number }> = [];
  (hist || []).forEach((h) => {
    if (h && h.out && h.out.serie != null && !isNaN(h.out.serie) && h.ts) pts.push({ t: h.ts, v: h.out.serie });
  });
  if (valorAtual != null && !isNaN(valorAtual)) pts.push({ t: tsAtual || Date.now(), v: valorAtual });
  if (pts.length < 2) return null;
  const t0 = pts[0]!.t, n = pts.length;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  pts.forEach((p) => {
    const x = (p.t - t0) / MS_ANO; /* anos */
    sx += x; sy += p.v; sxy += x * p.v; sxx += x * x;
  });
  const den = n * sxx - sx * sx;
  if (Math.abs(den) < 1e-12) return null;
  const meses = (pts[n - 1]!.t - t0) / MS_MES;
  if (meses < 1) return null; /* janela curta demais para extrapolar */
  return { porAno: (n * sxy - sx * sy) / den, n, meses };
}
