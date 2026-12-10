/* A ficha aberta: carrega de /api/prontuario/:id, guarda na memoria (nada
   no aparelho) e manda para o servidor so as chaves que mudaram.

   "Salvo" so aparece depois que o servidor confirmou. Sessao vencida
   (401) nao perde nada: pede para entrar de novo e tenta outra vez.
   Quem decide o que cada papel pode gravar e o servidor; aqui as telas so
   nao oferecem o que o papel nao pode fazer. */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ErroApi, type Papel } from "../api";

export type EstadoSalvar = "salvo" | "salvando" | "erro" | "sessao" | "grande";

type Ctx = {
  id: string;
  nome: string;
  papel: Papel;
  dados: Record<string, string>;
  /* grava uma chave (o valor vira JSON); manda ao servidor logo depois */
  grava: (chave: string, valor: unknown) => void;
  estado: EstadoSalvar;
  /* chaves que o servidor nao gravou (paciente tentando gravar dado do medico) */
  ignoradas: string[];
  /* espera tudo salvar (para sair da ficha) */
  salvaTudo: () => Promise<boolean>;
};

const Contexto = createContext<Ctx | null>(null);

export function useFicha(): Ctx {
  const c = useContext(Contexto);
  if (!c) throw new Error("useFicha fora de <FichaProvider>");
  return c;
}

const ESPERA_MS = 700;

export function FichaProvider({
  id,
  nome,
  papel,
  dadosIniciais,
  children,
}: {
  id: string;
  nome: string;
  papel: Papel;
  dadosIniciais: Record<string, string>;
  children: ReactNode;
}) {
  const [dados, setDados] = useState(dadosIniciais);
  const [estado, setEstado] = useState<EstadoSalvar>("salvo");
  const [ignoradas, setIgnoradas] = useState<string[]>([]);
  /* o que o servidor ja confirmou, e o que falta mandar */
  const enviado = useRef<Record<string, string>>({ ...dadosIniciais });
  const atual = useRef<Record<string, string>>({ ...dadosIniciais });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enviando = useRef<Promise<boolean> | null>(null);
  const tentativa = useRef(0);

  const falta = useCallback(() => {
    const f: Record<string, string> = {};
    for (const [k, v] of Object.entries(atual.current)) if (enviado.current[k] !== v) f[k] = v;
    return f;
  }, []);

  const envia = useCallback(async (): Promise<boolean> => {
    if (enviando.current) await enviando.current;
    const f = falta();
    if (!Object.keys(f).length) {
      setEstado("salvo");
      return true;
    }
    setEstado("salvando");
    const p = (async () => {
      try {
        const r = await api.gravaFicha(id, f);
        for (const [k, v] of Object.entries(f)) enviado.current[k] = v;
        tentativa.current = 0;
        setIgnoradas(r.ignoradas ?? []);
        /* o que nao foi gravado volta ao valor do servidor na proxima leitura; aqui so avisa */
        const resta = Object.keys(falta()).length;
        setEstado(resta ? "salvando" : "salvo");
        if (resta) agenda();
        return !resta;
      } catch (e) {
        if (e instanceof ErroApi && e.status === 401) setEstado("sessao");
        else if (e instanceof ErroApi && e.status === 413) setEstado("grande");
        else {
          setEstado("erro");
          tentativa.current++;
          agenda(Math.min(30000, 1000 * 2 ** tentativa.current));
        }
        return false;
      } finally {
        enviando.current = null;
      }
    })();
    enviando.current = p;
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, falta]);

  function agenda(ms = ESPERA_MS) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void envia(), ms);
  }

  const grava = useCallback((chave: string, valor: unknown) => {
    const texto = JSON.stringify(valor);
    atual.current = { ...atual.current, [chave]: texto };
    setDados(atual.current);
    setEstado("salvando");
    agenda();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const salvaTudo = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    return envia();
  }, [envia]);

  /* sair com edicao pendente: o navegador pergunta; e tenta mandar */
  useEffect(() => {
    /* celular: o app vai para o fundo ou fecha (o iPhone nem sempre avisa com
       beforeunload). Manda o que falta com keepalive, que sobrevive a pagina;
       se nao chegar, a volta para a aba manda de novo. */
    const saindo = () => {
      const f = falta();
      if (!Object.keys(f).length) return;
      if (JSON.stringify({ dados: f }).length < 60000) void api.gravaFichaNaSaida(id, f).catch(() => {});
      else void envia();
    };
    const antes = (e: BeforeUnloadEvent) => {
      if (Object.keys(falta()).length) {
        void envia();
        e.preventDefault();
      }
    };
    /* voltou para a aba (ex.: entrou de novo em outra aba): tenta de novo */
    /* voltou depois de um tempo sem nada pendente: rele a ficha, para nao
       gravar por cima do que outro medico (ou o paciente) lancou nesse meio tempo */
    let saiuEm = 0;
    const rele = async () => {
      try {
        const f = await api.ficha(id);
        if (Object.keys(falta()).length || enviando.current) return;
        enviado.current = { ...f.dados };
        atual.current = { ...f.dados };
        setDados(atual.current);
      } catch {
        /* sem conexao: fica com o que tem */
      }
    };
    const volta = () => {
      if (document.visibilityState === "hidden") {
        saiuEm = Date.now();
        saindo();
      } else if (Object.keys(falta()).length) void envia();
      else if (saiuEm && Date.now() - saiuEm > 30000) void rele();
    };
    addEventListener("beforeunload", antes);
    addEventListener("pagehide", saindo);
    document.addEventListener("visibilitychange", volta);
    return () => {
      removeEventListener("beforeunload", antes);
      removeEventListener("pagehide", saindo);
      document.removeEventListener("visibilitychange", volta);
    };
  }, [id, envia, falta]);

  const valor = useMemo<Ctx>(
    () => ({ id, nome, papel, dados, grava, estado, ignoradas, salvaTudo }),
    [id, nome, papel, dados, grava, estado, ignoradas, salvaTudo],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/* "Salvo ✓" / "Salvando…" / o que fazer quando nao deu */
export function SeloSalvar() {
  const { estado, ignoradas, papel } = useFicha();
  if (estado === "sessao")
    return (
      <a className="selo-salvar erro" href="/entrar" target="_blank" rel="noopener">
        Sessão expirou: toque para entrar de novo
      </a>
    );
  if (estado === "grande") return <span className="selo-salvar erro">Grande demais para salvar</span>;
  if (estado === "erro") return <span className="selo-salvar erro">Sem conexão, tentando de novo…</span>;
  if (ignoradas.length && papel === "paciente") return <span className="selo-salvar aviso">Só o seu médico registra isso</span>;
  return <span className={`selo-salvar ${estado}`}>{estado === "salvando" ? "Salvando…" : "Salvo ✓"}</span>;
}
