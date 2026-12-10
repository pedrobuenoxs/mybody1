import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api, ErroApi, mensagem, type ConviteLido } from "../api";
import { CodigoPorEmail } from "../CodigoPorEmail";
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
          <h1>Olá, {convite.nome}</h1>
          <p className="sub">
            <b>{convite.medico}</b> quer acompanhar sua saúde pelo MYBODY. Se você aceitar, {convite.medico} passa a ver seus dados no app
            e a registrar seus exames, remédios e consultas. Você pode desfazer quando quiser.
          </p>
          <p className="sub">
            Se você aceitar, a ficha de <b>{convite.nome}</b> passa a ser sua. Se você não é {convite.nome}, não aceite.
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
          ) : (
            <EntrarEAceitar token={token} convite={convite} aoAceitar={pronto} />
          )}
          <NaoSouEu token={token} aoRecusar={() => {
              setConvite(null);
              setFalha("Pronto. O convite foi cancelado e o médico não recebe nada seu.");
            }}
          />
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

/* sem login: codigo no e-mail do convite (cria a conta se ainda nao tem), e aceita */
function EntrarEAceitar({ token, convite, aoAceitar }: { token: string; convite: ConviteLido; aoAceitar: () => Promise<void> }) {
  const [nome, setNome] = useState(convite.nome);
  return (
    <>
      {!convite.temConta && (
        <label>
          Seu nome
          <input autoComplete="name" required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
      )}
      <CodigoPorEmail
        emailFixo={convite.email}
        novaConta={convite.temConta ? undefined : { nome, papel: "paciente" }}
        antes={() => (!convite.temConta && !nome.trim() ? "Digite seu nome." : "")}
        rotulo="Receber código para aceitar"
        aoEntrar={async () => {
          await api.aceitarConvitePeloLink(token);
          await aoAceitar();
        }}
      />
      {!convite.temConta && (
        <p className="miudo" style={{ textAlign: "center" }}>
          Ao criar a conta você concorda com a <Link to="/privacidade">política de privacidade</Link>.
        </p>
      )}
    </>
  );
}

/* o convite chegou a pessoa errada: cancela, para ninguem ficar com a ficha de outro */
function NaoSouEu({ token, aoRecusar }: { token: string; aoRecusar: () => void }) {
  const [erro, setErro] = useState("");
  return (
    <>
      <Aviso>{erro}</Aviso>
      <button
        type="button"
        className="link cinza"
        onClick={async () => {
          if (!confirm("Cancelar este convite? Ele deixa de valer.")) return;
          try {
            await api.recusarConvitePeloLink(token);
            aoRecusar();
          } catch (x) {
            setErro(mensagem(x));
          }
        }}
      >
        Não sou eu
      </button>
    </>
  );
}
