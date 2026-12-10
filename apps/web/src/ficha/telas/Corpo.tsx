/* Aba Corpo: o avatar 3D com os 5 sistemas e, ao tocar num sistema, a folha
   dele (porte da tela #view-avatar do app antigo).
   O 3D (three.js) so baixa quando esta aba abre: React.lazy. */

import { Component, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import type { DadosDoAvatar } from "../../api";
import { useNavigate } from "react-router";
import { useFicha } from "../FichaContexto";
import { lePerfil, leSistemas, SISTEMAS, type Estado, type Sistema, type Sistemas } from "../chaves";
import { FolhaSistema } from "../corpo-folha";
import { estadoMostrado } from "../resumo-estado";
import { CHAVE_SISTEMAS, clona, fisAplicaTodos, paraGravar } from "../corpo-sistemas";
import { useFeridas } from "../feridas";
import "./ficha-corpo.css";

const Avatar3D = lazy(() => import("../../avatar/Avatar3D"));

export function Corpo() {
  const { id: fichaId, papel, dados, grava } = useFicha();
  const ir = useNavigate();
  const medico = papel === "medico";
  const perfil = lePerfil(dados["mybody_profile"]);
  const [aberto, setAberto] = useState<Sistema | null>(null);
  /* feridas e dor presas na pele (botao, modo de marcar, folhas) */
  const fer = useFeridas({ temCorpo: !!perfil, fechaSistema: () => setAberto(null) });
  const escolhe = (id: Sistema | null) => {
    setAberto(id);
    if (id) fer.fecha();
  };

  /* como no legado (ptOpen -> fisAplicaTodos): o estado de cada sistema segue
     a ultima avaliacao, salvo marcacao na mao. */
  const texto = dados[CHAVE_SISTEMAS];
  const { sys, mudou } = useMemo(() => {
    const s = leSistemas(texto);
    const mudou = fisAplicaTodos(s);
    return { sys: s, mudou };
  }, [texto]);

  /* o medico grava o estado reaplicado (o legado grava ao abrir a ficha);
     o paciente so ve, quem grava o prontuario e o medico */
  useEffect(() => {
    if (medico && mudou) grava(CHAVE_SISTEMAS, paraGravar(sys));
  }, [medico, mudou, sys, grava]);

  const salva = (s: Sistemas) => grava(CHAVE_SISTEMAS, paraGravar(clona(s)));

  /* so o que o desenho usa */
  const avatar = useMemo<DadosDoAvatar>(() => {
    const estados = {} as Record<Sistema, Estado>;
    /* sem nenhum dado, a marca fica cinza ("Sem dados"), como no Resumo */
    for (const id of SISTEMAS) estados[id] = estadoMostrado(sys[id]);
    const p = perfil ? { sexo: perfil.sexo, nascimento: perfil.nascimento, idade: perfil.idade, peso: perfil.peso, altura: perfil.altura, skin: perfil.skin } : null;
    return { perfil: p, estados };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sys, dados["mybody_profile"]]);

  /* Esc fecha a folha */
  useEffect(() => {
    if (!aberto) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && setAberto(null);
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [aberto]);

  return (
    <section className="corpo-aba">
      {perfil ? (
        <SemQuebrar reserva={<ListaSistemas sys={sys} abre={escolhe} />}>
          <Suspense fallback={<div className="palco vazio"><p>{medico ? "Carregando o corpo…" : "Carregando seu corpo…"}</p></div>}>
            <Avatar3D dados={avatar} escolhido={aberto} aoEscolher={escolhe} pele={fer.pele} aviso={medico ? "Carregando o corpo…" : "Carregando seu corpo…"} />
          </Suspense>
        </SemQuebrar>
      ) : (
        <>
          <div className="palco vazio">
            <p>O avatar aparece aqui depois do cadastro: sexo, data de nascimento, peso e altura.</p>
            {!medico && (
              <button type="button" className="botao pequeno" onClick={() => ir(`/ficha/${encodeURIComponent(fichaId)}/cadastro`)}>
                Preencher meus dados
              </button>
            )}
          </div>
          <ListaSistemas sys={sys} abre={escolhe} />
        </>
      )}
      <p className="miudo corpo-dica">Toque num sistema para ver as avaliações.</p>
      {fer.botao}
      {fer.aviso}
      {fer.folha}

      {aberto && (
        /* como no legado: sem fundo escuro; tocar fora do sistema no avatar fecha */
        <FolhaSistema key={aberto} id={aberto} sys={sys} papel={papel} perfil={perfil} grava={salva} fecha={() => setAberto(null)} />
      )}
    </section>
  );
}

/* se o 3D falhar (sem WebGL), a folha de cada sistema continua pela legenda */
class SemQuebrar extends Component<{ children: ReactNode; reserva: ReactNode }, { falhou: boolean }> {
  state = { falhou: false };
  static getDerivedStateFromError() {
    return { falhou: true };
  }
  render() {
    if (this.state.falhou)
      return (
        <>
          <div className="palco vazio">
            <p>Não consegui mostrar o avatar neste aparelho.</p>
          </div>
          {this.props.reserva}
        </>
      );
    return this.props.children;
  }
}

/* sem o 3D: os sistemas numa lista, para abrir a folha do mesmo jeito */
function ListaSistemas({ sys, abre }: { sys: Sistemas; abre: (id: Sistema) => void }) {
  return (
    <div className="legenda">
      {SISTEMAS.map((id) => (
        <button type="button" key={id} onClick={() => abre(id)}>
          {sys[id].fr.replace("Sistema ", "")}
        </button>
      ))}
    </div>
  );
}
