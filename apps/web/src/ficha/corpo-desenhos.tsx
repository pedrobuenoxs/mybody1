/* Icone de cada sistema (legacy ORG_ICON / orgIcon, linhas 4612-4624) e o
   grafico da serie de avaliacoes (legacy chartSvg, linha 5402). */

import type { Sistema } from "./chaves";

/* desenhos fixos do app antigo, copiados como estao */
const ORG_ICON: Record<Sistema, string> = {
  snc: '<path d="M12 3.6c2.7 0 5 1.4 6.1 3.4 1.4.5 2.2 1.8 2.2 3.2 0 1-.4 1.9-1.1 2.6.2.5.3 1 .3 1.6 0 2.3-2 4.1-4.6 4.1H9.1c-2.6 0-4.6-1.8-4.6-4.1 0-.6.1-1.1.3-1.6-.7-.7-1.1-1.6-1.1-2.6 0-1.4.8-2.7 2.2-3.2C7 5 9.3 3.6 12 3.6Z"/><path d="M12 4.2v14.3"/><path d="M8.4 10.2c1.6-.3 2.3.7 2.1 1.9M15.6 10.2c-1.6-.3-2.3.7-2.1 1.9"/><path d="M10.7 18.5c0 1.3.6 2.1 1.3 2.1s1.3-.8 1.3-2.1"/>',
  cardio: '<path d="M12 20.4C6.6 16.4 3.4 13.1 3.4 9.6 3.4 7.1 5.4 5 7.9 5c1.7 0 3.2 1 4.1 2.4C12.9 6 14.4 5 16.1 5c2.5 0 4.5 2.1 4.5 4.6 0 3.5-3.2 6.8-8.6 10.8Z"/><path d="M7.6 10.2h2.1l1.2-2 1.5 3.6 1.1-1.6h2.9"/>',
  resp: '<path d="M12 2.9V7.6"/><path d="M12 7.6 9.4 9.6M12 7.6l2.6 2"/><path d="M9.2 9.5C5.4 9.9 3 13.1 3 17c0 2.8 1.5 4.7 3.6 4.7 2.3 0 4.2-2.1 4.2-5.1v-5.5c0-1.1-.6-1.7-1.6-1.6Z"/><path d="M14.8 9.5c3.8.4 6.2 3.6 6.2 7.5 0 2.8-1.5 4.7-3.6 4.7-2.3 0-4.2-2.1-4.2-5.1v-5.5c0-1.1.6-1.7 1.6-1.6Z"/>',
  gastro: '<path d="M9 3.2v2.6"/><path d="M9 5.8C6.2 7.1 4.3 9.9 4.3 13.2c0 4 2.9 7 6.9 7 3 0 5.1-1.9 5.1-4.6 0-2.4-1.5-4.1-4.1-4.8-1.5-.4-2.2-1.1-2.2-2.2 0-1.1.8-2 2.2-2.6"/><path d="M16.3 15.6c1.3 0 2.2.9 2.2 2.2"/>',
  renal: '<path d="M13.6 3.8c3 0 5.4 3.7 5.4 8.2s-2.4 8.2-5.4 8.2c-2.5 0-4.3-1.8-4.9-4.3-.3-1.3-1.4-1.9-2.4-2.4-1.2-.6-1.8-1-1.8-1.5s.6-.9 1.8-1.5c1-.5 2.1-1.1 2.4-2.4.6-2.5 2.4-4.3 4.9-4.3Z"/><path d="M6.1 13.3c-.8 1.9-.8 3.9 0 5.8"/>',
};
/* legacy ORG_COL (linha 6116) */
const ORG_COL: Record<Sistema, string> = { snc: "#8b6fc4", cardio: "#d1495b", resp: "#4a90b8", gastro: "#c98a3e", renal: "#5aa87a" };

export function IconeSistema({ id }: { id: Sistema }) {
  /* texto constante deste arquivo, nunca dado do paciente */
  return <svg className="shico" viewBox="0 0 24 24" style={{ color: ORG_COL[id] }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ORG_ICON[id] }} />;
}

export type Ponto = { v: number; date: string };

/* legacy chartSvg: mesma geometria, cores e rotulos */
export function Grafico({ pts }: { pts: Ponto[] }) {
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
  const area = "M" + X(0).toFixed(1) + " " + y1 + " " + pts.map((p, i) => "L" + X(i).toFixed(1) + " " + Y(p.v).toFixed(1)).join(" ") + " L" + X(n - 1).toFixed(1) + " " + y1 + " Z";
  const f = (x: number) => (Math.round(x * 10) / 10).toString().replace(".", ",");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      <line x1={x0} y1={y1} x2={x1} y2={y1} stroke="#e6e9ef" />
      <path d={area} fill="rgba(225,6,0,.10)" />
      <path d={dp} fill="none" stroke={col} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, i) => (
        <circle key={i} cx={X(i).toFixed(1)} cy={Y(p.v).toFixed(1)} r="3.4" fill={col} />
      ))}
      <text x="2" y={y0 + 4} fontSize="10" fill="#9aa6ac">{f(mx)}</text>
      <text x="2" y={y1} fontSize="10" fill="#9aa6ac">{f(mn)}</text>
      <text x={x0} y={H - 8} fontSize="10" fill="#9aa6ac">{pts[0]!.date}</text>
      <text x={x1} y={H - 8} fontSize="10" fill="#9aa6ac" textAnchor="end">{pts[n - 1]!.date}</text>
    </svg>
  );
}
