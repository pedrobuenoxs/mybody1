import { useCallback, useEffect, useState } from "react";
import { abrirFicha, api, ErroApi, mensagem, type Eu, type MeusPacientes } from "../api";
import { Aviso, BotaoCopiar, compartilhar, iniciais } from "../componentes";

type Ficha = MeusPacientes["pacientes"][number];

export function PainelMedico({ eu }: { eu: Eu }) {
  const [dados, setDados] = useState<MeusPacientes | null>(null);
  const [erroLista, setErroLista] = useState("");
  const [busca, setBusca] = useState("");

  const carrega = useCallback(() => {
    api
      .meusPacientes()
      .then((d) => {
        setDados(d);
        setErroLista("");
      })
      .catch((x) => setErroLista(mensagem(x)));
  }, []);
  useEffect(carrega, [carrega]);

  const textoDoCodigo = `Sou ${eu.nome}. Para me mostrar seus dados no MYBODY, abra o link (ou, se já tem conta, digite meu código ${eu.codigo} em Meus médicos): ${location.origin}/criar-conta?medico=${eu.codigo}`;
  const convitePendente = (fichaId: string) => dados?.convites.find((c) => c.paciente_id === fichaId);
  const q = busca.trim().toLowerCase();
  const lista = (dados?.pacientes ?? []).filter((p) => !q || p.nome.toLowerCase().includes(q));

  /* com pacientes, a lista vem primeiro (e o uso do dia a dia); sem, abrir a primeira ficha */
  const temPacientes = (dados?.pacientes.length ?? 0) > 0;
  return (
    <>
      {!temPacientes && <NovoPaciente />}

      <section className="cartao">
        <h2>Meus pacientes{dados ? ` (${dados.pacientes.length})` : ""}</h2>
        <Aviso>{erroLista}</Aviso>
        {dados && dados.pacientes.length === 0 && <p className="miudo">Ninguém ainda. Abra a primeira ficha acima.</p>}
        {dados && dados.pacientes.length > 4 && (
          <label>
            Buscar
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="nome do paciente" />
          </label>
        )}
        <div className="lista">
          {lista.map((p) => (
            <LinhaFicha key={p.id} p={p} convite={convitePendente(p.id)} aoMudar={carrega} />
          ))}
        </div>
      </section>

      {temPacientes && <NovoPaciente />}

      <section className="cartao">
        <h2>Seu código</h2>
        <div className="codigo">{eu.codigo}</div>
        <p className="miudo">Paciente que já usa o MYBODY digita este código e passa a aparecer na sua lista.</p>
        <div className="acoes">
          <button type="button" className="botao pequeno" onClick={() => compartilhar(textoDoCodigo)}>
            Enviar para um paciente
          </button>
          <BotaoCopiar texto={eu.codigo ?? ""} rotulo="Copiar código" />
        </div>
      </section>
    </>
  );
}

/* Abre uma ficha so com o nome. O e-mail e opcional: com ele, o paciente
   recebe convite para ter a propria conta e ver a ficha. */
function NovoPaciente() {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (email.trim() && !confirm(`Quem aceitar o convite enviado para ${email.trim()} passa a ser dono da ficha de ${nome.trim()}. Confira o e-mail.`)) return;
    setErro("");
    setOcupado(true);
    try {
      const r = await api.novoPaciente(nome, email);
      if (r.convite && r.convite !== "enviado")
        alert(`A ficha foi aberta, mas o convite não saiu: ${mensagem(new ErroApi(r.convite, 400))}`);
      abrirFicha(r.id);
    } catch (x) {
      setErro(mensagem(x));
      setOcupado(false);
    }
  }

  return (
    <section className="cartao">
      <h2>Novo paciente</h2>
      <form onSubmit={enviar}>
        <label>
          Nome
          <input required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label>
          E-mail (opcional)
          <input type="email" inputMode="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <p className="miudo">Com e-mail, o paciente recebe um convite para ver a própria ficha no app.</p>
        <Aviso>{erro}</Aviso>
        <button className="botao" disabled={ocupado}>
          {ocupado ? "Abrindo…" : "Abrir ficha"}
        </button>
      </form>
    </section>
  );
}

function quando(ts: number | null) {
  if (!ts) return "sem registros";
  const dias = Math.floor((Date.now() - ts) / 86400000);
  if (dias <= 0) return "atualizada hoje";
  if (dias === 1) return "atualizada ontem";
  if (dias < 30) return `atualizada há ${dias} dias`;
  return `atualizada em ${new Date(ts).toLocaleDateString("pt-BR")}`;
}

function LinhaFicha({ p, convite, aoMudar }: { p: Ficha; convite?: MeusPacientes["convites"][number]; aoMudar: () => void }) {
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [convidando, setConvidando] = useState(false);
  const [email, setEmail] = useState("");

  async function roda(f: () => Promise<unknown>, feito?: string) {
    setErro("");
    setOk("");
    try {
      await f();
      if (feito) setOk(feito);
      aoMudar();
    } catch (x) {
      setErro(mensagem(x));
    }
  }

  const detalhe = p.tem_conta ? (p.email ?? "") : convite ? `convite para ${convite.email}${convite.expirado ? " (expirou)" : ""}` : "sem conta no app";

  return (
    <div className="item" style={{ flexWrap: "wrap" }}>
      <button type="button" className="item-abrir" onClick={() => abrirFicha(p.id)}>
        <div className="iniciais">{iniciais(p.nome)}</div>
        <div className="meio">
          <div className="nome">{p.nome}</div>
          <div className="miudo">
            {detalhe} · {quando(p.atualizado)}
          </div>
        </div>
      </button>
      <div className="acoes" style={{ width: "100%", paddingLeft: 52 }}>
        {!p.tem_conta && !convite && !convidando && (
          <button type="button" className="link" style={{ padding: 0, fontSize: 14 }} onClick={() => setConvidando(true)}>
            Convidar por e-mail
          </button>
        )}
        {convite && (
          <>
            <button type="button" className="link" style={{ padding: 0, fontSize: 14 }} onClick={() => roda(() => api.reenviarConvite(convite.id), "Enviado de novo ✓")}>
              Mandar convite de novo
            </button>
            <button
              type="button"
              className="link cinza"
              style={{ padding: 0, fontSize: 13 }}
              onClick={() => confirm("Cancelar o convite?") && roda(() => api.cancelarConvite(convite.id))}
            >
              Cancelar convite
            </button>
          </>
        )}
        <button
          type="button"
          className="link cinza"
          style={{ padding: 0, fontSize: 13 }}
          onClick={() =>
            confirm(
              p.tem_conta
                ? `Tirar ${p.nome} da sua lista? Você deixa de ver a ficha.`
                : `Apagar a ficha de ${p.nome}? Tudo o que foi registrado nela será apagado.`,
            ) && roda(() => api.desvincularPaciente(p.id))
          }
        >
          {p.tem_conta ? "Remover" : "Apagar ficha"}
        </button>
        {ok && <span className="miudo">{ok}</span>}
      </div>
      {convidando && (
        <form
          style={{ width: "100%", paddingLeft: 52 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!confirm(`Quem aceitar o convite enviado para ${email.trim()} passa a ser dono da ficha de ${p.nome}. Confira o e-mail.`)) return;
            void roda(() => api.convidarParaFicha(p.id, email), "Convite enviado ✓").then(() => setConvidando(false));
          }}
        >
          <label>
            E-mail de {p.nome.split(" ")[0]}
            <input type="email" inputMode="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <div className="acoes">
            <button className="botao pequeno">Enviar convite</button>
            <button type="button" className="link cinza" onClick={() => setConvidando(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {erro && (
        <div style={{ width: "100%" }}>
          <Aviso>{erro}</Aviso>
        </div>
      )}
    </div>
  );
}
