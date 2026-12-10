import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ErroApi, type Eu } from "./api";

type Sessao = {
  eu: Eu | null;
  carregando: boolean;
  recarregar: () => Promise<Eu | null>;
  sair: () => Promise<void>;
};

const Ctx = createContext<Sessao | null>(null);

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [eu, setEu] = useState<Eu | null>(null);
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    try {
      const e = await api.eu();
      setEu(e);
      return e;
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) setEu(null);
      return null;
    } finally {
      setCarregando(false);
    }
  }, []);

  const sair = useCallback(async () => {
    await api.sair().catch(() => {});
    /* nada de ficha de paciente fica no aparelho depois de sair */
    for (const guardado of [localStorage, sessionStorage]) {
      try {
        for (let i = guardado.length - 1; i >= 0; i--) {
          const k = guardado.key(i);
          if (k?.startsWith("mybody_")) guardado.removeItem(k);
        }
      } catch {
        /* navegador sem esse armazenamento: nada a limpar */
      }
    }
    /* anexos de exame que o app antigo guardava no aparelho */
    try {
      indexedDB.deleteDatabase("mybody_files");
    } catch {
      /* sem IndexedDB */
    }
    setEu(null);
  }, []);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  return <Ctx.Provider value={{ eu, carregando, recarregar, sair }}>{children}</Ctx.Provider>;
}

export function useSessao(): Sessao {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSessao fora do SessaoProvider");
  return s;
}
