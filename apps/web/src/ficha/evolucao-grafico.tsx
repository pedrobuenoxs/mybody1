/* Grafico e linha do tempo da Evolucao: porte de legacy numLog, chartSvg,
   drawChart e allEntries (linhas 5368-5428), ja com a correcao da versao 42
   do app antigo: a serie estruturada (fis[].out.serie, a mesma que a analise
   longitudinal usa) vem primeiro; o log livre so entra quando nao ha
   nenhuma. As duas nao se misturam: o log pode guardar outra grandeza
   (creatinina escrita a mao) e o fis a calculada (TFG). */

import { serieSis, type Sistemas as SistemasClinicos } from "@mybody/clinical";
import type { Estado, Sistema, Sistemas } from "./chaves";

export type Ponto = { ts: number; v: number; label: string; date: string; rot: string };

export function numLog(sys: Sistemas, id: Sistema): Ponto[] {
  const S = sys[id];
  const f = serieSis(sys as unknown as SistemasClinicos, id)
    .filter((h) => h.out && h.out.serie != null && !isNaN(h.out.serie))
    .map((h) => {
      const P = h.out!.principal || {};
      return {
        ts: h.ts || 0,
        v: parseFloat(String(h.out!.serie)),
        label: P.val != null ? P.val + (P.un ? " " + P.un : "") : String(h.out!.serie),
        date: h.date || "",
        rot: (h.out!.serieRot as string) || "",
      };
    });
  if (f.length) return f;
  return (S?.log || [])
    .map((e) => {
      const m = String(e.value).match(/-?\d+(?:[.,]\d+)?/);
      return m ? { ts: e.ts || 0, v: parseFloat(m[0].replace(",", ".")), label: e.value, date: e.date, rot: "" } : null;
    })
    .filter((x): x is Ponto => !!x)
    .sort((a, b) => a.ts - b.ts);
}

/* legacy allEntries (v42): anotacoes do log e avaliacoes calculadas, mais recentes primeiro */
export type Entrada = { id: Sistema; fr: string; status: Estado; date: string; ts: number; value: string };
export function registros(sys: Sistemas): Entrada[] {
  const a: Entrada[] = [];
  for (const k of Object.keys(sys) as Sistema[]) {
    const S = sys[k];
    (S.log || []).forEach((e) => a.push({ id: k, fr: S.fr, status: S.status, date: e.date, ts: e.ts || 0, value: e.value }));
    (S.fis || []).forEach((h) => {
      const P = h?.out?.principal as { rot?: string; val?: string; un?: string } | undefined;
      if (!P) return;
      a.push({
        id: k,
        fr: S.fr,
        status: S.status,
        date: h.date || "",
        ts: h.ts || 0,
        value: (P.rot ? P.rot + ": " : "") + P.val + (P.un ? " " + P.un : ""),
      });
    });
  }
  return a.sort((x, y) => y.ts - x.ts);
}

/* legacy chartSvg: mesma geometria (320 x 150), mesmas cores e rotulos */
export function GraficoSvg({ pts }: { pts: Ponto[] }) {
  const W = 320, H = 150, x0 = 30, x1 = W - 12, y0 = 14, y1 = H - 26, col = "#e10600";
  const vals = pts.map((p) => p.v);
  let mn = Math.min(...vals), mx = Math.max(...vals);
  if (mn === mx) {
    mn -= 1;
    mx += 1;
  }
  const n = pts.length;
  const X = (i: number) => x0 + (x1 - x0) * (n === 1 ? 0.5 : i / (n - 1));
  const Y = (v: number) => y1 - ((y1 - y0) * (v - mn)) / (mx - mn);
  const dp = pts.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(p.v).toFixed(1)).join(" ");
  const area =
    "M" + X(0).toFixed(1) + " " + y1 + " " +
    pts.map((p, i) => "L" + X(i).toFixed(1) + " " + Y(p.v).toFixed(1)).join(" ") +
    " L" + X(n - 1).toFixed(1) + " " + y1 + " Z";
  const f = (x: number) => (Math.round(x * 10) / 10).toString().replace(".", ",");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Gráfico da série">
      <line x1={x0} y1={y1} x2={x1} y2={y1} stroke="#e6e9ef" />
      <path d={area} fill="rgba(225,6,0,.10)" />
      <path d={dp} fill="none" stroke={col} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, i) => (
        <circle key={i} cx={X(i).toFixed(1)} cy={Y(p.v).toFixed(1)} r={3.4} fill={col} />
      ))}
      <text x={2} y={y0 + 4} fontSize={10} fill="#9aa6ac">
        {f(mx)}
      </text>
      <text x={2} y={y1} fontSize={10} fill="#9aa6ac">
        {f(mn)}
      </text>
      <text x={x0} y={H - 8} fontSize={10} fill="#9aa6ac">
        {pts[0]!.date}
      </text>
      <text x={x1} y={H - 8} fontSize={10} fill="#9aa6ac" textAnchor="end">
        {pts[n - 1]!.date}
      </text>
    </svg>
  );
}
