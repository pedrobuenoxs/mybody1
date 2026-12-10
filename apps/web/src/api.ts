/* Conversa com o Worker. Mesma origem: o cookie de sessao vai sozinho. */

export type Papel = "paciente" | "medico";
export type Eu = { id: string; nome: string; email: string; papel: Papel; codigo: string | null };
export type MeusMedicos = {
  medicos: { id: string; nome: string; criado_em: number }[];
  /* convites que chegaram para o meu e-mail, esperando eu aceitar */
  convites: { id: string; medico: string }[];
};
export type MeusPacientes = {
  pacientes: { id: string; nome: string; email: string; criado_em: number }[];
  /* convites que eu mandei e ainda nao foram aceitos */
  convites: { id: string; nome: string; email: string; criado_em: number; expirado: boolean }[];
};
export type ConviteLido = { medico: string; nome: string; email: string; temConta: boolean };

export class ErroApi extends Error {
  constructor(public codigo: string, public status: number) {
    super(codigo);
  }
}

async function pede<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(caminho, {
      method: metodo,
      credentials: "same-origin",
      headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApi("sem-internet", 0);
  }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new ErroApi(String(j?.erro ?? j?.code ?? j?.message ?? "falha"), r.status);
  return j as T;
}

const id = encodeURIComponent;

export const api = {
  eu: () => pede<Eu>("GET", "/api/eu"),
  entrar: (email: string, password: string) => pede("POST", "/api/auth/sign-in/email", { email, password }),
  /* depois de confirmar o e-mail, o link leva para "voltaPara" ja logado */
  criarConta: (d: { nome: string; email: string; senha: string; papel: Papel; voltaPara: string }) =>
    pede("POST", "/api/auth/sign-up/email", { name: d.nome, email: d.email, password: d.senha, papel: d.papel, callbackURL: d.voltaPara }),
  reenviarConfirmacao: (email: string) => pede("POST", "/api/auth/send-verification-email", { email, callbackURL: "/" }),
  esqueciSenha: (email: string) => pede("POST", "/api/auth/request-password-reset", { email, redirectTo: "/nova-senha" }),
  novaSenha: (token: string, senha: string) => pede("POST", "/api/auth/reset-password", { token, newPassword: senha }),
  sair: () => pede("POST", "/api/auth/sign-out", {}),

  medicoPorCodigo: (codigo: string) => pede<{ nome: string }>("GET", `/api/medicos/${id(codigo)}`),

  /* link do convite: o token vai no corpo, nunca na URL */
  lerConvite: (token: string) => pede<ConviteLido>("POST", "/api/convites/ler", { token }),
  aceitarConvitePeloLink: (token: string) => pede("POST", "/api/convites/aceitar", { token }),
  criarContaPeloConvite: (token: string, nome: string, senha: string) =>
    pede<{ email: string }>("POST", "/api/convites/criar-conta", { token, nome, senha }),

  /* paciente */
  meusMedicos: () => pede<MeusMedicos>("GET", "/api/meus-medicos"),
  vincularMedico: (codigo: string) => pede<{ nome: string }>("POST", "/api/meus-medicos", { codigo }),
  desvincularMedico: (medicoId: string) => pede("DELETE", `/api/meus-medicos/${id(medicoId)}`),
  aceitarConvite: (conviteId: string) => pede("POST", `/api/convites-recebidos/${id(conviteId)}/aceitar`),
  recusarConvite: (conviteId: string) => pede("DELETE", `/api/convites-recebidos/${id(conviteId)}`),

  /* medico */
  meusPacientes: () => pede<MeusPacientes>("GET", "/api/meus-pacientes"),
  convidarPaciente: (nome: string, email: string) => pede("POST", "/api/meus-pacientes", { nome, email }),
  desvincularPaciente: (pacienteId: string) => pede("DELETE", `/api/meus-pacientes/${id(pacienteId)}`),
  reenviarConvite: (conviteId: string) => pede("POST", `/api/convites-enviados/${id(conviteId)}/reenviar`),
  cancelarConvite: (conviteId: string) => pede("DELETE", `/api/convites-enviados/${id(conviteId)}`),
};

const MENSAGENS: Record<string, string> = {
  "sem-internet": "Sem conexão com a internet.",
  "muitas-tentativas": "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos.",
  EMAIL_NOT_VERIFIED: "Confirme seu e-mail antes de entrar: abra o link que enviamos.",
  USER_ALREADY_EXISTS: "Já existe uma conta com esse e-mail. Tente entrar.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com esse e-mail. Tente entrar.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "Senha longa demais.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  INVALID_TOKEN: "Este link não vale mais. Peça um novo.",
  TOKEN_EXPIRED: "Este link expirou. Peça um novo.",
  "email-invalido": "Esse e-mail não parece válido.",
  "nome-obrigatorio": "Digite o nome.",
  "nome-longo": "Nome longo demais.",
  "senha-curta": "A senha precisa ter pelo menos 8 caracteres.",
  "senha-longa": "Senha longa demais.",
  "codigo-nao-encontrado": "Não achei médico com esse código. Confira com o seu médico.",
  "convite-invalido": "Este convite não vale mais. Peça um novo ao seu médico.",
  "convite-usado": "Este convite já foi usado. É só entrar com seu e-mail e senha.",
  "convite-expirado": "Este convite expirou. Peça um novo ao seu médico.",
  "convite-de-outro-email": "Este convite é para outro e-mail. Saia desta conta e entre com o e-mail do convite.",
  "email-ja-tem-conta": "Esse e-mail já tem conta. Entre com ela para aceitar o convite.",
  "email-nao-confirmado": "Confirme seu e-mail antes de aceitar.",
  "so-para-paciente": "Isso é só para contas de paciente.",
  "so-para-medico": "Isso é só para contas de médico.",
};

export function mensagem(e: unknown): string {
  if (e instanceof ErroApi) {
    if (MENSAGENS[e.codigo]) return MENSAGENS[e.codigo]!;
    if (e.status === 429) return MENSAGENS["muitas-tentativas"]!;
  }
  return "Não consegui completar. Tente de novo em instantes.";
}
export const mensagemDoCodigo = (codigo: string) => MENSAGENS[codigo] ?? "Este link não vale mais. Peça um novo.";
