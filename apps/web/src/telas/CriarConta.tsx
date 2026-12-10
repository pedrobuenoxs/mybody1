import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { type Papel } from "../api";
import { CodigoPorEmail } from "../CodigoPorEmail";
import { Marca, useMedicoDoCodigo } from "../componentes";
import { useSessao } from "../sessao";

export function CriarConta() {
  const { eu, recarregar } = useSessao();
  const [q] = useSearchParams();
  const [papel, setPapel] = useState<Papel>(q.get("como") === "medico" ? "medico" : "paciente");
  const [nome, setNome] = useState("");
  const [codigo, setCodigo] = useState((q.get("medico") ?? "").toUpperCase());
  const medico = useMedicoDoCodigo(codigo);
  /* depois de entrar, o codigo do medico segue para a tela inicial, onde o
     paciente confirma que quer compartilhar */
  const [destino, setDestino] = useState("/");

  if (eu) return <Navigate to={destino} replace />;

  return (
    <main className="pagina">
      <Marca />
      <h1>Criar conta</h1>

      <div className="escolha" role="radiogroup" aria-label="Tipo de conta">
        <button type="button" role="radio" aria-checked={papel === "paciente"} className={papel === "paciente" ? "on" : ""} onClick={() => setPapel("paciente")}>
          <b>Sou paciente</b>
          <small>Vejo meu corpo e compartilho meus dados com meus médicos</small>
        </button>
        <button type="button" role="radio" aria-checked={papel === "medico"} className={papel === "medico" ? "on" : ""} onClick={() => setPapel("medico")}>
          <b>Sou médico</b>
          <small>Acompanho meus pacientes e registro exames, remédios e consultas</small>
        </button>
      </div>

      <form onSubmit={(e) => e.preventDefault()}>
        <label>
          {papel === "medico" ? "Nome (como os pacientes vão ver, ex.: Dra. Ana Lima)" : "Nome"}
          <input autoComplete="name" required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        {papel === "paciente" && (
          <label>
            Código do seu médico (opcional)
            <input
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="ex.: K7M2QX"
              maxLength={8}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            />
            {medico.achou === true && <span style={{ color: "var(--ok)" }}>✓ {medico.nome}</span>}
            {medico.achou === false && <span style={{ color: "var(--err)" }}>Código não encontrado</span>}
          </label>
        )}
      </form>

      <CodigoPorEmail
        novaConta={{ nome, papel }}
        antes={() => {
          if (!nome.trim()) return "Digite seu nome.";
          if (papel === "paciente" && codigo.trim() && medico.achou === false)
            return "Não achei médico com esse código. Confira, ou deixe em branco e adicione depois.";
          return "";
        }}
        aoEntrar={async () => {
          if (papel === "paciente" && medico.achou) setDestino(`/?medico=${encodeURIComponent(codigo.trim())}`);
          await recarregar();
        }}
      />

      <Link className="link" to="/entrar">
        Já tenho conta — entrar
      </Link>
      <p className="miudo" style={{ textAlign: "center" }}>
        Ao criar a conta você concorda com a <Link to="/privacidade">política de privacidade</Link>.
      </p>
    </main>
  );
}
