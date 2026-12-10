/* Conversa com o Worker. Mesma origem: o cookie de sessao vai sozinho. */

export type Eu = { id: string; nome: string; email: string; papel: "paciente" | "medico"; codigo: string | null };
export type MeuMedico = { id: string; nome: string; status: "ativo" | "pendente"; criado_por: "medico" | "paciente" };
export type MeuPaciente = { id: string; nome: string; email: string; status: "ativo" | "pendente"; ativada: boolean };
export type Adicionado =
  | { situacao: "conta-criada"; id: string; token: string }
  | { situacao: "pedido-enviado" | "ja-vinculado"; id: string };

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

export const api = {
  eu: () => pede<Eu>("GET", "/api/eu"),
  entrar: (email: string, password: string) => pede("POST", "/api/auth/sign-in/email", { email, password }),
  criarConta: (d: { nome: string; email: string; senha: string; papel: "paciente" | "medico" }) =>
    pede("POST", "/api/auth/sign-up/email", { name: d.nome, email: d.email, password: d.senha, papel: d.papel }),
  sair: () => pede("POST", "/api/auth/sign-out", {}),

  medicoPorCodigo: (codigo: string) => pede<{ nome: string }>("GET", `/api/medicos/${encodeURIComponent(codigo)}`),
  convite: (token: string) => pede<{ nome: string; email: string; medico: string }>("GET", `/api/convites/${encodeURIComponent(token)}`),
  ativar: (token: string, senha: string) => pede<{ email: string }>("POST", `/api/convites/${encodeURIComponent(token)}`, { senha }),

  meusMedicos: () => pede<MeuMedico[]>("GET", "/api/meus-medicos"),
  vincularMedico: (codigo: string) => pede<{ nome: string }>("POST", "/api/meus-medicos", { codigo }),
  aceitarMedico: (id: string) => pede("POST", `/api/meus-medicos/${encodeURIComponent(id)}/aceitar`),
  desvincularMedico: (id: string) => pede("DELETE", `/api/meus-medicos/${encodeURIComponent(id)}`),

  meusPacientes: () => pede<MeuPaciente[]>("GET", "/api/meus-pacientes"),
  adicionarPaciente: (nome: string, email: string) => pede<Adicionado>("POST", "/api/meus-pacientes", { nome, email }),
  novoLink: (id: string) => pede<{ token: string }>("POST", `/api/meus-pacientes/${encodeURIComponent(id)}/convite`),
  desvincularPaciente: (id: string) => pede("DELETE", `/api/meus-pacientes/${encodeURIComponent(id)}`),
};

const MENSAGENS: Record<string, string> = {
  "sem-internet": "Sem conexão com a internet.",
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos.",
  USER_ALREADY_EXISTS: "Já existe uma conta com esse e-mail. Tente entrar.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com esse e-mail. Tente entrar.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "Senha longa demais.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  "email-invalido": "Esse e-mail não parece válido.",
  "nome-obrigatorio": "Digite o nome.",
  "codigo-nao-encontrado": "Não achei médico com esse código. Confira com o seu médico.",
  "codigo-proprio": "Esse é o seu próprio código.",
  "email-de-medico": "Esse e-mail é de uma conta de médico.",
  "convite-invalido": "Este link não é válido. Peça um novo ao seu médico.",
  "convite-expirado": "Este link expirou. Peça um novo ao seu médico.",
  "conta-ja-ativada": "Esta conta já foi ativada. É só entrar com o e-mail e a senha.",
  "senha-curta": "A senha precisa ter pelo menos 8 caracteres.",
  "senha-longa": "Senha longa demais.",
  "pedido-nao-encontrado": "Esse pedido não existe mais.",
};

export function mensagem(e: unknown): string {
  if (e instanceof ErroApi) {
    if (MENSAGENS[e.codigo]) return MENSAGENS[e.codigo]!;
    if (e.status === 429) return "Muitas tentativas seguidas. Espere um pouco e tente de novo.";
  }
  return "Não consegui completar. Tente de novo em instantes.";
}

export function linkDeConvite(token: string): string {
  return `${location.origin}/convite/${token}`;
}
