/* Resumo da ficha (so medico): o essencial numa tela, cada bloco leva
   para a sua aba. Nao tem equivalente no app antigo alem do renderHome;
   nada aqui e recalculado: o estado de cada sistema e o gravado. */

import { Link } from "react-router";
import { numBR, parseNum } from "@mybody/clinical";
import { useFicha } from "../FichaContexto";
import { SISTEMAS, idadeDe, leClinico, leExames, lePerfil, leSistemas, type EstadoSistema } from "../chaves";
import { estadoMostrado, STBG, STTX, STX } from "../resumo-estado";
import { calcImc, imcCat, imcTexto } from "../resumo-imc";
import { Achados } from "./Evolucao";
import "./ficha-diario.css";

/* a data do registro mais recente do sistema (avaliacao calculada ou anotacao) */
function ultimaData(s: EstadoSistema): string | null {
  let ts = -1, data: string | null = null;
  for (const h of s.fis || []) if (h && (h.ts || 0) > ts) { ts = h.ts || 0; data = h.date || null; }
  for (const e of s.log || []) if ((e.ts || 0) > ts) { ts = e.ts || 0; data = e.date || null; }
  return data;
}

function Bloco({ titulo, para, rotulo, children }: { titulo: string; para: string; rotulo: string; children: React.ReactNode }) {
  return (
    <section className="cartao">
      <div className="res-cab">
        <h2>{titulo}</h2>
        <Link className="res-ir" to={para}>
          {rotulo} ›
        </Link>
      </div>
      {children}
    </section>
  );
}

export function Resumo() {
  const { dados, nome } = useFicha();
  const perfil = lePerfil(dados["mybody_profile"]);
  const sys = leSistemas(dados["mybody_systems_v1"]);
  const exames = leExames(dados["mybody_exams_v1"])
    .slice()
    .sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .slice(0, 3);
  const remedios = leClinico(dados["mybody_clinical_v1"]).medicamentos;
  const idade = idadeDe(perfil);
  const imc = perfil ? calcImc(perfil) : null;
  const linha = [idade != null ? `${idade} anos` : null, perfil?.sexo].filter(Boolean).join(" · ");

  return (
    <>
      <Bloco titulo="Paciente" para="../dados" rotulo="Dados">
        <div>
          <div className="res-nome">{perfil?.nome || nome}</div>
          {linha && <div className="miudo">{linha}</div>}
        </div>
        {imc != null ? (
          <div className="res-imc">
            <div>
              <span className="res-imcv">{imcTexto(imc)}</span> <span className="miudo">IMC · {imcCat(imc)}</span>
            </div>
            <div className="miudo">
              {String(perfil?.peso ?? "").replace(".", ",")} kg ÷ ({numBR(parseNum(perfil?.altura) / 100, 2)} m)²
            </div>
            <div className="evo-fonte">Faixas do IMC: OMS, 2000 (baixo peso &lt; 18,5; normal 18,5–24,9; sobrepeso 25–29,9; obesidade ≥ 30).</div>
          </div>
        ) : (
          <p className="miudo">Sem peso e altura no cadastro.</p>
        )}
      </Bloco>

      <Bloco titulo="Sistemas" para="../corpo" rotulo="Corpo">
        <div className="lista">
          {SISTEMAS.map((id) => {
            const s = sys[id];
            const d = ultimaData(s);
            return (
              <div className="item" key={id}>
                <div className="meio">
                  <div className="nome">{s.fr}</div>
                  <div className="miudo">{d ? `Último registro: ${d}` : "Sem registros"}</div>
                </div>
                <span className="selo" style={{ background: STBG[estadoMostrado(s)], color: STTX[estadoMostrado(s)] }}>
                  {STX[estadoMostrado(s)]}
                </span>
              </div>
            );
          })}
        </div>
      </Bloco>

      <Bloco titulo="O que mudou" para="../evolucao" rotulo="Evolução">
        <Achados sys={sys} medico max={3} />
      </Bloco>

      <Bloco titulo="Últimos exames" para="../exames" rotulo="Exames">
        {exames.length ? (
          <div className="lista">
            {exames.map((e) => (
              <div className="item" key={e.ts}>
                <div className="meio">
                  <div>
                    {e.nome}
                    {e.resultado ? ` — ${e.resultado}` : ""}
                  </div>
                  <div className="miudo">{e.data}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="miudo">Nenhum exame registrado.</p>
        )}
      </Bloco>

      <Bloco titulo="Remédios em uso" para="../saude" rotulo="Doenças e remédios">
        {remedios.length ? (
          <ul className="res-lista">
            {remedios.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        ) : (
          <p className="miudo">Nenhum remédio registrado.</p>
        )}
      </Bloco>
    </>
  );
}
