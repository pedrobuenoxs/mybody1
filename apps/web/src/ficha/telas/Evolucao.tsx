/* Evolucao: o que mudou (analise longitudinal), graficos por sistema, humor
   no tempo e os registros dos sistemas. Porte de legacy renderAnalise e
   renderHistory (linhas 5559-5590). So leitura, para os dois papeis.
   Toda regra clinica vem de @mybody/clinical. */

import { useState } from "react";
import { FISIO, analiseLongitudinal, type Sistemas as SistemasClinicos } from "@mybody/clinical";
import { useFicha } from "../FichaContexto";
import { comPaciente, SISTEMAS, leSistemas, type Sistema } from "../chaves";
import { leHumor, moodColor } from "../diario-humor";
import { GraficoSvg, numLog, registros } from "../evolucao-grafico";
import { HEX_ESTADO } from "../resumo-estado";
import "./ficha-diario.css";

export function Evolucao() {
  const { dados, papel } = useFicha();
  const medico = papel === "medico";
  const sys = leSistemas(dados["mybody_systems_v1"]);
  const humores = leHumor(dados["mybody_mood_v1"]);
  const tl = registros(sys);

  return (
    <>
      <section className="cartao">
        <h2>O que mudou</h2>
        <Achados sys={sys} medico={medico} />
      </section>
      <Graficos sys={sys} medico={medico} />
      <section className="cartao">
        <h2>Humor</h2>
        <FaixaHumor lista={humores} />
      </section>
      <section className="cartao">
        <h2>Registros dos sistemas</h2>
        {tl.length ? (
          <div className="lista">
            {tl.map((e, i) => (
              <div className="item dia-linha" key={i}>
                <span className="dia-ponto" style={{ background: HEX_ESTADO[e.status] }} />
                <div className="meio">
                  <div>{e.value}</div>
                  <div className="miudo dia-nota">{e.fr}</div>
                </div>
                <span className="dia-quando">{e.date}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="miudo">Nenhum registro ainda.</p>
        )}
      </section>
    </>
  );
}

/* legacy renderAnalise */
export function Achados({ sys, medico, max }: { sys: ReturnType<typeof leSistemas>; medico: boolean; max?: number }) {
  const L = analiseLongitudinal(sys as unknown as SistemasClinicos);
  if (!L.length)
    return (
      <p className="miudo">
        Ainda não há medidas repetidas suficientes para comparar. A partir do segundo registro de um sistema, o que mudou aparece aqui.
      </p>
    );
  const mostra = max ? L.slice(0, max) : L;
  return (
    <>
      {mostra.map((a, i) => (
        <div key={i} className={`evo-achado ${a.grau}`}>
          <div className="evo-tit">
            {a.titulo}
            {a.quando && <span className="evo-quando">{a.quando}</span>}
          </div>
          <div className="evo-conta">{a.conta}</div>
          {a.nota && <div className="evo-nota">{comPaciente(a.nota)}</div>}
          {a.fonte && <div className="evo-fonte">{a.fonte}</div>}
        </div>
      ))}
      <p className="dia-obs">
        {medico
          ? "Isto compara números registrados na ficha e mostra a conta de cada um. "
          : "Isto compara números registrados pelo seu médico e mostra a conta de cada um. "}
        <b>{medico ? "Não é diagnóstico e não substitui a sua leitura" : "Não é diagnóstico"}</b> — atender a um critério não é ter a doença.
      </p>
    </>
  );
}

function Graficos({ sys, medico }: { sys: ReturnType<typeof leSistemas>; medico: boolean }) {
  const [escolhido, setEscolhido] = useState<Sistema | null>(null);
  const series = SISTEMAS.map((id) => ({ id, pts: numLog(sys, id) })).filter((s) => s.pts.length >= 1);
  const sel = series.find((s) => s.id === escolhido) ?? series[0];

  if (!sel)
    return (
      <section className="cartao">
        <h2>Gráficos</h2>
        <p className="miudo">
          {medico ? "Registre medidas na aba Corpo (pressão, creatinina…) para ver os gráficos." : "Quando seu médico registrar medidas, os gráficos aparecem aqui."}
        </p>
      </section>
    );

  const pts = sel.pts;
  /* a ultima avaliacao calculada do sistema, com a conta e a fonte do modulo */
  const ultima = [...sys[sel.id].fis].filter((h) => h && h.ts && h.out?.principal).sort((a, b) => b.ts - a.ts)[0];
  const conta = ultima?.out?.conta as string | undefined;
  const fonte = FISIO[sel.id]?.fonte;

  return (
    <section className="cartao">
      <h2>Gráficos</h2>
      <div className="evo-sel" role="tablist">
        {series.map((s) => (
          <button key={s.id} type="button" className={s.id === sel.id ? "on" : ""} onClick={() => setEscolhido(s.id)}>
            {sys[s.id].fr}
          </button>
        ))}
      </div>
      <div className="evo-grafico">
        <div className="evo-gtit">{pts[0]!.rot || sys[sel.id].fr}</div>
        {pts.length < 2 ? (
          <p className="miudo evo-vazio">Só há um valor numérico ({pts[0]!.label}). Com mais um registro, a linha aparece.</p>
        ) : (
          <GraficoSvg pts={pts} />
        )}
      </div>
      {ultima && (
        <div className="evo-ultima">
          <div>
            Última: <b>{pts.length ? pts[pts.length - 1]!.label : ""}</b> · {ultima.date}
          </div>
          {conta && (
            <details className="evo-detalhe">
              <summary>ver a conta</summary>
              <div className="evo-c">{conta}</div>
            </details>
          )}
          {fonte && <div className="evo-fonte">{fonte}</div>}
        </div>
      )}
    </section>
  );
}

/* legacy moodStrip: os ultimos 24 registros; altura da barra = humor */
function FaixaHumor({ lista }: { lista: ReturnType<typeof leHumor> }) {
  const ser = lista
    .slice()
    .sort((a, b) => (a.ts || 0) - (b.ts || 0))
    .slice(-24);
  if (!ser.length) return <p className="miudo">Sem registros de humor ainda.</p>;
  return (
    <div className="evo-faixa-cartao">
      <div className="evo-faixa">
        {ser.map((e, i) => {
          const hh = e.m ? 14 + ((e.m - 1) / 4) * 48 : 8;
          return (
            <div className="evo-b" key={i} title={e.date}>
              <div className="evo-barra" style={{ height: `${hh.toFixed(0)}px`, background: e.m ? moodColor(e.m) : "#d3d6df" }} />
              <div className="evo-bt">{e.date || "·"}</div>
            </div>
          );
        })}
      </div>
      <div className="evo-legenda">altura da barra = humor</div>
    </div>
  );
}
