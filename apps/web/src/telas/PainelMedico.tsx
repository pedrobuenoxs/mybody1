import { useCallback, useEffect, useState } from "react";
import { api, mensagem, type Eu, type MeusPacientes } from "../api";
import { Aviso, BotaoCopiar, compartilhar, iniciais } from "../componentes";

export function PainelMedico({ eu }: { eu: Eu }) {
  const [dados, setDados] = useState<MeusPacientes | null>(null);
  const [erroLista, setErroLista] = useState("");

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

  const textoDoCodigo = `Sou ${eu.nome}. Para me mostrar seus dados no MYBODY, crie sua conta com meu código ${eu.codigo}: ${location.origin}/criar-conta?medico=${eu.codigo}`;

  return (
    <>
      <section className="cartao">
        <h2>Seu código</h2>
        <div className="codigo">{eu.codigo}</div>
        <p className="miudo">O paciente digita este código no app e passa a aparecer na sua lista.</p>
        <div className="acoes">
          <button type="button" className="botao pequeno" onClick={() => compartilhar(textoDoCodigo)}>
            Enviar para um paciente
          </button>
          <BotaoCopiar texto={eu.codigo ?? ""} rotulo="Copiar código" />
        </div>
      </section>

      <ConvidarPaciente aoConvidar={carrega} />

      <section className="cartao">
        <h2>Meus pacientes{dados ? ` (${dados.pacientes.length})` : ""}</h2>
        <Aviso>{erroLista}</Aviso>
        {dados && dados.pacientes.length === 0 && <p className="miudo">Ninguém ainda. Convide pelo e-mail ou mande o seu código.</p>}
        <div className="lista">
          {dados?.pacientes.map((p) => (
            <Linha
              key={p.id}
              nome={p.nome}
              detalhe={p.email}
              acoes={[{ rotulo: "Remover", cinza: true, confirma: `Tirar ${p.nome} da sua lista?`, faz: () => api.desvincularPaciente(p.id) }]}
              aoMudar={carrega}
            />
          ))}
        </div>
      </section>

      {dados && dados.convites.length > 0 && (
        <section className="cartao">
          <h2>Convites enviados</h2>
          <p className="miudo">O paciente aparece na sua lista quando aceitar.</p>
          <div className="lista">
            {dados.convites.map((c) => (
              <Linha
                key={c.id}
                nome={c.nome}
                detalhe={c.email}
                selo={c.expirado ? "expirou" : "aguardando"}
                acoes={[
                  { rotulo: "Mandar de novo", faz: () => api.reenviarConvite(c.id), feito: "Enviado de novo ✓" },
                  { rotulo: "Cancelar", cinza: true, confirma: `Cancelar o convite para ${c.nome}?`, faz: () => api.cancelarConvite(c.id) },
                ]}
                aoMudar={carrega}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function ConvidarPaciente({ aoConvidar }: { aoConvidar: () => void }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [enviado, setEnviado] = useState("");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviado("");
    setOcupado(true);
    try {
      await api.convidarPaciente(nome, email);
      setEnviado(email.trim());
      setNome("");
      setEmail("");
      aoConvidar();
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="cartao">
      <h2>Convidar paciente</h2>
      <p className="miudo">O convite vai para o e-mail do paciente. Ele aceita por lá, e você passa a vê-lo aqui.</p>
      <Aviso tipo="ok">{enviado && `Convite enviado para ${enviado}.`}</Aviso>
      <form onSubmit={enviar}>
        <label>
          Nome do paciente
          <input required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label>
          E-mail do paciente
          <input type="email" inputMode="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <Aviso>{erro}</Aviso>
        <button className="botao" disabled={ocupado}>
          {ocupado ? "Enviando…" : "Enviar convite"}
        </button>
      </form>
    </section>
  );
}

type Acao = { rotulo: string; faz: () => Promise<unknown>; cinza?: boolean; confirma?: string; feito?: string };

function Linha({ nome, detalhe, selo, acoes, aoMudar }: { nome: string; detalhe: string; selo?: string; acoes: Acao[]; aoMudar: () => void }) {
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState("");

  async function roda(a: Acao) {
    if (a.confirma && !confirm(a.confirma)) return;
    setErro("");
    try {
      await a.faz();
      if (a.feito) setFeito(a.feito);
      aoMudar();
    } catch (x) {
      setErro(mensagem(x));
    }
  }

  return (
    <div className="item" style={{ flexWrap: "wrap" }}>
      <div className="iniciais">{iniciais(nome)}</div>
      <div className="meio">
        <div className="nome">{nome}</div>
        <div className="miudo">{detalhe}</div>
      </div>
      {selo && <span className="selo pendente">{selo}</span>}
      <div className="acoes" style={{ width: "100%", paddingLeft: 52 }}>
        {acoes.map((a) => (
          <button
            key={a.rotulo}
            type="button"
            className={a.cinza ? "link cinza" : "link"}
            style={{ padding: 0, fontSize: a.cinza ? 13 : 14 }}
            onClick={() => roda(a)}
          >
            {a.rotulo}
          </button>
        ))}
        {feito && <span className="miudo">{feito}</span>}
      </div>
      {erro && (
        <div style={{ width: "100%" }}>
          <Aviso>{erro}</Aviso>
        </div>
      )}
    </div>
  );
}
