import { useEffect, useState } from "react";
import { api } from "./api";

export function Marca() {
  return (
    <div className="marca">
      MY<span>BODY</span>
    </div>
  );
}

export function Aviso({ tipo = "erro", children }: { tipo?: "erro" | "ok" | "info"; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div className={`aviso ${tipo}`} role={tipo === "erro" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/).filter((x) => !/^(dr|dra)\.?$/i.test(x));
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? (p[p.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

/* Enquanto o paciente digita o codigo, mostra de quem e. */
export function useMedicoDoCodigo(codigo: string) {
  const [estado, setEstado] = useState<{ nome?: string; achou: boolean | null }>({ achou: null });
  useEffect(() => {
    const c = codigo.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length < 6) {
      setEstado({ achou: null });
      return;
    }
    let vivo = true;
    const t = setTimeout(() => {
      api
        .medicoPorCodigo(c)
        .then((m) => vivo && setEstado({ nome: m.nome, achou: true }))
        .catch(() => vivo && setEstado({ achou: false }));
    }, 300);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [codigo]);
  return estado;
}

/* Compartilhar: menu do celular quando existe; senao WhatsApp. */
export async function compartilhar(texto: string): Promise<"ok" | "whatsapp"> {
  if (navigator.share) {
    try {
      await navigator.share({ text: texto });
      return "ok";
    } catch {
      /* cancelou: tudo bem */
      return "ok";
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  return "whatsapp";
}

export function BotaoCopiar({ texto, rotulo = "Copiar" }: { texto: string; rotulo?: string }) {
  const [copiou, setCopiou] = useState(false);
  return (
    <button
      type="button"
      className="botao claro pequeno"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiou(true);
          setTimeout(() => setCopiou(false), 1800);
        } catch {
          window.prompt("Copie:", texto);
        }
      }}
    >
      {copiou ? "Copiado ✓" : rotulo}
    </button>
  );
}
