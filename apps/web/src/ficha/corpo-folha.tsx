/* A folha de um sistema (abre de baixo quando se toca no sistema no avatar).
   Porte de legacy/index.html renderSheet + fisPainel (linhas 8449-8590).

   Medico: tudo (nova avaliacao, estado na mao, registros, registrar).
   Paciente: so le (resultado, "ver a conta", fonte, registros). */

import { useState } from "react";
import { FISIO, numBR, type Campo, type Resultado } from "@mybody/clinical";
import type { Papel } from "../api";
import { DEF_SISTEMAS, type Avaliacao, type Estado, type Perfil, type Sistema, type Sistemas } from "./chaves";
import { estadoMostrado } from "./resumo-estado";
import { Grafico } from "./corpo-desenhos";
import { IconeSistema } from "./corpo-desenhos";
import {
  apagaRegistro,
  erroDoCampo,
  HEX,
  leCampos,
  marcaNaMao,
  novaAvaliacao,
  novoRegistro,
  STBG,
  STTX,
  STX,
  ultima,
  valorInicial,
  voltaAoCalculado,
} from "./corpo-sistemas";

type Props = {
  id: Sistema;
  sys: Sistemas;
  papel: Papel;
  perfil: Perfil | null;
  grava: (s: Sistemas) => void;
  fecha: () => void;
};

export function FolhaSistema({ id, sys, papel, perfil, grava, fecha }: Props) {
  const s = sys[id];
  const medico = papel === "medico";
  const u = ultima(sys, id);
  const calculado = !!(u && u.out && u.out.status && !s.manual);
  /* so para mostrar: sem nenhum dado, "Sem dados" (o gravado nao muda) */
  const mostrado = estadoMostrado(s);
  /* a nota padrao (ex.: "Respiração dentro do esperado.") afirmaria um achado
     que ninguem registrou: nao aparece. A linha de baixo ja diz
     "Nenhuma avaliação registrada ainda." quando e o caso. */
  const nota = s.note && s.note !== DEF_SISTEMAS[id].note ? s.note : "";

  /* registros livres: os 8 mais recentes, apagados pelo indice original */
  const idx = s.log.map((e, i) => ({ e, i })).sort((a, b) => (b.e.ts || 0) - (a.e.ts || 0));

  return (
    <div className="corpo-folha" role="dialog" aria-label={s.fr}>
      <div className="grab" />
      <div className="shead">
        <div className="shead-nome">
          <IconeSistema id={id} />
          <div>
            <div className="fr">{s.fr}</div>
            <div className="tech">{s.tech}</div>
          </div>
        </div>
        <div className="shead-dir">
          <span className="pill" style={{ background: STBG[mostrado], color: STTX[mostrado] }}>
            {STX[mostrado]}
          </span>
          <button type="button" className="sclose" onClick={fecha} aria-label="Fechar">
            ×
          </button>
        </div>
      </div>
      {nota && <p className="note">{nota}</p>}

      <Painel id={id} sys={sys} />

      {medico ? (
        <NovaAvaliacao key={`${id}-${s.fis.length}`} id={id} sys={sys} perfil={perfil} grava={grava} temUltima={!!u} />
      ) : (
        <p className="fisman">Seu médico registra estas avaliações.</p>
      )}

      {medico && (
        <>
          <div className="seclab">Estado</div>
          <div className="sseg">
            {(["ok", "warn", "alert", "none"] as Estado[]).map((k) => (
              <button
                type="button"
                key={k}
                className={k === s.status ? "on" : ""}
                style={{ "--c": HEX[k] } as React.CSSProperties}
                onClick={() => grava(marcaNaMao(sys, id, k))}
              >
                {STX[k]}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="fisman">
        {calculado ? (
          medico ? (
            "Definido pela última avaliação. Se você marcar manualmente, passa a valer a sua marcação."
          ) : (
            "Definido pela última avaliação."
          )
        ) : s.manual ? (
          <>
            {medico ? "Marcado manualmente." : "Marcado pelo seu médico."}
            {medico && (
              <>
                {" "}
                <button type="button" onClick={() => grava(voltaAoCalculado(sys, id))}>
                  voltar ao calculado
                </button>
              </>
            )}
          </>
        ) : (
          "Nenhuma avaliação registrada ainda."
        )}
      </div>

      <div className="seclab">Registros</div>
      <ul className="slog">
        {s.log.length ? (
          idx.slice(0, 8).map(({ e, i }) => (
            <li key={`${i}-${e.ts ?? ""}`}>
              <span>{e.value}</span>
              <span className="slog-dir">
                <span className="d">{e.date}</span>
                {medico && (
                  <button type="button" className="del" aria-label="Apagar" onClick={() => grava(apagaRegistro(sys, id, i))}>
                    ×
                  </button>
                )}
              </span>
            </li>
          ))
        ) : (
          <li className="empty">Nenhum registro ainda.</li>
        )}
      </ul>

      {medico && <RegistrarMedicao id={id} sys={sys} grava={grava} />}
    </div>
  );
}

/* legacy fisPainel: a ultima avaliacao, entradas, conta, notas, fonte, serie */
function Painel({ id, sys }: { id: Sistema; sys: Sistemas }) {
  const M = FISIO[id];
  const u = ultima(sys, id);
  /* registro antigo pode nao ter todos os campos: mostra o que der */
  const o = u?.out as (Partial<Resultado> & { erro?: string }) | undefined;
  const mostra = !!(u && o && !o.erro && o.principal);
  const serie = sys[id].fis
    .filter((x) => x.out && x.out.serie != null && !isNaN(x.out.serie as number))
    .map((x) => ({ v: Math.round(x.out.serie as number), date: x.date }));

  return (
    <>
      <div className="seclab">{M.titulo}</div>
      {mostra && u && o && o.principal && (
        <>
          <div className="fispanel">
            <div className="fisbig">
              <span className="v">{o.principal.val}</span>
              <span className="u">{o.principal.un || ""}</span>
            </div>
            <div className="fisrot">
              {o.principal.rot || ""} · {u.date || ""}
            </div>
            <div className="fistags">
              {(o.tags || []).map((t, i) => (
                <span className="fistag" key={i}>
                  <b>{t.t}</b>
                  <span>{t.d || ""}</span>
                </span>
              ))}
            </div>
            {o.risco && (
              <div className="fisrisk" style={{ color: o.status ? STTX[o.status as Estado] : undefined }}>
                {o.risco}
              </div>
            )}
            <div className="fisent">{entradas(M.campos, u)}</div>
            {o.conta && (
              <details className="fisconta">
                <summary>ver a conta</summary>
                <div className="c">{o.conta}</div>
              </details>
            )}
            {(o.notas || []).map((n, i) => (
              <div className="fisnota" key={i}>
                {n}
              </div>
            ))}
            <div className="fisfonte">{M.fonte}</div>
          </div>
          {serie.length > 1 && (
            <div className="fischart">
              {o.serieRot && <div className="fischartrot">{o.serieRot}</div>}
              <Grafico pts={serie} />
            </div>
          )}
        </>
      )}
    </>
  );
}

/* "creatinina sérica 1,40 mg/dL · albumina/creatinina urinária 30 mg/g" (legado) */
function entradas(campos: Campo[], u: Avaliacao): string {
  const uv = (u.v || {}) as Record<string, unknown>;
  return campos
    .filter((c) => uv[c.k] != null && !isNaN(uv[c.k] as number))
    .map((c) => {
      const x = uv[c.k] as number;
      if (c.opcoes) {
        let achou: string | null = null;
        for (const op of c.opcoes) if (+op[0] === +x) achou = op[1];
        return c.rot.toLowerCase() + " " + (achou || String(x));
      }
      return c.rot.toLowerCase() + " " + numBR(x, c.casas == null ? 2 : c.casas) + " " + c.un;
    })
    .join(" · ");
}

/* o formulario: campos de FISIO[id], texto com virgula, opcoes em botoes */
function NovaAvaliacao({
  id,
  sys,
  perfil,
  grava,
  temUltima,
}: {
  id: Sistema;
  sys: Sistemas;
  perfil: Perfil | null;
  grava: (s: Sistemas) => void;
  temUltima: boolean;
}) {
  const M = FISIO[id];
  const [texto, setTexto] = useState<Record<string, string>>(() => {
    const r: Record<string, string> = {};
    for (const c of M.campos) if (!c.opcoes) r[c.k] = valorInicial(c);
    return r;
  });
  const [opcao, setOpcao] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");

  function salvar() {
    const { v, faltou } = leCampos(M.campos, texto, opcao);
    if (faltou) {
      setErro(erroDoCampo(faltou));
      return;
    }
    const r = novaAvaliacao(sys, id, v, perfil);
    if ("erro" in r) {
      setErro(r.erro);
      return;
    }
    setErro("");
    grava(r.sys);
  }

  return (
    <>
      <div className="seclab">{temUltima ? "Nova avaliação" : "Primeira avaliação"}</div>
      {M.campos.map((c) =>
        c.opcoes ? (
          /* ascite, escolaridade e Rankin nao sao numeros: viram botoes */
          <div className="fisop" key={c.k}>
            <span className="fisop-rot">{c.rot}</span>
            <div className={`fisseg${c.coluna ? " col" : ""}`} role="group" aria-label={c.rot}>
              {c.opcoes.map(([valor, rot]) => (
                <button
                  type="button"
                  key={valor}
                  className={opcao[c.k] === String(valor) ? "on" : ""}
                  onClick={() => setOpcao({ ...opcao, [c.k]: String(valor) })}
                >
                  {rot}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="fisin" key={c.k}>
            <label htmlFor={`fis_${c.k}`}>{c.rot}</label>
            {/* texto, nao number: campo number recusa virgula, e aqui se digita 1,40 */}
            <input
              id={`fis_${c.k}`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder={c.ph || ""}
              value={texto[c.k] ?? ""}
              onChange={(e) => setTexto({ ...texto, [c.k]: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && salvar()}
            />
            <span className="un">{c.un}</span>
          </div>
        ),
      )}
      {erro && <div className="fiserr">{erro}</div>}
      <div className="sform">
        <button type="button" className="sbtn cheio" onClick={salvar}>
          Calcular e salvar
        </button>
      </div>
    </>
  );
}

function RegistrarMedicao({ id, sys, grava }: { id: Sistema; sys: Sistemas; grava: (s: Sistemas) => void }) {
  const [v, setV] = useState("");
  function salvar() {
    const s = novoRegistro(sys, id, v);
    if (!s) return;
    grava(s);
    setV("");
  }
  return (
    <>
      <div className="seclab">Registrar medição</div>
      <div className="sform">
        <input
          placeholder="ex.: Pressão 130/85"
          aria-label="Registrar medição"
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && salvar()}
        />
        <button type="button" className="sbtn" onClick={salvar}>
          Salvar
        </button>
      </div>
    </>
  );
}
