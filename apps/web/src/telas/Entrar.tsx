import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { api, mensagem } from "../api";
import { Aviso, Marca } from "../componentes";
import { useSessao } from "../sessao";

export function Entrar() {
  const { eu, recarregar } = useSessao();
  const ir = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  if (eu) return <Navigate to="/" replace />;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setOcupado(true);
    try {
      await api.entrar(email.trim(), senha);
      await recarregar();
      ir("/", { replace: true });
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="pagina">
      <Marca />
      <h1>Entrar</h1>
      <form onSubmit={enviar}>
        <label>
          E-mail
          <input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Senha
          <input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        <Aviso>{erro}</Aviso>
        <button className="botao" disabled={ocupado}>
          {ocupado ? "Entrando…" : "Entrar"}
        </button>
      </form>
      <Link className="link" to="/criar-conta">
        Não tenho conta — criar conta
      </Link>
      <p className="miudo" style={{ textAlign: "center" }}>
        Seu médico criou sua conta? Abra o link de ativação que ele mandou para você.
      </p>
    </main>
  );
}
