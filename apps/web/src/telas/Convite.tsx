import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api, ErroApi, mensagem, type ConviteLido } from "../api";
import { Aviso, Marca } from "../componentes";
import { useSessao } from "../sessao";

/* O paciente abre o link do convite que chegou no e-mail dele:
   /convite#TOKEN. O token fica depois do #, entao nao vai para o servidor
   ao abrir a pagina; tiramos ele da barra de endereco assim que lido. */
const tokenDoEndereco = location.pathname === "/convite" ? location.hash.slice(1) : "";

export function Convite() {
  const [token] = useState(() => {
    if (location.hash) history.replaceState(null, "", location.pathname);
    return tokenDoEndereco;
  });
  const { eu, carregando, recarregar, sair } = useSessao();
  const ir = useNavigate();
  const [convite, setConvite] = useState<ConviteLido | null>(null);
  const [falha, setFalha] = useState("");

  useEffect(() => {
    if (!token) return setFalha(mensagem(new ErroApi("convite-invalido", 404)));
    api
      .lerConvite(token)
      .then(setConvite)
      .catch((x) => setFalha(mensagem(x)));
  }, [token]);

  const pronto = async () => {
    await recarregar();
    ir("/", { replace: true });
  };

  return (
    <main className="pagina">
      <Marca />
      {falha && (
        <>
          <h1>Convite</h1>
          <Aviso>{falha}</Aviso>
          <Link className="botao" to="/" style={{ textAlign: "center", textDecoration: "none" }}>
            Ir para o MYBODY
          </Link>
        </>
      )}
      {!falha && (!convite || carregando) && <p className="sub">Carregando…</p>}
      {convite && !carregando && (
        <>
          <h1>Olá, {convite.nome.split(" ")[0]}</h1>
          <p className="sub">
            <b>{convite.medico}</b> quer acompanhar sua saúde pelo MYBODY. Se você aceitar, {convite.medico} passa a ver seus dados no app
            e a registrar seus exames, remédios e consultas. Você pode desfazer quando quiser.
          </p>
          {eu && eu.email.toLowerCase() === convite.email ? (
            <Aceitar token={token} aoAceitar={pronto} />
          ) : eu ? (
            <>
              <Aviso tipo="info">
                Este convite é para {convite.email}, mas este aparelho está com a conta {eu.email} aberta.
              </Aviso>
              <button type="button" className="botao claro" onClick={() => sair()}>
                Sair desta conta
              </button>
            </>
          ) : convite.temConta ? (
            <EntrarEAceitar token={token} email={convite.email} aoAceitar={pronto} />
          ) : (
            <CriarEAceitar token={token} convite={convite} aoAceitar={pronto} />
          )}
        </>
      )}
    </main>
  );
}

function Aceitar({ token, aoAceitar }: { token: string; aoAceitar: () => Promise<void> }) {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  return (
    <>
      <Aviso>{erro}</Aviso>
      <button
        type="button"
        className="botao"
        disabled={ocupado}
        onClick={async () => {
          setOcupado(true);
          try {
            await api.aceitarConvitePeloLink(token);
            await aoAceitar();
          } catch (x) {
            setErro(mensagem(x));
            setOcupado(false);
          }
        }}
      >
        Aceitar
      </button>
      <Link className="link cinza" to="/">
        Agora não
      </Link>
    </>
  );
}

/* ja tem conta: entra aqui mesmo e aceita */
function EntrarEAceitar({ token, email, aoAceitar }: { token: string; email: string; aoAceitar: () => Promise<void> }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setOcupado(true);
    try {
      await api.entrar(email, senha);
      await api.aceitarConvitePeloLink(token);
      await aoAceitar();
    } catch (x) {
      setErro(mensagem(x));
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={enviar}>
      <p className="miudo">Você já tem conta. Entre para aceitar.</p>
      <label>
        E-mail
        <input type="email" value={email} readOnly autoComplete="username" />
      </label>
      <label>
        Senha
        <input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
      </label>
      <Aviso>{erro}</Aviso>
      <button className="botao" disabled={ocupado}>
        {ocupado ? "Entrando…" : "Entrar e aceitar"}
      </button>
      <Link className="link" to="/esqueci-senha">
        Esqueci minha senha
      </Link>
    </form>
  );
}

/* ainda nao tem conta: cria aqui, ja confirmada (o link chegou no e-mail) */
function CriarEAceitar({ token, convite, aoAceitar }: { token: string; convite: ConviteLido; aoAceitar: () => Promise<void> }) {
  const [nome, setNome] = useState(convite.nome);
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
      const { email } = await api.criarContaPeloConvite(token, nome.trim(), senha);
      await api.entrar(email, senha);
      await aoAceitar();
    } catch (x) {
      setErro(mensagem(x));
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={enviar}>
      <p className="miudo">Crie sua senha para aceitar e começar.</p>
      <label>
        Seu nome
        <input autoComplete="name" required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
      </label>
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
        {ocupado ? "Criando…" : "Criar conta e aceitar"}
      </button>
      <p className="miudo" style={{ textAlign: "center" }}>
        Ao criar a conta você concorda com a <Link to="/privacidade">política de privacidade</Link>.
      </p>
    </form>
  );
}
