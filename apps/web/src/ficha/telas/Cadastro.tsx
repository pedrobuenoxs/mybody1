/* Cadastro: o #onb do app antigo (HTML linhas 488-537; prefillOnb e o
   botao "Começar", linhas 5352-5374; finishMed, linha 5701).

   Passo 1: nome, sexo biologico, nascimento (dia / mes / ano), peso,
   altura, tom de pele. Grava mybody_profile no formato do antigo:
     {nome, sexo, nascimento:"AAAA-MM-DD", peso:"<texto>", altura:"<texto>", skin:<0-100>}
   (peso e altura ficam como texto, igual ao valor do campo no antigo; o
   perfil e regravado inteiro, como no antigo).
   Passo 2 (so na ficha nova, e so se mybody_onbmed ainda nao e "1"):
   doencas e remedios; "Concluir" e "Pular por agora" gravam mybody_onbmed = "1".

   novo = medico criando a ficha (a Ficha mostra isto quando nao ha perfil).
   Assim que o perfil e gravado a Ficha passa a mostrar as abas; o passo 2
   continua na rota "cadastro" (estado { passo: 2 } da navegacao). O perfil
   e gravado ao sair do passo 1, como no antigo. */

import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { corDaPele } from "../../avatar/corpo";
import { Aviso, Marca } from "../../componentes";
import { SeloSalvar, useFicha } from "../FichaContexto";
import { lePerfil, type Perfil } from "../chaves";
import { ListasClinicas } from "./Saude";
import "./ficha-dados.css";

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

type Campo = "nome" | "dia" | "ano" | "peso" | "altura" | "sexo";

export function Cadastro({ novo = false }: { novo?: boolean }) {
  const { id, nome: nomeDaFicha, dados, papel, grava, salvaTudo } = useFicha();
  const ir = useNavigate();
  const local = useLocation();
  const estadoNav = (local.state as { passo?: number } | null)?.passo;
  const passo2 = !novo && papel === "medico" && estadoNav === 2;
  const base = `/ficha/${encodeURIComponent(id)}`;

  /* ficha nova indo para o passo 2: o perfil so e gravado depois que a
     navegacao chegou (o roteador navega em transicao; gravar antes faria a
     Ficha mostrar as abas na rota antiga e mandar para a primeira aba) */
  const [pendente, setPendente] = useState<Perfil | null>(null);
  useEffect(() => {
    if (pendente && estadoNav === 2) {
      grava("mybody_profile", pendente);
      setPendente(null);
    }
  }, [pendente, estadoNav, grava]);

  async function voltarParaLista() {
    if (!(await salvaTudo()) && !confirm("Algumas alterações ainda não foram salvas. Sair mesmo assim?")) return;
    ir("/");
  }

  if (passo2) {
    const conclui = () => {
      grava("mybody_onbmed", 1); /* JSON de 1 = "1", o mesmo texto do antigo */
      ir(base, { replace: true });
    };
    return (
      <div className="fd fd-cadastro">
        <div className="fd-cabeca">
          <h2>Histórico do paciente</h2>
          <p className="miudo">Doenças, remédios e cirurgias. Pode pular e preencher depois, na aba Doenças e remédios.</p>
        </div>
        <ListasClinicas />
        <button type="button" className="botao" onClick={conclui}>
          Concluir
        </button>
        <button type="button" className="link cinza" onClick={conclui}>
          Pular por agora
        </button>
      </div>
    );
  }

  const formulario = (
    <Passo1
      novo={novo}
      papel={papel}
      perfil={lePerfil(dados["mybody_profile"])}
      nomeInicial={novo ? nomeDaFicha : ""}
      aoSalvar={(perfil) => {
        if (novo && dados["mybody_onbmed"] !== "1") {
          setPendente(perfil);
          ir(`${base}/cadastro`, { replace: true, state: { passo: 2 } });
          return;
        }
        grava("mybody_profile", perfil);
        if (novo) ir(base, { replace: true });
        else ir(`${base}/dados`);
      }}
      aoCancelar={novo ? undefined : () => ir(`${base}/dados`)}
    />
  );

  if (!novo) return formulario;

  /* ficha nova: tela cheia, sem abas (como o #onb do antigo), com a volta para a lista */
  return (
    <div className="ficha">
      <header className="ficha-topo">
        <button type="button" className="link cinza" onClick={voltarParaLista}>
          ‹ Pacientes
        </button>
        <SeloSalvar />
      </header>
      <main className="ficha-corpo">
        <Marca />
        {formulario}
      </main>
    </div>
  );
}

function Passo1({
  novo,
  papel,
  perfil,
  nomeInicial,
  aoSalvar,
  aoCancelar,
}: {
  novo: boolean;
  papel: "medico" | "paciente";
  perfil: Perfil | null;
  nomeInicial: string;
  aoSalvar: (p: Perfil) => void;
  aoCancelar?: () => void;
}) {
  /* prefillOnb: o que ja existe; na ficha nova, o nome com que o medico abriu */
  const nasc = perfil?.nascimento?.split("-");
  const temNasc = nasc?.length === 3;
  const [nome, setNome] = useState(perfil?.nome || nomeInicial || "");
  const [sexo, setSexo] = useState<Perfil["sexo"] | "">(perfil?.sexo || "");
  const [dia, setDia] = useState(temNasc ? String(parseInt(nasc![2]!, 10)) : "");
  const [mes, setMes] = useState(temNasc ? String(parseInt(nasc![1]!, 10)) : "6");
  const [ano, setAno] = useState(temNasc ? String(parseInt(nasc![0]!, 10)) : "");
  const [peso, setPeso] = useState(perfil?.peso ? String(perfil.peso) : "");
  const [altura, setAltura] = useState(perfil?.altura ? String(perfil.altura) : "");
  const [pele, setPele] = useState(perfil?.skin != null ? Number(perfil.skin) : 45);
  const [faltam, setFaltam] = useState<Set<Campo>>(new Set());

  const titulo = novo ? "Dados do paciente" : papel === "paciente" ? "Editar meus dados" : "Editar dados do paciente";
  const texto =
    papel === "medico"
      ? "Esses dados montam o avatar e o acompanhamento do paciente ao longo do tempo."
      : "Esses dados criam o seu avatar e o seu acompanhamento ao longo do tempo.";

  function salva() {
    /* o mesmo do botao "Começar": todos obrigatorios */
    const f = new Set<Campo>();
    if (!nome.trim()) f.add("nome");
    if (!dia.trim()) f.add("dia");
    if (!ano.trim()) f.add("ano");
    if (!peso.trim()) f.add("peso");
    if (!altura.trim()) f.add("altura");
    if (!sexo) f.add("sexo");
    setFaltam(f);
    if (f.size) {
      if (f.has("nome")) document.getElementById("fd-nome")?.focus();
      return;
    }
    const dnum = Math.min(31, Math.max(1, parseInt(dia, 10) || 1));
    const mnum = parseInt(mes, 10);
    const ynum = parseInt(ano, 10);
    const nascimento = ynum + "-" + String(mnum).padStart(2, "0") + "-" + String(dnum).padStart(2, "0");
    aoSalvar({ nome: nome.trim(), sexo: sexo as Perfil["sexo"], nascimento, peso, altura, skin: pele });
  }

  /* preencheu: tira a marca daquele campo */
  const tira = (c: Campo) =>
    setFaltam((f) => {
      if (!f.has(c)) return f;
      const n = new Set(f);
      n.delete(c);
      return n;
    });
  const miss = (c: Campo) => (faltam.has(c) ? "fd-miss" : undefined);

  return (
    <div className="fd fd-cadastro">
      <div className="fd-cabeca">
        <h2>{titulo}</h2>
        <p className="miudo">{texto}</p>
        {papel === "paciente" && <span className="fd-privacidade">Só você e seus médicos veem</span>}
      </div>

      <section className="cartao">
        <label>
          Nome
          <input id="fd-nome" className={miss("nome")} type="text" placeholder={papel === "medico" ? "Nome completo do paciente" : "Como quer ser chamado(a)"} autoComplete="name" value={nome} onChange={(e) => (setNome(e.target.value), tira("nome"))} />
        </label>

        <div className="fd-campo">
          <span className="fd-rotulo">Sexo biológico</span>
          <div className={`fd-seg ${miss("sexo") ?? ""}`} role="group" aria-label="Sexo biológico">
            {(["Feminino", "Masculino"] as const).map((v) => (
              <button key={v} type="button" className={sexo === v ? "on" : ""} aria-pressed={sexo === v} onClick={() => (setSexo(v), tira("sexo"))}>
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="fd-campo">
          <span className="fd-rotulo">Data de nascimento</span>
          <div className="fd-nasc">
            <input className={miss("dia")} type="number" inputMode="numeric" placeholder="Dia" min={1} max={31} aria-label="Dia" value={dia} onChange={(e) => (setDia(e.target.value), tira("dia"))} />
            <select aria-label="Mês" value={mes} onChange={(e) => setMes(e.target.value)}>
              {MESES.map((m, i) => (
                <option key={m} value={String(i + 1)}>
                  {m}
                </option>
              ))}
            </select>
            <input className={miss("ano")} type="number" inputMode="numeric" placeholder="Ano" min={1900} max={new Date().getFullYear()} aria-label="Ano" value={ano} onChange={(e) => (setAno(e.target.value), tira("ano"))} />
          </div>
        </div>

        <div className="fd-dois">
          <label>
            Peso
            <span className="fd-unidade">
              <input className={miss("peso")} type="number" inputMode="decimal" placeholder="70" min={0} step={0.1} value={peso} onChange={(e) => (setPeso(e.target.value), tira("peso"))} />
              <span>kg</span>
            </span>
          </label>
          <label>
            Altura
            <span className="fd-unidade">
              <input className={miss("altura")} type="number" inputMode="numeric" placeholder="170" min={0} step={1} value={altura} onChange={(e) => (setAltura(e.target.value), tira("altura"))} />
              <span>cm</span>
            </span>
          </label>
        </div>

        <div className="fd-campo">
          <div className="fd-pele-topo">
            <span className="fd-rotulo">Tom de pele</span>
            <span className="fd-amostra" style={{ background: corDaPele({ skin: pele }) }} />
          </div>
          <input className="fd-pele" type="range" min={0} max={100} value={pele} aria-label="Tom de pele" onChange={(e) => setPele(parseInt(e.target.value, 10))} />
        </div>
      </section>

      {faltam.size > 0 && <Aviso>Preencha os campos marcados.</Aviso>}

      <button type="button" className="botao" onClick={salva}>
        {novo ? "Começar" : "Salvar"}
      </button>
      {aoCancelar && (
        <button type="button" className="link cinza" onClick={aoCancelar}>
          Cancelar
        </button>
      )}
    </div>
  );
}
