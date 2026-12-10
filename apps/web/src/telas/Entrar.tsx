import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { api, ErroApi, mensagem, mensagemDoCodigo } from "../api";
import { Aviso, Marca } from "../componentes";
import { useSessao } from "../sessao";

export function Entrar() {
  const { eu, recarregar } = useSessao();
  const ir = useNavigate();
  const [q] = useSearchParams();
  const avisoRecebido = (useLocation().state as { aviso?: string } | null)?.aviso;
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  /* link de confirmacao vencido volta para ca com ?error=... */
  const [erro, setErro] = useState(q.get("error") ? mensagemDoCodigo(q.get("error")!) + " Entre para receber outro." : "");
  const [naoConfirmado, setNaoConfirmado] = useState(false);
  const [reenviado, setReenviado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (eu) return <Navigate to="/" replace />;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setNaoConfirmado(false);
    setOcupado(true);
    try {
      await api.entrar(email.trim(), senha);
      await recarregar();
      ir("/", { replace: true });
    } catch (x) {
      setErro(mensagem(x));
      setNaoConfirmado(x instanceof ErroApi && x.codigo === "EMAIL_NOT_VERIFIED");
    } finally {
      setOcupado(false);
    }
  }

  async function reenviar() {
    try {
      await api.reenviarConfirmacao(email.trim());
      setReenviado(true);
    } catch (x) {
      setErro(mensagem(x));
    }
  }

  return (
    <main className="pagina">
      <Marca />
      <h1>Entrar</h1>
      <Aviso tipo="ok">{avisoRecebido}</Aviso>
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
        {naoConfirmado &&
          (reenviado ? (
            <Aviso tipo="info">Enviamos outro link para {email.trim()}.</Aviso>
          ) : (
            <button type="button" className="botao claro" onClick={reenviar}>
              Mandar o link de novo
            </button>
          ))}
        <button className="botao" disabled={ocupado}>
          {ocupado ? "Entrando…" : "Entrar"}
        </button>
      </form>
      <Link className="link" to="/esqueci-senha">
        Esqueci minha senha
      </Link>
      <Link className="link" to="/criar-conta">
        Não tenho conta — criar conta
      </Link>
    </main>
  );
}
