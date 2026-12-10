/* Dados: o cartao do renderPerfil do app antigo (linhas 5594-5606):
   iniciais na cor da pele, nome, sexo, idade, IMC com a faixa, peso e
   altura. Sem backup, restaurar, apagar ou conta (sao do app novo).
   O "risco cardiovascular pelo IMC" do antigo NAO entra (aguarda decisao
   medica: e uma heuristica, nao um escore validado). */

import { useNavigate } from "react-router";
import { corDaPele } from "../../avatar/corpo";
import { useFicha } from "../FichaContexto";
import { idadeDe, lePerfil } from "../chaves";
import { calcImc, iniciaisDoPerfil, imcCat, imcTexto } from "../dadosImc";
import "./ficha-dados.css";

export function Dados() {
  const { id, dados, papel } = useFicha();
  const ir = useNavigate();
  const p = lePerfil(dados["mybody_profile"]);
  const idade = idadeDe(p);
  const iv = p ? calcImc(p) : null;

  return (
    <div className="fd">
      <section className="cartao fd-perfil">
        <div className="fd-grande" style={{ background: corDaPele(p) }}>
          {p?.nome ? iniciaisDoPerfil(p.nome) : "--"}
        </div>
        <div className="fd-nome">{p?.nome || "—"}</div>
        <div className="miudo">{p?.sexo || "—"}</div>
      </section>

      <div className="fd-grade">
        <Caixa v={idade != null ? `${idade} anos` : "—"} l="Idade" />
        <Caixa v={iv ? imcTexto(iv) : "—"} l={"IMC" + (iv ? " · " + imcCat(iv) : "")} />
        <Caixa v={p?.peso ? `${p.peso} kg` : "—"} l="Peso" />
        <Caixa v={p?.altura ? `${p.altura} cm` : "—"} l="Altura" />
      </div>
      {iv != null && <p className="miudo fd-fonte">Faixas do IMC: OMS (WHO TRS 894, 2000).</p>}

      <button type="button" className="botao claro" onClick={() => ir(`/ficha/${encodeURIComponent(id)}/cadastro`)}>
        {papel === "paciente" ? "Editar meus dados" : "Editar dados do paciente"}
      </button>
    </div>
  );
}

function Caixa({ v, l }: { v: string; l: string }) {
  return (
    <div className="fd-caixa">
      <div className="v">{v}</div>
      <div className="l">{l}</div>
    </div>
  );
}
