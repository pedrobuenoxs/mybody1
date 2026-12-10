/* Diario: humor (e o ciclo, para quem tem sexo "Feminino" no cadastro).
   Porte de legacy renderMood (5806) e renderCiclo/drawCal (5753-5788).
   O paciente marca o humor e grava o ciclo; o medico so le. */

import { useState } from "react";
import { useFicha } from "../FichaContexto";
import { lePerfil } from "../chaves";
import { MOODS, corHumor, detalheHumor, leHumor, novoHumor, tituloHumor, type RegistroHumor } from "../diario-humor";
import { MESES, cicloParaGravar, diasDoMes, fmtDM, leCiclo, previsao, type Ciclo as CicloSalvo } from "../diario-ciclo";
import "./ficha-diario.css";

export function Diario() {
  const { dados, papel } = useFicha();
  const perfil = lePerfil(dados["mybody_profile"]);
  return (
    <>
      <Humor />
      {/* mesma regra do app antigo (navCiclo): so aparece para "Feminino" */}
      {perfil?.sexo === "Feminino" && <Ciclo key={dados["mybody_gyneco"] ?? ""} medico={papel === "medico"} />}
    </>
  );
}

function Humor() {
  const { dados, grava, papel } = useFicha();
  const medico = papel === "medico";
  const lista = leHumor(dados["mybody_mood_v1"]);
  /* mais recentes primeiro, ate 40 (como o app antigo) */
  const ordenada = lista
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (b.e.ts || 0) - (a.e.ts || 0))
    .slice(0, 40);

  function marca(m: number) {
    grava("mybody_mood_v1", [...lista, novoHumor(m)]);
  }
  function remove(i: number) {
    grava(
      "mybody_mood_v1",
      lista.filter((_, j) => j !== i),
    );
  }

  return (
    <>
      {!medico && (
        <section className="cartao">
          <h2>Como você está agora?</h2>
          <div className="dia-humores">
            {MOODS.map((x) => (
              <button key={x.m} type="button" onClick={() => marca(x.m)}>
                <span className="dia-rosto" style={{ background: x.c }} />
                {x.l}
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="cartao">
        <h2>{medico ? "Humor relatado pelo paciente" : "Seus registros de humor"}</h2>
        <ListaHumor itens={ordenada} remove={medico ? undefined : remove} vazio="Nenhum registro de humor ainda." />
      </section>
    </>
  );
}

export function ListaHumor({
  itens,
  remove,
  vazio,
}: {
  itens: Array<{ e: RegistroHumor; i: number }>;
  remove?: (i: number) => void;
  vazio: string;
}) {
  if (!itens.length) return <p className="miudo">{vazio}</p>;
  return (
    <div className="lista">
      {itens.map(({ e, i }) => (
        <div className="item dia-linha" key={`${e.ts ?? 0}-${i}`}>
          <span className="dia-ponto" style={{ background: corHumor(e) }} />
          <div className="meio">
            <div>{tituloHumor(e)}</div>
            {detalheHumor(e) && <div className="miudo dia-nota">{detalheHumor(e)}</div>}
          </div>
          <span className="dia-quando">{e.date || ""}</span>
          {remove && (
            <button type="button" className="dia-remover" aria-label="Remover" onClick={() => remove(i)}>
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function Ciclo({ medico }: { medico: boolean }) {
  const { dados, grava } = useFicha();
  const g = leCiclo(dados["mybody_gyneco"]);
  const [lmp, setLmp] = useState(g.lmp || "");
  /* sem nada gravado, 28 e 5 aparecem so como exemplo; ao salvar vazio,
     grava 28 e 5, como o app antigo */
  const [cyc, setCyc] = useState(g.cycle ? String(g.cycle) : "");
  const [per, setPer] = useState(g.period ? String(g.period) : "");

  /* medico, e a paciente ainda nao gravou nada: nao mostra formulario vazio */
  if (medico && !g.lmp && !g.cycle && !g.period)
    return (
      <section className="cartao">
        <h2>Ciclo</h2>
        <p className="miudo">A paciente ainda não registrou o ciclo.</p>
      </section>
    );

  return (
    <>
      <section className="cartao">
        <h2>Ciclo</h2>
        <label>
          Data da última menstruação
          <input type="date" value={lmp} disabled={medico} onChange={(e) => setLmp(e.target.value)} />
        </label>
        <div className="dia-par">
          <label>
            Duração do ciclo
            <span className="dia-unidade">
              <input type="number" inputMode="numeric" min={20} max={40} placeholder="28" value={cyc} disabled={medico} onChange={(e) => setCyc(e.target.value)} />
              <span>dias</span>
            </span>
          </label>
          <label>
            Menstruação
            <span className="dia-unidade">
              <input type="number" inputMode="numeric" min={2} max={10} placeholder="5" value={per} disabled={medico} onChange={(e) => setPer(e.target.value)} />
              <span>dias</span>
            </span>
          </label>
        </div>
        {!medico && (
          <button type="button" className="botao" onClick={() => grava("mybody_gyneco", cicloParaGravar(lmp, cyc, per))}>
            Salvar
          </button>
        )}
      </section>
      {g.lmp && <Previsao g={g} medico={medico} />}
    </>
  );
}

function Previsao({ g, medico }: { g: CicloSalvo; medico: boolean }) {
  const [mes, setMes] = useState(() => {
    const t = new Date();
    return { y: t.getFullYear(), m: t.getMonth() };
  });
  const p = previsao(g);
  if (!p) return null;
  const casas = diasDoMes(g, mes.y, mes.m);
  const anda = (d: number) =>
    setMes(({ y, m }) => {
      const n = m + d;
      return n < 0 ? { y: y - 1, m: 11 } : n > 11 ? { y: y + 1, m: 0 } : { y, m: n };
    });

  return (
    <>
      <section className="cartao">
        <div className="dia-prev">
          <span>Próxima menstruação</span>
          <b>{fmtDM(p.proxima)}</b>
        </div>
        <div className="dia-prev">
          <span>Ovulação estimada</span>
          <b>{fmtDM(p.ovulacao)}</b>
        </div>
        <div className="dia-prev">
          <span>Janela fértil</span>
          <b>
            {fmtDM(p.fertilDe)} – {fmtDM(p.fertilAte)}
          </b>
        </div>
        {/* a conta e a fonte, como nas outras regras (diario-ciclo.ts, porte fiel
            do legado). A lista usa -5 a +1 dias e o calendario -4 a +1: as duas
            vem do app antigo; qual janela mostrar e pergunta para o autor (Q3). */}
        <p className="dia-obs">
          Ovulação estimada 14 dias antes da próxima menstruação
          {medico ? " (fase lútea fixa de 14 dias; ciclo padrão 28/5 dias quando não informado)" : ""}. Janela fértil mostrada: 5 dias
          antes até 1 dia depois da ovulação; no estudo de referência, a gravidez só ocorreu nos 6 dias que terminam no dia da ovulação
          (Wilcox et al., N Engl J Med 1995). Estimativa por calendário, supõe ciclo regular — não serve como método contraceptivo.
          {medico ? "" : " Ciclos variam; converse com seu ginecologista."}
        </p>
      </section>
      <section className="cartao">
        <div className="dia-calnav">
          <button type="button" aria-label="Mês anterior" onClick={() => anda(-1)}>
            ‹
          </button>
          <span>
            {MESES[mes.m]} {mes.y}
          </span>
          <button type="button" aria-label="Próximo mês" onClick={() => anda(1)}>
            ›
          </button>
        </div>
        <div className="dia-cal">
          {["D", "S", "T", "Q", "Q", "S", "S"].map((w, i) => (
            <div key={`w${i}`} className="dia-sem">
              {w}
            </div>
          ))}
          {casas.map((c, i) =>
            c ? (
              <div key={i} className={`dia-dia ${c.fase}${c.hoje ? " hoje" : ""}`}>
                {c.dia}
              </div>
            ) : (
              <div key={i} className="dia-dia vazio" />
            ),
          )}
        </div>
        <div className="dia-legenda">
          <span>
            <i style={{ background: "#ffd9e2" }} /> menstruação
          </span>
          <span>
            <i style={{ background: "#d7f3e6" }} /> fértil
          </span>
          <span>
            <i style={{ background: "#36d39a" }} /> ovulação
          </span>
        </div>
      </section>
    </>
  );
}
