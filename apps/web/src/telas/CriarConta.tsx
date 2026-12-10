import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { api, mensagem, type Papel } from "../api";
import { Aviso, Marca, useMedicoDoCodigo } from "../componentes";
import { useSessao } from "../sessao";

export function CriarConta() {
  const { eu } = useSessao();
  const [q] = useSearchParams();
  const [papel, setPapel] = useState<Papel>(q.get("como") === "medico" ? "medico" : "paciente");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState((q.get("medico") ?? "").toUpperCase());
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [enviadoPara, setEnviadoPara] = useState("");
  const [reenviado, setReenviado] = useState(false);
  const medico = useMedicoDoCodigo(codigo);

  if (eu) return <Navigate to="/" replace />;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    if (papel === "paciente" && codigo.trim() && medico.achou === false)
      return setErro("Não achei médico com esse código. Confira, ou deixe em branco e adicione depois.");
    setOcupado(true);
    try {
      /* o codigo do medico segue no link de confirmacao; la o paciente
         confirma que quer compartilhar com aquele medico */
      const voltaPara = papel === "paciente" && medico.achou ? `/?medico=${encodeURIComponent(codigo.trim())}` : "/";
      await api.criarConta({ nome: nome.trim(), email: email.trim(), senha, papel, voltaPara });
      setEnviadoPara(email.trim());
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  if (enviadoPara)
    return (
      <main className="pagina">
        <Marca />
        <h1>Confira seu e-mail</h1>
        <p className="sub">
          Enviamos um link para <b>{enviadoPara}</b>. Toque nele para confirmar o e-mail e entrar.
        </p>
        <p className="miudo">Não chegou? Veja a caixa de spam ou promoções.</p>
        {reenviado ? (
          <Aviso tipo="info">Enviamos de novo.</Aviso>
        ) : (
          <button
            type="button"
            className="botao claro"
            onClick={() =>
              api
                .reenviarConfirmacao(enviadoPara)
                .then(() => setReenviado(true))
                .catch((x) => setErro(mensagem(x)))
            }
          >
            Mandar de novo
          </button>
        )}
        <Aviso>{erro}</Aviso>
        <Link className="link" to="/entrar">
          Já confirmei — entrar
        </Link>
      </main>
    );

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

      <form onSubmit={enviar}>
        <label>
          {papel === "medico" ? "Nome (como os pacientes vão ver, ex.: Dra. Ana Lima)" : "Nome"}
          <input autoComplete="name" required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label>
          E-mail
          <input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Senha (pelo menos 8 caracteres)
          <input type="password" autoComplete="new-password" required minLength={8} value={senha} onChange={(e) => setSenha(e.target.value)} />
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
        <Aviso>{erro}</Aviso>
        <button className="botao" disabled={ocupado}>
          {ocupado ? "Criando…" : "Criar conta"}
        </button>
      </form>
      <Link className="link" to="/entrar">
        Já tenho conta — entrar
      </Link>
      <p className="miudo" style={{ textAlign: "center" }}>
        Ao criar a conta você concorda com a <Link to="/privacidade">política de privacidade</Link>.
      </p>
    </main>
  );
}
