import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, mensagem, mensagemDoCodigo } from "../api";
import { Aviso, Marca } from "../componentes";

/* Pede o link de troca de senha. A resposta e a mesma exista ou nao conta
   com o e-mail: ninguem descobre por aqui quem usa o app. */
export function EsqueciSenha() {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setOcupado(true);
    try {
      await api.esqueciSenha(email.trim());
      setEnviado(true);
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="pagina">
      <Marca />
      <h1>Esqueci minha senha</h1>
      {enviado ? (
        <Aviso tipo="ok">Se houver uma conta com {email.trim()}, enviamos um link para criar uma nova senha. Ele vale por 1 hora.</Aviso>
      ) : (
        <form onSubmit={enviar}>
          <label>
            E-mail da conta
            <input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <Aviso>{erro}</Aviso>
          <button className="botao" disabled={ocupado}>
            {ocupado ? "Enviando…" : "Mandar link"}
          </button>
        </form>
      )}
      <Link className="link" to="/entrar">
        Voltar para entrar
      </Link>
    </main>
  );
}

/* O link do e-mail cai aqui com ?token=... (ou ?error=... se venceu). */
export function NovaSenha() {
  const [q] = useSearchParams();
  const ir = useNavigate();
  const token = q.get("token") ?? "";
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    if (senha !== senha2) return setErro("As duas senhas não são iguais.");
    setOcupado(true);
    try {
      await api.novaSenha(token, senha);
      ir("/entrar", { replace: true, state: { aviso: "Senha trocada. Entre com a nova senha." } });
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="pagina">
      <Marca />
      <h1>Nova senha</h1>
      {!token ? (
        <>
          <Aviso>{mensagemDoCodigo(q.get("error") ?? "INVALID_TOKEN")}</Aviso>
          <Link className="link" to="/esqueci-senha">
            Pedir outro link
          </Link>
        </>
      ) : (
        <form onSubmit={enviar}>
          <label>
            Nova senha (pelo menos 8 caracteres)
            <input type="password" autoComplete="new-password" required minLength={8} value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>
          <label>
            Repita a senha
            <input type="password" autoComplete="new-password" required value={senha2} onChange={(e) => setSenha2(e.target.value)} />
          </label>
          <Aviso>{erro}</Aviso>
          <button className="botao" disabled={ocupado}>
            {ocupado ? "Salvando…" : "Salvar nova senha"}
          </button>
        </form>
      )}
    </main>
  );
}
