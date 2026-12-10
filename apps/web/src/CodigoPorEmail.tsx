import { useState } from "react";
import { api, ErroApi, mensagem, type Papel } from "./api";
import { Aviso } from "./componentes";

/* Entrar sem senha, em dois passos: e-mail -> codigo de 6 numeros.
   Usado em Entrar, Criar conta e no Convite.
   - emailFixo: o e-mail ja e conhecido (convite), so pede o codigo;
   - novaConta: nome e papel, para criar a conta se ainda nao existe;
   - antes: confere o formulario antes de mandar o codigo (devolve erro ou ""). */
export function CodigoPorEmail({
  emailFixo,
  novaConta,
  antes,
  rotulo = "Receber código",
  aoEntrar,
  aoErro,
}: {
  emailFixo?: string;
  novaConta?: { nome: string; papel: Papel };
  antes?: () => string;
  rotulo?: string;
  aoEntrar: () => Promise<void>;
  aoErro?: (e: ErroApi) => void;
}) {
  const [email, setEmail] = useState(emailFixo ?? "");
  const [enviadoPara, setEnviadoPara] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function mandaCodigo(e?: React.FormEvent) {
    e?.preventDefault();
    setErro("");
    setInfo("");
    const problema = antes?.() ?? "";
    if (problema) return setErro(problema);
    setOcupado(true);
    try {
      const para = (emailFixo ?? email).trim();
      await api.pedirCodigo(para);
      if (enviadoPara) setInfo("Mandamos outro código.");
      setEnviadoPara(para);
      setCodigo("");
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  async function entra(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setInfo("");
    setOcupado(true);
    try {
      await api.entrarComCodigo(enviadoPara, codigo.trim(), novaConta && { nome: novaConta.nome.trim(), papel: novaConta.papel });
      await aoEntrar();
    } catch (x) {
      setErro(mensagem(x));
      if (x instanceof ErroApi) aoErro?.(x);
      setOcupado(false);
    }
  }

  if (!enviadoPara)
    return (
      <form onSubmit={mandaCodigo}>
        {emailFixo ? (
          <label>
            E-mail
            <input type="email" value={emailFixo} readOnly autoComplete="username" />
          </label>
        ) : (
          <label>
            E-mail
            <input type="email" autoComplete="email" inputMode="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        <Aviso>{erro}</Aviso>
        <button className="botao" disabled={ocupado}>
          {ocupado ? "Enviando…" : rotulo}
        </button>
      </form>
    );

  return (
    <form onSubmit={entra}>
      <p className="miudo">
        Mandamos um código de 6 números para <b>{enviadoPara}</b>. Não chegou? Veja o spam ou promoções.
      </p>
      <label>
        Código do e-mail
        <input
          className="campo-codigo"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      <Aviso>{erro}</Aviso>
      <Aviso tipo="info">{info}</Aviso>
      <button className="botao" disabled={ocupado || codigo.length !== 6}>
        {ocupado ? "Entrando…" : "Entrar"}
      </button>
      <div className="acoes" style={{ justifyContent: "center" }}>
        <button type="button" className="link" onClick={() => mandaCodigo()} disabled={ocupado}>
          Mandar outro código
        </button>
        {!emailFixo && (
          <button type="button" className="link cinza" onClick={() => setEnviadoPara("")}>
            Trocar e-mail
          </button>
        )}
      </div>
    </form>
  );
}
