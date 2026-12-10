import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, ErroApi, mensagem } from "../api";
import { Aviso, Marca } from "../componentes";
import { useSessao } from "../sessao";

/* O paciente abre o link que o medico mandou e define a senha. */
export function Convite() {
  const { token = "" } = useParams();
  const { recarregar, sair, eu } = useSessao();
  const ir = useNavigate();
  const [convite, setConvite] = useState<{ nome: string; email: string; medico: string } | null>(null);
  const [falha, setFalha] = useState<{ texto: string; jaAtivada: boolean } | null>(null);
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    api
      .convite(token)
      .then(setConvite)
      .catch((x) => setFalha({ texto: mensagem(x), jaAtivada: x instanceof ErroApi && x.codigo === "conta-ja-ativada" }));
  }, [token]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    if (senha !== senha2) return setErro("As duas senhas não são iguais.");
    setOcupado(true);
    try {
      const { email } = await api.ativar(token, senha);
      if (eu) await sair(); // alguem logado neste aparelho? entra como o paciente
      await api.entrar(email, senha);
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
      {falha && (
        <>
          <h1>Ativar conta</h1>
          <Aviso tipo={falha.jaAtivada ? "info" : "erro"}>{falha.texto}</Aviso>
          <Link className="botao" to="/entrar" style={{ textAlign: "center", textDecoration: "none" }}>
            Entrar
          </Link>
        </>
      )}
      {!falha && !convite && <p className="sub">Carregando…</p>}
      {convite && (
        <>
          <h1>Olá, {convite.nome.split(" ")[0]}</h1>
          <p className="sub">
            <b>{convite.medico}</b> criou sua conta no MYBODY. Crie uma senha para começar.
          </p>
          <form onSubmit={enviar}>
            <label>
              E-mail
              <input type="email" value={convite.email} readOnly autoComplete="username" />
            </label>
            <label>
              Senha (pelo menos 8 caracteres)
              <input type="password" autoComplete="new-password" required minLength={8} value={senha} onChange={(e) => setSenha(e.target.value)} />
            </label>
            <label>
              Repita a senha
              <input type="password" autoComplete="new-password" required value={senha2} onChange={(e) => setSenha2(e.target.value)} />
            </label>
            <Aviso>{erro}</Aviso>
            <button className="botao" disabled={ocupado}>
              {ocupado ? "Ativando…" : "Ativar minha conta"}
            </button>
          </form>
          <p className="miudo" style={{ textAlign: "center" }}>
            Ao ativar você concorda com a <Link to="/privacidade">política de privacidade</Link>.
          </p>
        </>
      )}
    </main>
  );
}
