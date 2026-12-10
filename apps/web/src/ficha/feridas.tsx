/* Feridas e dor presas no corpo, na aba Corpo (porte de legacy/index.html:
   botao #fbAbrir e modo "Marcar agora" 6928 / 7894, renderListaFeridas 7487,
   renderFerida 7527, renderDor 7722).

   Medico: marca no corpo, lanca avaliacoes (com foto), corrige nome,
   regiao, etiologia e inicio, fecha / reabre e apaga.
   Paciente: so le (marcas, lista, avaliacoes, fotos, textos). O servidor
   tambem ignora o que o paciente gravar nestas chaves.

   Toda regra e todo texto clinico vem de @mybody/clinical. */

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DOR_CAMPOS,
  DOR_CARATER,
  DOR_FONTE,
  DOR_NOTAS,
  DOR_PADRAO,
  DOR_TEXTO_NEURO,
  FER_CAMPOS,
  FER_ETIO,
  FER_EXSUD,
  FER_FONTE,
  FER_NOTAS,
  FER_PUSH_ROT,
  FER_TECIDO,
  dorCarNome,
  dorDelta,
  dorFaixa,
  dorNeuro,
  dorPadNome,
  dorTextoDelta,
  dorValida,
  etioNome,
  ferArea,
  ferCor,
  ferDias,
  ferPush,
  ferReducao,
  ferRegs,
  ferSheehan,
  ferTextoArea,
  ferTextoReducao,
  ferTextoSheehan,
  ferUltimo,
  ferValida,
  numBR,
  numCampo,
} from "@mybody/clinical";
import type { PeleProps } from "./feridas-pele";
import { useFicha } from "./FichaContexto";
import { comPaciente, lePerfil } from "./chaves";
import { Grafico } from "./corpo-desenhos";
import {
  CHAVE_ACHADOS,
  CHAVE_FOTOS,
  FOTO_TETO,
  alturaReal,
  dataBR,
  dataCurta,
  fotoKb,
  fotosBytes,
  hojeIso,
  leAchados,
  leFotos,
  novoAchado,
  raioDaMarca,
  reduzirFoto,
  type Achado,
  type Achados,
  type Fotos,
  type Registro,
} from "./feridas-dados";
import "./telas/ficha-feridas.css";

type Tipo = "ferida" | "dor";
type Vista = null | { lista: true } | { id: string };

/** Tudo das feridas para a aba Corpo: as props da pele para o Avatar3D, o
 *  botao, o aviso do modo de marcar e as folhas. `fechaSistema` fecha a
 *  folha do sistema quando uma folha de ferida abre (uma de cada vez). */
export function useFeridas({ temCorpo, fechaSistema }: { temCorpo: boolean; fechaSistema: () => void }) {
  const { papel, dados, grava } = useFicha();
  const medico = papel === "medico";
  const tAchados = dados[CHAVE_ACHADOS];
  const tFotos = dados[CHAVE_FOTOS];
  const achados = useMemo(() => leAchados(tAchados), [tAchados]);
  const fotos = useMemo(() => leFotos(tFotos), [tFotos]);
  const altura = alturaReal(lePerfil(dados["mybody_profile"])?.altura);

  const [vista, setVista] = useState<Vista>(null);
  const [marcando, setMarcando] = useState<Tipo | null>(null);
  const [erroMarcar, setErroMarcar] = useState("");

  /* muda uma copia e grava a chave inteira, como o legado (saveAchados) */
  const muda = (fn: (itens: Achado[]) => Achado[] | void) => {
    const c = JSON.parse(JSON.stringify(achados)) as Achados;
    const r = fn(c.itens);
    if (r) c.itens = r;
    grava(CHAVE_ACHADOS, c);
  };
  const gravaFotos = (f: Fotos) => grava(CHAVE_FOTOS, f);

  const abre = (v: Vista) => {
    setVista(v);
    if (v) fechaSistema();
  };
  const entraMarcar = (t: Tipo) => {
    setVista(null);
    fechaSistema();
    setErroMarcar("");
    setMarcando(t);
  };

  /* Esc fecha a folha ou sai do modo de marcar */
  useEffect(() => {
    if (!vista && !marcando) return;
    const f = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setVista(null);
      setMarcando(null);
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [vista, marcando]);

  /* o legado so desenhava as feridas (achadosDe('ferida')); aqui a dor
     tambem aparece, com o raio pela intensidade que o legado ja previa */
  const pele: PeleProps = {
    marcas: achados.itens
      .filter((a) => Array.isArray(a.uv) && a.uv.length === 2)
      .map((a) => ({ id: a.id, uv: a.uv, cor: ferCor(a), raio: raioDaMarca(a, ferUltimo(a), altura) })),
    marcando: medico && !!marcando,
    aoMarcar: (uv, p) => {
      if (!medico || !marcando) return;
      const a = novoAchado(marcando, uv, p);
      muda((itens) => void itens.push(a));
      setMarcando(null);
      abre({ id: a.id });
    },
    aoErrar: (semMalha) =>
      setErroMarcar(semMalha ? "Não consegui ler a malha do corpo. Saia e entre de novo no avatar." : "Fora do corpo — toque sobre a pele"),
    aoTocar: (id) => abre({ id }),
    aoNada: () => setVista(null),
  };

  const abertos = achados.itens.filter((a) => !a.fechado).length;
  const botao = (
    <button
      type="button"
      className="fer-botao"
      aria-label="Feridas e dor"
      onClick={() => {
        setMarcando(null);
        abre({ lista: true });
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3c2.5 3 4.5 5 4.5 8a4.5 4.5 0 0 1-9 0c0-3 2-5 4.5-8z" />
      </svg>
      <b className="fer-rot">Feridas e dor</b>
      {abertos > 0 && <span>{abertos}</span>}
    </button>
  );

  const aviso = medico && marcando && (
    <div className="fer-marcar" role="status">
      {erroMarcar || (marcando === "dor" ? "Toque onde dói" : "Toque na pele, onde está a ferida")}
      <button type="button" onClick={() => setMarcando(null)}>
        cancelar
      </button>
    </div>
  );

  const aberto = vista && "id" in vista ? achados.itens.find((a) => a.id === vista.id) : undefined;
  const fecha = () => setVista(null);
  const lista = () => abre({ lista: true });
  let folha: ReactNode = null;
  if (vista && "lista" in vista)
    folha = <FolhaLista achados={achados} medico={medico} temCorpo={temCorpo} abre={(id) => abre({ id })} marca={entraMarcar} fecha={fecha} />;
  else if (vista && aberto) {
    const comum = { a: aberto, medico, muda, fecha, lista };
    folha =
      aberto.tipo === "dor" ? (
        <FolhaDor key={aberto.id} {...comum} />
      ) : (
        <FolhaFerida key={aberto.id} {...comum} fotos={fotos} gravaFotos={gravaFotos} />
      );
  } else if (vista) folha = <FolhaLista achados={achados} medico={medico} temCorpo={temCorpo} abre={(id) => abre({ id })} marca={entraMarcar} fecha={fecha} />;

  return { pele, botao, aviso, folha, fecha };
}

/* ---- a lista (legado renderListaFeridas) ---------------------------------- */
function FolhaLista({
  achados,
  medico,
  temCorpo,
  abre,
  marca,
  fecha,
}: {
  achados: Achados;
  medico: boolean;
  temCorpo: boolean;
  abre: (id: string) => void;
  marca: (t: Tipo) => void;
  fecha: () => void;
}) {
  /* abertos primeiro; depois o mais recente pelo primeiro registro (como o legado) */
  const lst = achados.itens
    .slice()
    .sort((x, y) => (x.fechado ? 1 : 0) - (y.fechado ? 1 : 0) || ((y.registros[0] || {}).ts || 0) - ((x.registros[0] || {}).ts || 0));
  return (
    <div className="corpo-folha fer-folha" role="dialog" aria-label="Feridas e dor">
      <div className="grab" />
      <div className="shead">
        <div>
          <div className="fr">Feridas e dor</div>
          <div className="tech">Acompanhadas no tempo</div>
        </div>
        <button type="button" className="sclose" onClick={fecha} aria-label="Fechar">
          ×
        </button>
      </div>
      {lst.length ? (
        <div className="flista">
          {lst.map((a) => {
            const u = ferUltimo(a);
            let dir: ReactNode, val: ReactNode;
            if (a.tipo === "dor") {
              const n = u ? u.nrs : null;
              dir = (
                <>
                  {(u && u.carater && u.carater.length ? dorCarNome(u.carater[0]) : "Dor") + " · desde " + dataBR(a.inicio)}
                  {a.fechado && <> · <b className="fer-ok">resolvida</b></>}
                </>
              );
              val = n != null ? (<><b>{n}/10</b>{dorFaixa(n)}</>) : "sem registro";
            } else {
              const ar = u ? ferArea(u) : null, p = u ? ferPush(u) : null;
              dir = (
                <>
                  {etioNome(a.etiologia) + " · desde " + dataBR(a.inicio)}
                  {a.fechado && <> · <b className="fer-ok">cicatrizada</b></>}
                </>
              );
              val = ar != null ? (<><b>{numBR(ar, 1)} cm²</b>{p != null ? "PUSH " + p : ""}</>) : "sem medição";
            }
            return (
              <button type="button" className="fcard" key={a.id} onClick={() => abre(a.id)}>
                <span className="fpt" style={{ background: ferCor(a) }} />
                <span>
                  <span className="fnm">
                    {a.titulo || a.regiao}
                    <span className="ftipo">{a.tipo === "dor" ? "dor" : "ferida"}</span>
                  </span>
                  <span className="fsub">{dir}</span>
                </span>
                <span className="fval">{val}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="note">Nada marcado no corpo ainda.</p>
      )}
      {medico && temCorpo && (
        <>
          <div className="seclab">Marcar agora</div>
          <p className="note">
            Escolha o que vai marcar e depois toque no ponto do corpo. O ponto fica preso à anatomia: ele continua no mesmo lugar se o paciente mudar de peso ou
            de faixa etária.
          </p>
          <div className="sform">
            <button type="button" className="sbtn cheio" onClick={() => marca("ferida")}>
              Ferida
            </button>
            <button type="button" className="sbtn cheio" onClick={() => marca("dor")}>
              Dor
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ---- pecas comuns ------------------------------------------------------- */
type PropsAchado = {
  a: Achado;
  medico: boolean;
  muda: (fn: (itens: Achado[]) => Achado[] | void) => void;
  fecha: () => void;
  lista: () => void;
};

function Cabeca({ a, fecha, rotulo }: { a: Achado; fecha: () => void; rotulo: string }) {
  const dias = ferDias(a);
  const fim = a.fechado ? " · " + (a.tipo === "dor" ? "resolvida" : "cicatrizada") + " em " + dataBR(a.fechado) : "";
  return (
    <div className="shead">
      <div className="shead-nome">
        <span className="fpt grande" style={{ background: ferCor(a) }} />
        <div>
          <div className="fr">{a.titulo || a.regiao}</div>
          <div className="tech">
            {rotulo}
            {a.regiao}
            {dias != null && isFinite(dias) ? " · " + dias + " dia" + (dias === 1 ? "" : "s") : ""}
            {fim}
          </div>
        </div>
      </div>
      <button type="button" className="sclose" onClick={fecha} aria-label="Fechar">
        ×
      </button>
    </div>
  );
}

/* uma escolha entre botoes (legado .fseg) */
function Seg<T extends string | number>({
  rot,
  opcoes,
  valor,
  escolhe,
  col,
  classe = "",
}: {
  rot: string;
  opcoes: ReadonlyArray<readonly [T, string]>;
  valor: (v: T) => boolean;
  escolhe: (v: T) => void;
  col?: boolean;
  classe?: string;
}) {
  return (
    <div className="fisop">
      <span className="fisop-rot">{rot}</span>
      <div className={`fseg${col ? " col" : ""} ${classe}`} role="group" aria-label={rot}>
        {opcoes.map(([v, t]) => (
          <button type="button" key={String(v)} className={valor(v) ? "on" : ""} aria-pressed={valor(v)} onClick={() => escolhe(v)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

function Texto({ id, rot, valor, muda, ph, modo }: { id: string; rot: string; valor: string; muda: (v: string) => void; ph?: string; modo?: "decimal" | "numeric" }) {
  return (
    <div className="fisop">
      <label className="fisop-rot" htmlFor={id}>
        {rot}
      </label>
      <input id={id} type="text" inputMode={modo} autoComplete="off" placeholder={ph} value={valor} onChange={(e) => muda(e.target.value)} />
    </div>
  );
}

/* nome, regiao, (etiologia,) inicio; fechar / reabrir; apagar (legado rodape) */
function Rodape({ a, muda, lista, fotos, gravaFotos }: PropsAchado & { fotos?: Fotos; gravaFotos?: (f: Fotos) => void }) {
  const [tit, setTit] = useState(a.titulo || "");
  const [reg, setReg] = useState(a.regiao || "");
  const ferida = a.tipo !== "dor";
  /* legado salvaCabecalho: nome aparado; regiao vazia mantem a anterior; inicio vazio mantem */
  const salva = (m: Partial<Pick<Achado, "titulo" | "regiao" | "etiologia" | "inicio">>) =>
    muda((itens) => {
      const x = itens.find((i) => i.id === a.id);
      if (!x) return;
      if (m.titulo != null) x.titulo = m.titulo.trim();
      if (m.regiao != null) x.regiao = m.regiao.trim() || x.regiao;
      if (m.etiologia != null) x.etiologia = m.etiologia;
      if (m.inicio != null) x.inicio = m.inicio || x.inicio;
    });
  const alterna = () =>
    muda((itens) => {
      const x = itens.find((i) => i.id === a.id);
      if (x) x.fechado = x.fechado ? null : hojeIso();
    });
  const apaga = () => {
    if (!window.confirm(ferida ? "Apagar esta ferida e todas as avaliações dela?" : "Apagar esta dor e todos os registros dela?")) return;
    if (fotos && gravaFotos) {
      const f = { ...fotos };
      let tirou = false;
      for (const r of a.registros || [])
        if (r.foto && f[r.foto]) {
          delete f[r.foto];
          tirou = true;
        }
      if (tirou) gravaFotos(f);
    }
    muda((itens) => itens.filter((x) => x.id !== a.id));
    lista();
  };
  return (
    <>
      <div className="seclab">{ferida ? "A ferida" : "A dor"}</div>
      <div className="fisop">
        <label className="fisop-rot" htmlFor="fa_tit">Nome</label>
        <input id="fa_tit" value={tit} onChange={(e) => setTit(e.target.value)} onBlur={() => tit.trim() !== (a.titulo || "") && salva({ titulo: tit })} />
      </div>
      <div className="fisop">
        <label className="fisop-rot" htmlFor="fa_reg">Região</label>
        <input
          id="fa_reg"
          value={reg}
          onChange={(e) => setReg(e.target.value)}
          onBlur={() => {
            if (!reg.trim()) setReg(a.regiao);
            else if (reg.trim() !== a.regiao) salva({ regiao: reg });
          }}
        />
      </div>
      {ferida && (
        <Seg rot="Etiologia" opcoes={FER_ETIO} valor={(v) => a.etiologia === v} escolhe={(v) => a.etiologia !== v && salva({ etiologia: v })} />
      )}
      <div className="fisop">
        <label className="fisop-rot" htmlFor="fa_ini">Início</label>
        <input id="fa_ini" type="date" value={a.inicio || ""} onChange={(e) => e.target.value && salva({ inicio: e.target.value })} />
      </div>
      <div className="sform">
        <button type="button" className="sbtn cheio" onClick={alterna}>
          {a.fechado ? "Reabrir" : ferida ? "Marcar como cicatrizada" : "Marcar como resolvida"}
        </button>
        <button type="button" className="sbtn fer-apagar" onClick={apaga}>
          Apagar
        </button>
      </div>
    </>
  );
}

function Voltar({ lista, rot }: { lista: () => void; rot: string }) {
  return (
    <div className="sform">
      <button type="button" className="sbtn fer-voltar" onClick={lista}>
        {rot}
      </button>
    </div>
  );
}

/* ---- a ferida (legado renderFerida) ------------------------------------------ */
function FolhaFerida(p: PropsAchado & { fotos: Fotos; gravaFotos: (f: Fotos) => void }) {
  const { a, medico, muda, fecha, lista, fotos, gravaFotos } = p;
  const regs = ferRegs(a), u = ferUltimo(a);
  const ar = u ? ferArea(u) : null, push = u ? ferPush(u) : null;
  const R = ferReducao(a), S = ferSheehan(a);
  const [grande, setGrande] = useState<string | null>(null);

  const serie = regs.filter((r) => ferArea(r) != null).map((r) => ({ v: Math.round(ferArea(r)! * 10) / 10, date: dataCurta(r.ts) }));

  const apagaReg = (ts: number) => {
    const alvo = (a.registros || []).find((r) => (r.ts || 0) === ts);
    if (alvo && alvo.foto && fotos[alvo.foto]) {
      const f = { ...fotos };
      delete f[alvo.foto];
      gravaFotos(f);
    }
    muda((itens) => {
      const x = itens.find((i) => i.id === a.id);
      if (x) x.registros = (x.registros || []).filter((r) => (r.ts || 0) !== ts);
    });
  };

  return (
    <div className="corpo-folha fer-folha" role="dialog" aria-label={a.titulo || a.regiao}>
      <div className="grab" />
      <Cabeca a={a} fecha={fecha} rotulo="" />
      {u ? (
        <div className="fispanel">
          <div className="fisbig">
            <span className="v">{numBR(ar, 1)}</span>
            <span className="u">cm² · {dataCurta(u.ts)}</span>
          </div>
          <div className="fistags">
            {push != null && (
              <span className="fistag">
                <b>PUSH {push}</b>
                <span>{FER_PUSH_ROT}</span>
              </span>
            )}
            <span className="fistag">
              <b>{(u.tecido != null && FER_TECIDO[u.tecido]) || "—"}</b>
              <span>leito</span>
            </span>
            <span className="fistag">
              <b>Exsudato {((u.exsudato != null && FER_EXSUD[u.exsudato]) || "—").toLowerCase()}</b>
            </span>
            {u.infec && (
              <span className="fistag fer-infec">
                <b>Sinais de infecção</b>
              </span>
            )}
          </div>
          {R && regs.length > 1 && <div className="fisrisk">{ferTextoReducao(R)}</div>}
          {S && <div className="fisrisk">{ferTextoSheehan(S)}</div>}
        </div>
      ) : (
        <p className="note">{medico ? "Sem medição ainda. Registre a primeira abaixo." : "Sem medição ainda."}</p>
      )}
      {serie.length > 1 && (
        <div className="fischart">
          <div className="fischartrot">Área da ferida ao longo do tempo (cm²)</div>
          <Grafico pts={serie} />
        </div>
      )}

      {regs.length > 0 && (
        <>
          <div className="seclab">Avaliações</div>
          {regs
            .slice()
            .reverse()
            .map((r) => {
              const det: string[] = [];
              const ta = ferTextoArea(r);
              if (ta) det.push(ta);
              if (r.prof != null) det.push("prof. " + numBR(r.prof, 1) + " cm");
              const pp = ferPush(r);
              if (pp != null) det.push("PUSH " + pp);
              if (r.tecido != null) det.push((FER_TECIDO[r.tecido] || "").toLowerCase());
              if (r.exsudato != null) det.push("exsudato " + (FER_EXSUD[r.exsudato] || "").toLowerCase());
              if (r.dor != null) det.push("dor " + numBR(r.dor, 0) + "/10");
              if (r.infec) det.push("sinais de infecção");
              const ft = r.foto ? fotos[r.foto] : undefined;
              return (
                <div className="fmed" key={r.ts || 0}>
                  <div className="fd">{dataCurta(r.ts)}</div>
                  <div className="fi">
                    {det.join(" · ")}
                    {r.nota && (
                      <>
                        <br />
                        {r.nota}
                      </>
                    )}
                  </div>
                  {ft && (
                    <button type="button" className="fer-mini" aria-label={"Ver a foto de " + dataCurta(r.ts)} onClick={() => setGrande(ft)}>
                      <img src={ft} alt="" />
                    </button>
                  )}
                  {medico && (
                    <button type="button" className="del" aria-label="Apagar" onClick={() => apagaReg(r.ts || 0)}>
                      ×
                    </button>
                  )}
                </div>
              );
            })}
        </>
      )}

      {medico && <NovaFerida key={regs.length} a={a} muda={muda} fotos={fotos} gravaFotos={gravaFotos} />}

      {FER_NOTAS.map((n, i) => (
        <div className="fisnota" key={i}>
          {n}
        </div>
      ))}
      <div className="fisfonte">{FER_FONTE}</div>

      {medico && <Rodape {...p} />}
      <Voltar lista={lista} rot="Voltar à lista" />
      {grande && (
        <button type="button" className="fer-grande" aria-label="Fechar a foto" onClick={() => setGrande(null)}>
          <img src={grande} alt="Foto da ferida" />
        </button>
      )}
    </div>
  );
}

/* o formulario da avaliacao (campos de FER_CAMPOS) */
function NovaFerida({ a, muda, fotos, gravaFotos }: { a: Achado; muda: PropsAchado["muda"]; fotos: Fotos; gravaFotos: (f: Fotos) => void }) {
  const [txt, setTxt] = useState<Record<string, string>>({});
  const [esc, setEsc] = useState<Record<string, number | null>>({ tecido: null, exsudato: null, infec: 0 });
  const [foto, setFoto] = useState<string | null>(null);
  const [info, setInfo] = useState("");
  const [erro, setErro] = useState("");
  const guardadas = fotosBytes(fotos);

  async function escolheFoto(f: File | undefined) {
    if (!f) return;
    const durl = await reduzirFoto(f);
    if (!durl) {
      setErro("Não consegui ler essa imagem.");
      return;
    }
    const tam = Math.round(durl.length * 0.75);
    if (guardadas + tam > FOTO_TETO) {
      setErro(
        "As fotos deste paciente já ocupam " + fotoKb(guardadas) + " do limite de " + fotoKb(FOTO_TETO) + ". Apague uma avaliação antiga com foto para abrir espaço.",
      );
      return;
    }
    setFoto(durl);
    setErro("");
    setInfo("esta foto: " + fotoKb(tam) + " · guardadas: " + fotoKb(guardadas));
  }

  function salvar() {
    const comp = numCampo(txt.comp), larg = numCampo(txt.larg), prof = numCampo(txt.prof), dor = numCampo(txt.dor);
    const e = ferValida({ comp, larg, prof, dor, tecido: esc.tecido ?? null, exsudato: esc.exsudato ?? null });
    if (e) {
      setErro(e);
      return;
    }
    /* mesma ordem de chaves do legado (feGo) */
    const reg: Registro = {
      ts: Date.now(),
      comp,
      larg,
      prof,
      dor,
      tecido: esc.tecido!,
      exsudato: esc.exsudato!,
      infec: esc.infec === 1,
      nota: (txt.nota || "").trim(),
      foto: null,
    };
    if (foto) {
      reg.foto = "f" + reg.ts;
      gravaFotos({ ...fotos, [reg.foto]: foto });
    }
    muda((itens) => {
      const x = itens.find((i) => i.id === a.id);
      if (!x) return;
      x.registros = x.registros || [];
      x.registros.push(reg);
    });
  }

  return (
    <>
      <div className="seclab">Nova avaliação</div>
      <div className="fgrid">
        {FER_CAMPOS.filter((c) => c.tipo === "decimal" || c.tipo === "numeric").map((c) => (
          <Texto key={c.k} id={"fe_" + c.k} rot={c.rot} ph={c.placeholder} modo={c.tipo} valor={txt[c.k] || ""} muda={(v) => setTxt({ ...txt, [c.k]: v })} />
        ))}
      </div>
      {FER_CAMPOS.map((c) => {
        if (c.tipo === "escolha")
          return (
            <Seg
              key={c.k}
              rot={c.rot}
              col={c.k === "tecido"}
              opcoes={c.opcoes.map((t, i) => [i, t] as const)}
              valor={(v) => esc[c.k] === v}
              escolhe={(v) => setEsc({ ...esc, [c.k]: v })}
            />
          );
        if (c.tipo === "simnao")
          return (
            <Seg key={c.k} rot={c.rot} opcoes={c.opcoes.map((t, i) => [i, t] as const)} valor={(v) => esc.infec === v} escolhe={(v) => setEsc({ ...esc, infec: v })} />
          );
        if (c.tipo === "texto")
          return <Texto key={c.k} id={"fe_" + c.k} rot={c.rot} ph={c.placeholder} valor={txt[c.k] || ""} muda={(v) => setTxt({ ...txt, [c.k]: v })} />;
        return null;
      })}
      <div className="ffotob">
        <label>
          Foto
          <input type="file" accept="image/*" onChange={(e) => void escolheFoto(e.target.files?.[0])} />
        </label>
        <span>{info || (guardadas ? "fotos guardadas: " + fotoKb(guardadas) + " de " + fotoKb(FOTO_TETO) : "nenhuma foto guardada")}</span>
      </div>
      {foto && (
        <div className="ffoto">
          <img src={foto} alt="Foto escolhida" />
        </div>
      )}
      {erro && <div className="fiserr">{erro}</div>}
      <div className="sform">
        <button type="button" className="sbtn cheio" onClick={salvar}>
          Salvar avaliação
        </button>
      </div>
    </>
  );
}

/* ---- a dor (legado renderDor) ---------------------------------------------- */
function FolhaDor(p: PropsAchado) {
  const { a, medico, muda, fecha, lista } = p;
  const regs = ferRegs(a), u = ferUltimo(a);
  const D = dorDelta(a);
  const serie = regs.filter((r) => r.nrs != null).map((r) => ({ v: r.nrs!, date: dataCurta(r.ts) }));

  const apagaReg = (ts: number) =>
    muda((itens) => {
      const x = itens.find((i) => i.id === a.id);
      if (x) x.registros = (x.registros || []).filter((r) => (r.ts || 0) !== ts);
    });

  return (
    <div className="corpo-folha fer-folha" role="dialog" aria-label={a.titulo || a.regiao}>
      <div className="grab" />
      <Cabeca a={a} fecha={fecha} rotulo="Dor · " />
      {u && u.nrs != null ? (
        <div className="fispanel">
          <div className="fisbig">
            <span className="v">{u.nrs}</span>
            <span className="u">de 10 · {dataCurta(u.ts)}</span>
          </div>
          <div className="fistags">
            <span className="fistag">
              <b>{dorFaixa(u.nrs)}</b>
              <span>faixas 0 / 1-3 / 4-6 / 7-10 (corte sem consenso)</span>
            </span>
            {(u.carater || []).map((c) => (
              <span className="fistag" key={"c" + c}>
                <b>{dorCarNome(c)}</b>
              </span>
            ))}
            {(u.padrao || []).map((c) => (
              <span className="fistag" key={"p" + c}>
                <b>{dorPadNome(c)}</b>
              </span>
            ))}
          </div>
          {u.irradia && <div className="fisent">Irradia para {u.irradia}</div>}
          {D && <div className="fisrisk">{comPaciente(dorTextoDelta(D))}</div>}
          {dorNeuro(u) && <div className="fisrisk">{comPaciente(DOR_TEXTO_NEURO)}</div>}
        </div>
      ) : (
        <p className="note">{medico ? "Sem registro ainda. Registre o primeiro abaixo." : "Sem registro ainda."}</p>
      )}
      {serie.length > 1 && (
        <div className="fischart">
          <div className="fischartrot">Intensidade da dor (0 a 10)</div>
          <Grafico pts={serie} />
        </div>
      )}

      {regs.length > 0 && (
        <>
          <div className="seclab">Registros</div>
          {regs
            .slice()
            .reverse()
            .map((r) => {
              const det: string[] = [];
              if (r.nrs != null) det.push(r.nrs + "/10 · " + (dorFaixa(r.nrs) || "").toLowerCase());
              (r.carater || []).forEach((c) => det.push(String(dorCarNome(c)).toLowerCase()));
              (r.padrao || []).forEach((c) => det.push(String(dorPadNome(c)).toLowerCase()));
              if (r.irradia) det.push("irradia para " + r.irradia);
              if (r.piora) det.push("piora: " + r.piora);
              if (r.melhora) det.push("melhora: " + r.melhora);
              return (
                <div className="fmed" key={r.ts || 0}>
                  <div className="fd">{dataCurta(r.ts)}</div>
                  <div className="fi">
                    {det.join(" · ")}
                    {r.nota && (
                      <>
                        <br />
                        {r.nota}
                      </>
                    )}
                  </div>
                  {medico && (
                    <button type="button" className="del" aria-label="Apagar" onClick={() => apagaReg(r.ts || 0)}>
                      ×
                    </button>
                  )}
                </div>
              );
            })}
        </>
      )}

      {medico && <NovaDor key={regs.length} a={a} muda={muda} />}

      {DOR_NOTAS.map((n, i) => (
        <div className="fisnota" key={i}>
          {comPaciente(n)}
        </div>
      ))}
      <div className="fisfonte">{DOR_FONTE}</div>

      {medico && <Rodape {...p} />}
      <Voltar lista={lista} rot="Voltar à lista" />
    </div>
  );
}

/* o formulario do registro de dor (campos de DOR_CAMPOS) */
function NovaDor({ a, muda }: { a: Achado; muda: PropsAchado["muda"] }) {
  const [nrs, setNrs] = useState<number | null>(null);
  const [multi, setMulti] = useState<Record<string, string[]>>({ carater: [], padrao: [] });
  const [txt, setTxt] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");

  function salvar() {
    const e = dorValida({ nrs });
    if (e) {
      setErro(e);
      return;
    }
    /* multipla escolha na ordem da lista, como o legado le os botoes */
    const ordem = (k: string, lista: ReadonlyArray<readonly [string, string]>) => lista.map((o) => o[0]).filter((v) => (multi[k] || []).includes(v));
    const reg: Registro = {
      ts: Date.now(),
      nrs,
      carater: ordem("carater", DOR_CARATER),
      padrao: ordem("padrao", DOR_PADRAO),
      irradia: (txt.irradia || "").trim(),
      piora: (txt.piora || "").trim(),
      melhora: (txt.melhora || "").trim(),
      nota: (txt.nota || "").trim(),
    };
    muda((itens) => {
      const x = itens.find((i) => i.id === a.id);
      if (!x) return;
      x.registros = x.registros || [];
      x.registros.push(reg);
    });
  }

  return (
    <>
      <div className="seclab">Novo registro</div>
      {DOR_CAMPOS.map((c) => {
        if (c.tipo === "nrs")
          return (
            <Seg key={c.k} rot={c.rot} classe="nrs" opcoes={c.opcoes.map((n) => [n, String(n)] as const)} valor={(v) => nrs === v} escolhe={setNrs} />
          );
        if (c.tipo === "multipla")
          return (
            <Seg
              key={c.k}
              rot={c.rot}
              classe="multi"
              opcoes={c.opcoes}
              valor={(v) => (multi[c.k] || []).includes(v)}
              escolhe={(v) => {
                const l = multi[c.k] || [];
                setMulti({ ...multi, [c.k]: l.includes(v) ? l.filter((x) => x !== v) : [...l, v] });
              }}
            />
          );
        return null;
      })}
      <div className="fgrid">
        {DOR_CAMPOS.map((c) =>
          c.tipo === "texto" ? (
            <Texto key={c.k} id={"do_" + c.k} rot={c.rot} ph={c.placeholder} valor={txt[c.k] || ""} muda={(v) => setTxt({ ...txt, [c.k]: v })} />
          ) : null,
        )}
      </div>
      {erro && <div className="fiserr">{erro}</div>}
      <div className="sform">
        <button type="button" className="sbtn cheio" onClick={salvar}>
          Salvar registro
        </button>
      </div>
    </>
  );
}
