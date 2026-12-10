/* Conversa com o Worker. Mesma origem: o cookie de sessao vai sozinho. */

export type Papel = "paciente" | "medico";
export type Eu = { id: string; nome: string; email: string; papel: Papel; codigo: string | null; ficha: string | null };
export type MeusMedicos = {
  medicos: { id: string; nome: string; criado_em: number }[];
  /* convites que chegaram para o meu e-mail, esperando eu aceitar */
  convites: { id: string; medico: string }[];
};
export type MeusPacientes = {
  /* as fichas que eu acompanho (com ou sem conta do paciente) */
  pacientes: { id: string; nome: string; email: string | null; tem_conta: boolean; criado_em: number; atualizado: number | null }[];
  /* convites que eu mandei e ainda nao foram aceitos */
  convites: { id: string; paciente_id: string; nome: string; email: string; criado_em: number; expirado: boolean }[];
};
export type ConviteLido = { medico: string; nome: string; email: string; temConta: boolean };

/* A ficha clinica guarda as chaves do app antigo (localStorage), cada uma
   como texto JSON. */
export type Ficha = { id: string; nome: string; papel: Papel; dados: Record<string, string> };
/* mybody_profile */
export type Perfil = {
  nome?: string;
  sexo?: "Feminino" | "Masculino";
  nascimento?: string; /* AAAA-MM-DD */
  idade?: number;
  peso?: string | number;
  altura?: string | number;
  skin?: number; /* tom de pele, 0 a 100 */
};
/* os 5 sistemas do avatar e o estado JA GRAVADO de cada um (mybody_systems_v1).
   Ninguem recalcula estado aqui: quem calcula e o modulo de cada sistema. */
export const SISTEMAS = ["snc", "cardio", "resp", "gastro", "renal"] as const;
export type Sistema = (typeof SISTEMAS)[number];
export type Estado = "ok" | "warn" | "alert" | "none";
export type DadosDoAvatar = { perfil: Perfil | null; estados: Record<Sistema, Estado> };

function json(texto: string | undefined): unknown {
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/* le o que o avatar precisa. Sistema sem nenhuma avaliacao, registro ou
   marcacao do medico aparece "none" (marca cinza, "Sem dados"), a mesma
   regra de estadoMostrado na ficha; o gravado nao muda. */
export function dadosDoAvatar(f: Ficha): DadosDoAvatar {
  const p = json(f.dados["mybody_profile"]);
  const s = json(f.dados["mybody_systems_v1"]) as Record<string, { status?: unknown; fis?: unknown; log?: unknown; manual?: unknown } | null> | null;
  const estados = {} as Record<Sistema, Estado>;
  for (const id of SISTEMAS) {
    const x = s && typeof s === "object" ? s[id] : undefined;
    const st = x?.status;
    const temDado = (Array.isArray(x?.fis) && x.fis.length > 0) || (Array.isArray(x?.log) && x.log.length > 0) || !!x?.manual;
    estados[id] = !temDado ? "none" : st === "warn" || st === "alert" || st === "none" || st === "ok" ? st : "ok";
  }
  /* so o que o desenho usa (o nome e o resto da ficha nao ficam na memoria) */
  let perfil: Perfil | null = null;
  if (p && typeof p === "object") {
    const { sexo, nascimento, idade, peso, altura, skin } = p as Perfil;
    perfil = { sexo, nascimento, idade, peso, altura, skin };
  }
  return { perfil, estados };
}

export class ErroApi extends Error {
  constructor(public codigo: string, public status: number) {
    super(codigo);
  }
}

async function pede<T>(metodo: string, caminho: string, corpo?: unknown, keepalive = false): Promise<T> {
  let r: Response;
  try {
    r = await fetch(caminho, {
      method: metodo,
      credentials: "same-origin",
      keepalive,
      headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApi("sem-internet", 0);
  }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const candidatos = [j?.erro, j?.code, j?.message].filter(Boolean).map(String);
    throw new ErroApi(candidatos.find((c) => c in MENSAGENS) ?? candidatos[0] ?? "falha", r.status);
  }
  return j as T;
}

const id = encodeURIComponent;

export const api = {
  eu: () => pede<Eu>("GET", "/api/eu"),
  /* sem senha: o codigo chega no e-mail */
  pedirCodigo: (email: string) => pede("POST", "/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" }),
  /* com nome e papel, cria a conta se o e-mail ainda nao tem; sem, so entra */
  entrarComCodigo: (email: string, otp: string, novaConta?: { nome: string; papel: Papel }) =>
    pede("POST", "/api/auth/sign-in/email-otp", { email, otp, ...(novaConta ? { name: novaConta.nome, papel: novaConta.papel } : {}) }),
  sair: () => pede("POST", "/api/auth/sign-out", {}),

  medicoPorCodigo: (codigo: string) => pede<{ nome: string }>("GET", `/api/medicos/${id(codigo)}`),

  /* link do convite: o token vai no corpo, nunca na URL */
  lerConvite: (token: string) => pede<ConviteLido>("POST", "/api/convites/ler", { token }),
  aceitarConvitePeloLink: (token: string) => pede("POST", "/api/convites/aceitar", { token }),
  /* "nao sou eu": o convite chegou a pessoa errada e deixa de valer */
  recusarConvitePeloLink: (token: string) => pede("POST", "/api/convites/recusar", { token }),

  /* paciente */
  ficha: (pacienteId: string) => pede<Ficha>("GET", `/api/prontuario/${id(pacienteId)}`),
  /* grava so as chaves mandadas; devolve as que o servidor nao aceitou do papel */
  gravaFicha: (pacienteId: string, dados: Record<string, string>) =>
    pede<{ ok: true; ignoradas?: string[] }>("PUT", `/api/prontuario/${id(pacienteId)}`, { dados }),
  /* ao fechar o app: o navegador termina o envio mesmo com a pagina indo embora
     (keepalive so aceita corpos pequenos, ~64 KB) */
  gravaFichaNaSaida: (pacienteId: string, dados: Record<string, string>) =>
    pede("PUT", `/api/prontuario/${id(pacienteId)}`, { dados }, true),
  meusMedicos: () => pede<MeusMedicos>("GET", "/api/meus-medicos"),
  vincularMedico: (codigo: string) => pede<{ nome: string }>("POST", "/api/meus-medicos", { codigo }),
  desvincularMedico: (medicoId: string) => pede("DELETE", `/api/meus-medicos/${id(medicoId)}`),
  aceitarConvite: (conviteId: string) => pede("POST", `/api/convites-recebidos/${id(conviteId)}/aceitar`),
  recusarConvite: (conviteId: string) => pede("DELETE", `/api/convites-recebidos/${id(conviteId)}`),

  /* medico */
  meusPacientes: () => pede<MeusPacientes>("GET", "/api/meus-pacientes"),
  /* abre uma ficha so com o nome; com e-mail, ja convida */
  novoPaciente: (nome: string, email: string) =>
    pede<{ id: string; convite: string | null }>("POST", "/api/meus-pacientes", { nome, email: email.trim() || undefined }),
  convidarParaFicha: (pacienteId: string, email: string) => pede("POST", `/api/meus-pacientes/${id(pacienteId)}/convite`, { email }),
  desvincularPaciente: (pacienteId: string) => pede("DELETE", `/api/meus-pacientes/${id(pacienteId)}`),
  reenviarConvite: (conviteId: string) => pede("POST", `/api/convites-enviados/${id(conviteId)}/reenviar`),
  cancelarConvite: (conviteId: string) => pede("DELETE", `/api/convites-enviados/${id(conviteId)}`),
};

const MENSAGENS: Record<string, string> = {
  "sem-internet": "Sem conexão com a internet.",
  "muitas-tentativas": "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
  SEM_CONTA: "Não há conta com esse e-mail.",
  INVALID_OTP: "Código errado. Confira no e-mail.",
  OTP_EXPIRED: "Esse código expirou. Peça outro.",
  TOO_MANY_ATTEMPTS: "Muitas tentativas com esse código. Peça outro.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  NOME_INVALIDO: "Nome longo demais.",
  "email-invalido": "Esse e-mail não parece válido.",
  "nome-obrigatorio": "Digite o nome.",
  "nome-longo": "Nome longo demais.",
  "codigo-nao-encontrado": "Não achei médico com esse código. Confira com o seu médico.",
  "convite-invalido": "Este convite não vale mais. Peça um novo ao seu médico.",
  "convite-usado": "Este convite já foi usado. É só entrar com seu e-mail.",
  "convite-expirado": "Este convite expirou. Peça um novo ao seu médico.",
  "convite-de-outro-email": "Este convite é para outro e-mail. Saia desta conta e entre com o e-mail do convite.",
  "email-nao-confirmado": "Confirme seu e-mail antes de aceitar.",
  "so-para-paciente": "Isso é só para contas de paciente.",
  "so-para-medico": "Isso é só para contas de médico.",
  "paciente-nao-encontrado": "Não achei esse paciente.",
  "ja-tem-conta": "Esse paciente já tem conta.",
  "limite-de-convites": "Você chegou ao limite de 30 convites por dia. Tente amanhã.",
  "limite-de-fichas": "Você chegou ao limite de 200 fichas novas por dia. Tente amanhã.",
  "grande-demais": "Dados grandes demais para salvar de uma vez.",
};

/* abre a ficha do paciente */
export function abrirFicha(pacienteId: string) {
  location.href = `/ficha/${encodeURIComponent(pacienteId)}`;
}

export function mensagem(e: unknown): string {
  if (e instanceof ErroApi) {
    if (MENSAGENS[e.codigo]) return MENSAGENS[e.codigo]!;
    if (e.status === 429) return MENSAGENS["muitas-tentativas"]!;
  }
  return "Não consegui completar. Tente de novo em instantes.";
}
