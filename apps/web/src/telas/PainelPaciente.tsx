import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { abrirFicha, api, dadosDoAvatar, mensagem, type DadosDoAvatar, type MeusMedicos } from "../api";
import { Aviso, iniciais, useMedicoDoCodigo } from "../componentes";

/* o 3D (three.js) so e baixado quando este cartao aparece */
const Avatar3D = lazy(() => import("../avatar/Avatar3D"));

export function PainelPaciente({ codigoInicial, ficha }: { codigoInicial: string; ficha: string | null }) {
  const [dados, setDados] = useState<MeusMedicos | null>(null);
  const [erro, setErro] = useState("");

  const carrega = useCallback(() => {
    api
      .meusMedicos()
      .then(setDados)
      .catch((x) => setErro(mensagem(x)));
  }, []);
  useEffect(carrega, [carrega]);

  async function age(f: () => Promise<unknown>) {
    setErro("");
    try {
      await f();
      carrega();
    } catch (x) {
      setErro(mensagem(x));
    }
  }

  return (
    <>
      <Aviso>{erro}</Aviso>

      {dados?.convites.map((c) => (
        <section className="cartao" key={c.id}>
          <h2>{c.medico} quer acompanhar você</h2>
          <p className="miudo">Se aceitar, {c.medico} passa a ver seus dados no MYBODY e a registrar seus exames, remédios e consultas.</p>
          <div className="acoes">
            <button type="button" className="botao pequeno" onClick={() => age(() => api.aceitarConvite(c.id))}>
              Aceitar
            </button>
            <button type="button" className="botao claro pequeno" onClick={() => age(() => api.recusarConvite(c.id))}>
              Recusar
            </button>
          </div>
        </section>
      ))}

      <section className="cartao">
        <h2>Seu corpo</h2>
        {ficha && <SeuCorpo ficha={ficha} />}
        <p className="miudo">Seu avatar, seus exames e o que os seus médicos registram.</p>
        {ficha && (
          <button type="button" className="botao" onClick={() => abrirFicha(ficha)}>
            Abrir minha ficha
          </button>
        )}
      </section>

      <section className="cartao">
        <h2>Meus médicos</h2>
        {dados && dados.medicos.length === 0 && <p className="miudo">Nenhum ainda. Peça o código ao seu médico e adicione abaixo.</p>}
        <div className="lista">
          {dados?.medicos.map((m) => (
            <div className="item" key={m.id}>
              <div className="iniciais">{iniciais(m.nome)}</div>
              <div className="meio">
                <div className="nome">{m.nome}</div>
                <div className="miudo">vê sua ficha e registra exames, remédios e consultas</div>
              </div>
              <button
                type="button"
                className="link cinza"
                style={{ fontSize: 13 }}
                onClick={() => confirm(`Parar de compartilhar seus dados com ${m.nome}?`) && age(() => api.desvincularMedico(m.id))}
              >
                Remover
              </button>
            </div>
          ))}
        </div>
        <AdicionarMedico codigoInicial={codigoInicial} aoAdicionar={carrega} />
      </section>
    </>
  );
}

function AdicionarMedico({ codigoInicial, aoAdicionar }: { codigoInicial: string; aoAdicionar: () => void }) {
  const [codigo, setCodigo] = useState(codigoInicial.toUpperCase());
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const medico = useMedicoDoCodigo(codigo);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setOk("");
    try {
      const m = await api.vincularMedico(codigo);
      setOk(`${m.nome} agora acompanha você.`);
      setCodigo("");
      aoAdicionar();
    } catch (x) {
      setErro(mensagem(x));
    }
  }

  return (
    <form onSubmit={enviar}>
      <label>
        Adicionar médico pelo código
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
      <Aviso>{erro}</Aviso>
      <Aviso tipo="ok">{ok}</Aviso>
      {medico.achou && <button className="botao">Compartilhar meus dados com {medico.nome}</button>}
    </form>
  );
}

/* o avatar 3D da ficha, com as cores dos sistemas ja gravadas nela */
function SeuCorpo({ ficha }: { ficha: string }) {
  const [dados, setDados] = useState<DadosDoAvatar | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let vivo = true;
    api
      .ficha(ficha)
      .then((f) => vivo && setDados(dadosDoAvatar(f)))
      .catch((x) => vivo && setErro(mensagem(x)));
    return () => {
      vivo = false;
    };
  }, [ficha]);

  if (erro) return <Aviso>{erro}</Aviso>;
  if (!dados) return <div className="palco vazio" />;
  if (!dados.perfil)
    return (
      <div className="palco vazio">
        <p>Seu avatar aparece aqui depois do cadastro: sexo, data de nascimento, peso e altura. Abra sua ficha e toque em <b>Meus dados</b> para preencher.</p>
      </div>
    );
  return (
    <SemQuebrar>
      <Suspense fallback={<div className="palco vazio"><p>Carregando seu corpo…</p></div>}>
        <Avatar3D dados={dados} />
      </Suspense>
    </SemQuebrar>
  );
}

/* se o 3D falhar (sem WebGL, arquivo nao veio), o resto da tela continua */
class SemQuebrar extends Component<{ children: ReactNode }, { falhou: boolean }> {
  state = { falhou: false };
  static getDerivedStateFromError() {
    return { falhou: true };
  }
  render() {
    if (this.state.falhou)
      return (
        <div className="palco vazio">
          <p>Não consegui mostrar o avatar neste aparelho. Sua ficha continua disponível abaixo.</p>
        </div>
      );
    return this.props.children;
  }
}
