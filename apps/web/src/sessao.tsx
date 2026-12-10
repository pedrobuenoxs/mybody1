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
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k?.startsWith("mybody_")) localStorage.removeItem(k);
      }
    } catch {
      /* navegador sem localStorage: nada a limpar */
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
