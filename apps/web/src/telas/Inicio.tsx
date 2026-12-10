import { Navigate, useLocation, useSearchParams } from "react-router";
import { Marca } from "../componentes";
import { useSessao } from "../sessao";
import { PainelMedico } from "./PainelMedico";
import { PainelPaciente } from "./PainelPaciente";

export function Inicio() {
  const { eu, carregando, sair } = useSessao();
  const loc = useLocation();
  const [q] = useSearchParams();

  if (carregando) return <main className="pagina" />;
  /* link de confirmacao vencido chega aqui com ?error=...: a tela de entrar explica */
  if (!eu) return <Navigate to={`/entrar${loc.search}`} replace />;

  const primeiro = eu.nome.split(" ").filter((x) => !/^(dr|dra)\.?$/i.test(x))[0] ?? eu.nome;

  return (
    <main className="pagina">
      <div className="topo">
        <Marca />
        <button type="button" className="link cinza" onClick={() => confirm("Sair da conta neste aparelho?") && sair()}>
          Sair
        </button>
      </div>
      <div>
        <h1>Olá, {eu.papel === "medico" ? eu.nome : primeiro}</h1>
        {/* o medico ja tem o cartao "Meus pacientes" logo abaixo: sem subtitulo repetido */}
        {eu.papel !== "medico" && <p className="sub">Sua saúde, acompanhada</p>}
      </div>
      {/* ?medico=CODIGO (do link do medico ou da criacao de conta) so preenche o
          campo: o paciente ainda confirma que quer compartilhar */}
      {eu.papel === "medico" ? <PainelMedico eu={eu} /> : <PainelPaciente codigoInicial={q.get("medico") ?? ""} ficha={eu.ficha} />}
    </main>
  );
}
