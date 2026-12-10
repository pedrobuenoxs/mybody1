/* A ficha do paciente no app novo: /ficha/:id/<aba>.
   Medico e paciente veem abas diferentes (o medico escreve o prontuario;
   o paciente le e escreve o dia a dia). Cada aba e um arquivo em telas/. */

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from "react-router";
import { api, mensagem, type Ficha as FichaApi, type Papel } from "../api";
import { Aviso } from "../componentes";
import { useSessao } from "../sessao";
import { FichaProvider, SeloSalvar, useFicha } from "./FichaContexto";
import { lePerfil } from "./chaves";
import { Cadastro } from "./telas/Cadastro";
import { Corpo } from "./telas/Corpo";
import { Dados } from "./telas/Dados";
import { Diario } from "./telas/Diario";
import { Evolucao } from "./telas/Evolucao";
import { Exames } from "./telas/Exames";
import { Resumo } from "./telas/Resumo";
import { Saude } from "./telas/Saude";

type Aba = { rota: string; rotulo: string; tela: ComponentType };

/* ordem e nomes por papel (revisao das telas, dez/2026) */
const ABAS: Record<Papel, Aba[]> = {
  medico: [
    { rota: "resumo", rotulo: "Resumo", tela: Resumo },
    { rota: "corpo", rotulo: "Corpo", tela: Corpo },
    { rota: "exames", rotulo: "Exames", tela: Exames },
    { rota: "saude", rotulo: "Doenças e remédios", tela: Saude },
    { rota: "evolucao", rotulo: "Evolução", tela: Evolucao },
    { rota: "diario", rotulo: "Diário", tela: Diario },
    { rota: "dados", rotulo: "Dados", tela: Dados },
  ],
  paciente: [
    { rota: "corpo", rotulo: "Meu corpo", tela: Corpo },
    { rota: "diario", rotulo: "Diário", tela: Diario },
    { rota: "exames", rotulo: "Exames", tela: Exames },
    { rota: "saude", rotulo: "Doenças e remédios", tela: Saude },
    { rota: "evolucao", rotulo: "Evolução", tela: Evolucao },
    { rota: "dados", rotulo: "Meus dados", tela: Dados },
  ],
};

export function Ficha() {
  const { id = "" } = useParams();
  const { eu, carregando } = useSessao();
  const [ficha, setFicha] = useState<FichaApi | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!eu) return;
    let vivo = true;
    api
      .ficha(id)
      .then((f) => vivo && setFicha(f))
      .catch((x) => vivo && setErro(mensagem(x)));
    return () => {
      vivo = false;
    };
  }, [id, eu]);

  if (carregando) return <main className="pagina" />;
  if (!eu) return <Navigate to="/entrar" replace />;
  if (erro)
    return (
      <main className="pagina">
        <Aviso>{erro}</Aviso>
        <NavLink className="botao claro" to="/" style={{ textAlign: "center", textDecoration: "none" }}>
          Voltar
        </NavLink>
      </main>
    );
  if (!ficha) return <main className="pagina"><p className="sub">Abrindo a ficha…</p></main>;

  return (
    <FichaProvider key={ficha.id} id={ficha.id} nome={ficha.nome} papel={ficha.papel} dadosIniciais={ficha.dados}>
      <Casca />
    </FichaProvider>
  );
}

function Casca() {
  const { id, papel, nome, dados, salvaTudo } = useFicha();
  const ir = useNavigate();
  const perfil = lePerfil(dados["mybody_profile"]);
  const abas = ABAS[papel];
  const barra = useRef<HTMLElement>(null);
  const [temMais, setTemMais] = useState(false);
  const { pathname } = useLocation();

  /* barra de abas no celular: o medico tem 7, nem todas cabem. A borda
     direita esmaece enquanto ha aba escondida, e a aba aberta rola para a vista. */
  useEffect(() => {
    const b = barra.current;
    if (!b) return;
    const confere = () => setTemMais(b.scrollLeft + b.clientWidth < b.scrollWidth - 4);
    confere();
    b.addEventListener("scroll", confere, { passive: true });
    addEventListener("resize", confere);
    return () => {
      b.removeEventListener("scroll", confere);
      removeEventListener("resize", confere);
    };
  }, [!perfil]); /* a barra so existe depois do cadastro */
  useEffect(() => {
    const on = barra.current?.querySelector<HTMLElement>("a.on");
    if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);

  async function voltar() {
    if (!(await salvaTudo()) && !confirm("Algumas alterações ainda não foram salvas. Sair mesmo assim?")) return;
    ir("/");
  }

  /* ficha nova, sem cadastro: o medico preenche antes de tudo */
  if (!perfil && papel === "medico") return <Cadastro novo />;

  return (
    <div className="ficha">
      <header className="ficha-topo">
        <button type="button" className="link cinza" onClick={voltar}>
          ‹ {papel === "medico" ? "Pacientes" : "Início"}
        </button>
        <SeloSalvar />
      </header>
      <div className="ficha-titulo">
        <h1>{papel === "medico" ? perfil?.nome || nome : "Minha ficha"}</h1>
      </div>
      <nav ref={barra} className={temMais ? "ficha-abas mais" : "ficha-abas"} aria-label="Partes da ficha">
        {abas.map((a) => (
          <NavLink key={a.rota} to={`/ficha/${encodeURIComponent(id)}/${a.rota}`} className={({ isActive }) => (isActive ? "on" : "")}>
            {a.rotulo}
          </NavLink>
        ))}
      </nav>
      <main className="ficha-corpo">
        <Routes>
          {abas.map((a) => (
            <Route key={a.rota} path={a.rota} element={<a.tela />} />
          ))}
          <Route path="cadastro" element={<Cadastro />} />
          {/* aba que nao existe para este papel: vai para a primeira (caminho absoluto, senao repete) */}
          <Route path="*" element={<Navigate to={`/ficha/${encodeURIComponent(id)}/${abas[0]!.rota}`} replace />} />
        </Routes>
      </main>
    </div>
  );
}
