import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { CodigoPorEmail } from "../CodigoPorEmail";
import { Marca } from "../componentes";
import { useSessao } from "../sessao";

export function Entrar() {
  const { eu, recarregar } = useSessao();
  const ir = useNavigate();
  const [semConta, setSemConta] = useState(false);

  if (eu) return <Navigate to="/" replace />;

  return (
    <main className="pagina">
      <Marca />
      <h1>Entrar</h1>
      <p className="sub">Sem senha: mandamos um código para o seu e-mail.</p>
      <CodigoPorEmail
        aoEntrar={async () => {
          await recarregar();
          ir("/", { replace: true });
        }}
        aoErro={(e) => setSemConta(e.codigo === "SEM_CONTA")}
      />
      <Link className={semConta ? "botao" : "link"} to="/criar-conta" style={semConta ? { textAlign: "center", textDecoration: "none" } : undefined}>
        {semConta ? "Criar conta" : "Não tenho conta — criar conta"}
      </Link>
    </main>
  );
}
