/* Doencas e remedios: o #view-cond do app antigo (MED_DEFS, medHTML,
   wireMed, linhas 5672-5699). Grava mybody_clinical_v1 no mesmo formato
   ({comorbidades, medicamentos, doencas, cirurgias}: listas de texto).
   O medico escreve; o paciente so le (sem campos, sem ×). */

import { useState } from "react";
import { useFicha } from "../FichaContexto";
import { leClinico, type ListaClinica } from "../chaves";
import "./ficha-dados.css";

/* legacy MED_DEFS: chave, titulo, exemplo */
export const MED_DEFS: [ListaClinica, string, string][] = [
  ["comorbidades", "Doenças crônicas", "ex.: Hipertensão, diabetes"],
  ["medicamentos", "Remédios em uso", "ex.: Losartana 50 mg"],
  ["doencas", "Doenças que já teve", "ex.: Dengue, COVID-19, pneumonia"],
  ["cirurgias", "Cirurgias", "ex.: Apendicectomia (2019)"],
];

/* as quatro listas; usadas aqui e no passo 2 do cadastro */
export function ListasClinicas() {
  const { dados, grava, papel } = useFicha();
  const clinico = leClinico(dados["mybody_clinical_v1"]);
  const edita = papel === "medico";

  function muda(k: ListaClinica, lista: string[]) {
    grava("mybody_clinical_v1", { ...clinico, [k]: lista });
  }

  return (
    <>
      {MED_DEFS.map(([k, titulo, exemplo]) => (
        <section key={k} className="cartao fd-sec">
          <h2>{titulo}</h2>
          <div className="lista">
            {clinico[k].length ? (
              clinico[k].map((it, i) => (
                <div key={i} className="item">
                  <div className="meio fd-texto">{it}</div>
                  {edita && (
                    <button type="button" className="fd-del" aria-label="Remover" onClick={() => muda(k, clinico[k].filter((_, j) => j !== i))}>
                      ×
                    </button>
                  )}
                </div>
              ))
            ) : (
              <div className="item">
                <span className="miudo">{edita ? "Nada adicionado ainda." : "Nada registrado pelo seu médico ainda."}</span>
              </div>
            )}
          </div>
          {edita && <Adicionar exemplo={exemplo} aoAdicionar={(v) => muda(k, [...clinico[k], v])} />}
        </section>
      ))}
    </>
  );
}

function Adicionar({ exemplo, aoAdicionar }: { exemplo: string; aoAdicionar: (v: string) => void }) {
  const [texto, setTexto] = useState("");
  function adiciona() {
    const v = texto.trim();
    if (!v) return;
    aoAdicionar(v);
    setTexto("");
  }
  return (
    <div className="fd-addrow">
      <input
        value={texto}
        placeholder={exemplo}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            adiciona();
          }
        }}
      />
      <button type="button" className="botao pequeno" onClick={adiciona}>
        Adicionar
      </button>
    </div>
  );
}

export function Saude() {
  return (
    <div className="fd">
      <div className="fd-cabeca">
        <h2>Doenças e remédios</h2>
        <p className="miudo">Doenças, remédios e cirurgias</p>
      </div>
      <ListasClinicas />
    </div>
  );
}
