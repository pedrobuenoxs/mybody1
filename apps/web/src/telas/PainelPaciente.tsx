import { useCallback, useEffect, useState } from "react";
import { abrirFicha, api, mensagem, type MeusMedicos } from "../api";
import { Aviso, iniciais, useMedicoDoCodigo } from "../componentes";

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
