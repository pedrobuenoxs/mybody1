import { useCallback, useEffect, useState } from "react";
import { api, mensagem, type MeuMedico } from "../api";
import { Aviso, iniciais, useMedicoDoCodigo } from "../componentes";

export function PainelPaciente({ avisoInicial }: { avisoInicial?: string }) {
  const [medicos, setMedicos] = useState<MeuMedico[] | null>(null);
  const [erro, setErro] = useState(avisoInicial ?? "");

  const carrega = useCallback(() => {
    api
      .meusMedicos()
      .then(setMedicos)
      .catch((x) => setErro(mensagem(x)));
  }, []);
  useEffect(carrega, [carrega]);

  const pedidos = medicos?.filter((m) => m.status === "pendente") ?? [];
  const ativos = medicos?.filter((m) => m.status === "ativo") ?? [];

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

      {pedidos.map((m) => (
        <section className="cartao" key={m.id}>
          <h2>{m.nome} quer acompanhar você</h2>
          <p className="miudo">Se aceitar, {m.nome} passa a ver seus dados no MYBODY e a registrar seus exames, remédios e consultas.</p>
          <div className="acoes">
            <button type="button" className="botao pequeno" onClick={() => age(() => api.aceitarMedico(m.id))}>
              Aceitar
            </button>
            <button type="button" className="botao claro pequeno" onClick={() => age(() => api.desvincularMedico(m.id))}>
              Recusar
            </button>
          </div>
        </section>
      ))}

      <section className="cartao">
        <h2>Seu corpo</h2>
        <p className="miudo">Seu avatar, seus exames e o acompanhamento dos seus médicos vão aparecer aqui.</p>
      </section>

      <section className="cartao">
        <h2>Meus médicos</h2>
        {medicos && ativos.length === 0 && <p className="miudo">Nenhum ainda. Peça o código ao seu médico e adicione abaixo.</p>}
        <div className="lista">
          {ativos.map((m) => (
            <div className="item" key={m.id}>
              <div className="iniciais">{iniciais(m.nome)}</div>
              <div className="meio">
                <div className="nome">{m.nome}</div>
                <div className="miudo">vê seus dados</div>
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
        <AdicionarMedico aoAdicionar={carrega} />
      </section>
    </>
  );
}

function AdicionarMedico({ aoAdicionar }: { aoAdicionar: () => void }) {
  const [codigo, setCodigo] = useState("");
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
        <input autoCapitalize="characters" autoComplete="off" placeholder="ex.: K7M2QX" maxLength={8} value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
        {medico.achou === true && <span style={{ color: "var(--ok)" }}>✓ {medico.nome}</span>}
        {medico.achou === false && <span style={{ color: "var(--err)" }}>Código não encontrado</span>}
      </label>
      <Aviso>{erro}</Aviso>
      <Aviso tipo="ok">{ok}</Aviso>
      {medico.achou && (
        <button className="botao">Compartilhar meus dados com {medico.nome}</button>
      )}
    </form>
  );
}
