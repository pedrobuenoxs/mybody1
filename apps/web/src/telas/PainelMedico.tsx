import { useCallback, useEffect, useState } from "react";
import { api, linkDeConvite, mensagem, type Adicionado, type Eu, type MeuPaciente } from "../api";
import { Aviso, BotaoCopiar, compartilhar, iniciais } from "../componentes";

function textoDoLink(nome: string, medico: string, token: string) {
  return `Olá, ${nome.split(" ")[0]}! ${medico} criou sua conta no MYBODY. Toque no link para criar sua senha: ${linkDeConvite(token)}`;
}

export function PainelMedico({ eu }: { eu: Eu }) {
  const [pacientes, setPacientes] = useState<MeuPaciente[] | null>(null);
  const [erroLista, setErroLista] = useState("");

  const carrega = useCallback(() => {
    api
      .meusPacientes()
      .then((p) => {
        setPacientes(p);
        setErroLista("");
      })
      .catch((x) => setErroLista(mensagem(x)));
  }, []);
  useEffect(carrega, [carrega]);

  const convite = `Sou ${eu.nome}. Para me mostrar seus dados no MYBODY, crie sua conta com meu código ${eu.codigo}: ${location.origin}/criar-conta?medico=${eu.codigo}`;

  return (
    <>
      <section className="cartao">
        <h2>Seu código</h2>
        <div className="codigo">{eu.codigo}</div>
        <p className="miudo">O paciente digita este código ao criar a conta dele, e passa a aparecer na sua lista.</p>
        <div className="acoes">
          <button type="button" className="botao pequeno" onClick={() => compartilhar(convite)}>
            Enviar para um paciente
          </button>
          <BotaoCopiar texto={eu.codigo ?? ""} rotulo="Copiar código" />
        </div>
      </section>

      <AdicionarPaciente medico={eu.nome} aoAdicionar={carrega} />

      <section className="cartao">
        <h2>Meus pacientes{pacientes ? ` (${pacientes.length})` : ""}</h2>
        <Aviso>{erroLista}</Aviso>
        {pacientes && pacientes.length === 0 && <p className="miudo">Ninguém ainda. Adicione pelo e-mail ou mande o seu código.</p>}
        <div className="lista">
          {pacientes?.map((p) => <LinhaPaciente key={p.id} p={p} medico={eu.nome} aoMudar={carrega} />)}
        </div>
      </section>

      <a className="link cinza" href="/legacy/">
        Abrir o prontuário antigo
      </a>
    </>
  );
}

function AdicionarPaciente({ medico, aoAdicionar }: { medico: string; aoAdicionar: () => void }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState<(Adicionado & { nome: string }) | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setOcupado(true);
    try {
      const r = await api.adicionarPaciente(nome, email);
      setFeito({ ...r, nome: nome.trim() });
      setNome("");
      setEmail("");
      aoAdicionar();
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="cartao">
      <h2>Adicionar paciente</h2>
      {feito?.situacao === "conta-criada" && (
        <Aviso tipo="ok">
          Conta de {feito.nome} criada. Mande o link para {feito.nome.split(" ")[0]} criar a senha:
          <div className="acoes" style={{ marginTop: 10 }}>
            <button type="button" className="botao pequeno" onClick={() => compartilhar(textoDoLink(feito.nome, medico, feito.token))}>
              Enviar link
            </button>
            <BotaoCopiar texto={linkDeConvite(feito.token)} rotulo="Copiar link" />
          </div>
        </Aviso>
      )}
      {feito?.situacao === "pedido-enviado" && (
        <Aviso tipo="info">Esse e-mail já tem conta no MYBODY. Enviamos um pedido; quando o paciente aceitar, ele aparece ativo na lista.</Aviso>
      )}
      {feito?.situacao === "ja-vinculado" && <Aviso tipo="info">Esse paciente já está na sua lista.</Aviso>}
      <form onSubmit={enviar}>
        <label>
          Nome do paciente
          <input required value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label>
          E-mail do paciente
          <input type="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <Aviso>{erro}</Aviso>
        <button className="botao" disabled={ocupado}>
          {ocupado ? "Adicionando…" : "Adicionar"}
        </button>
      </form>
    </section>
  );
}

function LinhaPaciente({ p, medico, aoMudar }: { p: MeuPaciente; medico: string; aoMudar: () => void }) {
  const [erro, setErro] = useState("");
  const selo =
    p.status === "pendente" ? (
      <span className="selo pendente">aguardando aceite</span>
    ) : p.ativada ? (
      <span className="selo ativo">ativo</span>
    ) : (
      <span className="selo pendente">não ativou</span>
    );

  async function reenviar() {
    setErro("");
    try {
      const { token } = await api.novoLink(p.id);
      await compartilhar(textoDoLink(p.nome, medico, token));
    } catch (x) {
      setErro(mensagem(x));
    }
  }
  async function remover() {
    if (!confirm(`Tirar ${p.nome} da sua lista?`)) return;
    try {
      await api.desvincularPaciente(p.id);
      aoMudar();
    } catch (x) {
      setErro(mensagem(x));
    }
  }

  return (
    <div className="item" style={{ flexWrap: "wrap" }}>
      <div className="iniciais">{iniciais(p.nome)}</div>
      <div className="meio">
        <div className="nome">{p.nome}</div>
        <div className="miudo">{p.email}</div>
      </div>
      {selo}
      <div className="acoes" style={{ width: "100%", paddingLeft: 52 }}>
        {p.status === "ativo" && !p.ativada && (
          <button type="button" className="link" style={{ padding: 0, fontSize: 14 }} onClick={reenviar}>
            Mandar link de ativação
          </button>
        )}
        <button type="button" className="link cinza" style={{ padding: 0, fontSize: 13 }} onClick={remover}>
          Remover
        </button>
      </div>
      {erro && (
        <div style={{ width: "100%" }}>
          <Aviso>{erro}</Aviso>
        </div>
      )}
    </div>
  );
}
