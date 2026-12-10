/* Exames: o renderExames do app antigo (linhas 5706-5751, com os remendos
   da ponte: anexo no servidor). Lista em mybody_exams_v1, mais novo
   primeiro; cada exame no formato do antigo:
     {nome, resultado, laudo, data:"dd/mm/aaaa", ts, f:1, fn}  (f e fn so com anexo)
   O medico adiciona e remove; o paciente so ve a lista e abre os anexos.
   O anexo vai para o servidor ANTES do exame entrar na lista (como no
   antigo); se nao der, o exame entra sem o anexo e a tela avisa. */

import { useRef, useState } from "react";
import { Aviso } from "../../componentes";
import { abreArquivo, confereAnexo, guardaArquivo, type ResultadoEnvio } from "../arquivos";
import { useFicha } from "../FichaContexto";
import { hojeBR, leExames, type Exame } from "../chaves";
import "./ficha-dados.css";

const FALHA_ENVIO: Record<Exclude<ResultadoEnvio, "ok">, string> = {
  tipo: "Só dá para anexar PDF ou foto (JPG, PNG, HEIC). O exame foi salvo sem o anexo.",
  grande: "Arquivo grande demais para guardar. O exame foi salvo sem o anexo.",
  sessao: "Sua sessão expirou. O exame foi salvo sem o anexo; entre de novo para anexar.",
  existe: "Não consegui guardar o arquivo; o exame foi salvo sem o anexo.",
  erro: "Não consegui guardar o arquivo; o exame foi salvo sem o anexo.",
};

export function Exames() {
  const { id, dados, papel, grava } = useFicha();
  const exames = leExames(dados["mybody_exams_v1"]);
  /* depois de esperar o envio do arquivo, grava sobre a lista mais nova */
  const ultimos = useRef(dados);
  ultimos.current = dados;
  const [aviso, setAviso] = useState("");
  const [abrindo, setAbrindo] = useState<number | null>(null);
  const medico = papel === "medico";

  const ordem = exames
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (b.e.ts || 0) - (a.e.ts || 0));

  async function abre(e: Exame) {
    setAviso("");
    setAbrindo(e.ts);
    const ok = await abreArquivo(id, "exam_" + e.ts);
    setAbrindo(null);
    if (!ok) setAviso("Não consegui abrir o arquivo. Confira a internet e tente de novo.");
  }

  function remove(i: number) {
    const e = leExames(ultimos.current["mybody_exams_v1"])[i];
    if (!e || !confirm(`Remover o exame "${e.nome}"${e.f ? " e o arquivo anexado" : ""}?`)) return;
    /* o servidor apaga o anexo quando o exame sai da lista salva */
    grava("mybody_exams_v1", leExames(ultimos.current["mybody_exams_v1"]).filter((_, j) => j !== i));
  }

  async function adiciona(ent: Exame, arquivo: File | null): Promise<void> {
    setAviso("");
    if (arquivo) {
      const r = await guardaArquivo(id, "exam_" + ent.ts, arquivo);
      if (r === "ok") {
        ent.f = 1;
        ent.fn = arquivo.name;
      } else setAviso(FALHA_ENVIO[r]);
    }
    grava("mybody_exams_v1", [...leExames(ultimos.current["mybody_exams_v1"]), ent]);
    try {
      window.scrollTo(0, 0);
    } catch {
      /* sem rolagem: tudo bem */
    }
  }

  return (
    <div className="fd">
      <div className="fd-cabeca">
        <h2>Exames</h2>
      </div>
      <Aviso tipo="info">{aviso}</Aviso>
      {medico && <NovoExame aoSalvar={adiciona} />}
      <section className="cartao fd-sec">
        {/* paciente: a lista e o unico cartao, o titulo so repetiria "Exames" */}
        {medico && <h2>Exames registrados</h2>}
        <div className="lista">
          {ordem.length ? (
            ordem.map(({ e, i }) => (
              <div key={`${e.ts}-${i}`} className="item fd-exame">
                <div className="meio">
                  <div className="fd-texto nome">
                    {e.nome}
                    {e.resultado ? " — " + e.resultado : ""}
                  </div>
                  <div className="miudo fd-quebra">
                    {e.data || ""}
                    {e.laudo ? " · " + e.laudo.slice(0, 140) : ""}
                  </div>
                  {e.f ? (
                    <button type="button" className="fd-anexo" disabled={abrindo === e.ts} onClick={() => abre(e)}>
                      {abrindo === e.ts ? "Abrindo…" : "Abrir arquivo anexado" + (e.fn ? ` (${e.fn})` : "")}
                    </button>
                  ) : null}
                </div>
                {medico && (
                  <button type="button" className="fd-del" aria-label="Remover" onClick={() => remove(i)}>
                    ×
                  </button>
                )}
              </div>
            ))
          ) : (
            <div className="item">
              <span className="miudo">{medico ? "Nenhum exame adicionado ainda." : "Seu médico ainda não registrou exames."}</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function NovoExame({ aoSalvar }: { aoSalvar: (e: Exame, f: File | null) => Promise<void> }) {
  const [nome, setNome] = useState("");
  const [data, setData] = useState("");
  const [resultado, setResultado] = useState("");
  const [laudo, setLaudo] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erroArquivo, setErroArquivo] = useState("");
  const [faltaNome, setFaltaNome] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const campoArquivo = useRef<HTMLInputElement>(null);

  function escolhe(f: File | undefined) {
    setErroArquivo("");
    setArquivo(null);
    if (!f) return;
    const c = confereAnexo(f);
    if (c === "tipo") setErroArquivo("Só dá para anexar PDF ou foto (JPG, PNG, HEIC).");
    else if (c === "grande") setErroArquivo("Arquivo muito grande — o limite é 15 MB.");
    else setArquivo(f);
    if (c !== "ok" && campoArquivo.current) campoArquivo.current.value = "";
  }

  async function salva() {
    const n = nome.trim();
    if (!n) {
      setFaltaNome(true);
      document.getElementById("fd-exame-nome")?.focus();
      return;
    }
    setFaltaNome(false);
    /* sem data: hoje (como o antigo) */
    let ds: string;
    if (data) {
      const p = data.split("-");
      ds = p[2] + "/" + p[1] + "/" + p[0];
    } else ds = hojeBR();
    const ent: Exame = { nome: n, resultado: resultado.trim(), laudo: laudo.trim(), data: ds, ts: Date.now() };
    setEnviando(true);
    await aoSalvar(ent, arquivo);
    setEnviando(false);
    setNome("");
    setData("");
    setResultado("");
    setLaudo("");
    setArquivo(null);
    if (campoArquivo.current) campoArquivo.current.value = "";
  }

  return (
    <section className="cartao fd-sec">
      <h2>Adicionar exame</h2>
      <label>
        Nome do exame
        <input id="fd-exame-nome" className={faltaNome ? "fd-miss" : undefined} placeholder="ex.: Hemograma" value={nome} onChange={(e) => { setNome(e.target.value); setFaltaNome(false); }} />
      </label>
      <div className="fd-dois">
        <label>
          Data do exame
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <label>
          Resultado (resumo)
          <input placeholder="ex.: 1,2 mg/dL ou Normal" value={resultado} onChange={(e) => setResultado(e.target.value)} />
        </label>
      </div>
      <label>
        Laudo (digite ou cole)
        <textarea rows={3} placeholder="Texto do laudo, observações do médico..." value={laudo} onChange={(e) => setLaudo(e.target.value)} />
      </label>

      <div className="fd-campo">
        <span className="fd-rotulo">Anexar arquivo (PDF ou foto do exame)</span>
        <input ref={campoArquivo} id="fd-exame-arquivo" className="fd-escondido" type="file" accept="application/pdf,image/*" onChange={(e) => escolhe(e.target.files?.[0])} />
        {arquivo ? (
          <div className="fd-arquivo">
            <span className="fd-texto">{arquivo.name}</span>
            <button type="button" className="link cinza" onClick={() => escolhe(undefined)}>
              Tirar
            </button>
          </div>
        ) : (
          <label htmlFor="fd-exame-arquivo" className="botao claro pequeno fd-anexar">
            Anexar PDF ou foto
          </label>
        )}
        {erroArquivo && <span className="fd-erro">{erroArquivo}</span>}
      </div>

      <button type="button" className="botao" disabled={enviando} onClick={salva}>
        {enviando ? (arquivo ? "Enviando o arquivo…" : "Salvando…") : "Salvar exame"}
      </button>
    </section>
  );
}
