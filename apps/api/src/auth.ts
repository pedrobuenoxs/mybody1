import { waitUntil } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { enviaEmail, modeloCodigo } from "./email";
import type { Env } from "./env";

export const PAPEIS = ["paciente", "medico"] as const;
export type Papel = (typeof PAPEIS)[number];

/* Sem senha: a pessoa digita o e-mail, recebe um codigo de 6 numeros e
   digita no app. Codigo, e nao link magico, porque o link abre no
   navegador, e nao no app instalado na tela inicial do celular.

   Uma instancia por requisicao: no Workers o env so existe dentro dela. */
export function criaAuth(env: Env, req: Request) {
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: new URL(req.url).origin,
    basePath: "/api/auth",
    /* o e-mail sai depois da resposta; waitUntil segura o Worker vivo ate
       o envio terminar */
    advanced: { backgroundTasks: { handler: waitUntil } },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 10 * 60, // 10 minutos
        allowedAttempts: 3, // errou 3 vezes: pede outro codigo
        storeOTP: "hashed", // o banco nao guarda o codigo em si
        async sendVerificationOTP({ email, otp }) {
          await enviaEmail(env, { para: email, assunto: `${otp} é seu código do MYBODY`, ...modeloCodigo(otp) });
        },
      }),
    ],
    user: {
      additionalFields: {
        /* Lido do pedido so na criacao da conta (hook abaixo). input:false
           impede que o usuario troque o proprio papel depois. */
        papel: { type: "string", required: false, defaultValue: "paciente", input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 dias
      updateAge: 60 * 60 * 24,
    },
    databaseHooks: {
      user: {
        create: {
          /* A conta nasce no primeiro codigo certo. Quem veio pela tela
             "Entrar" nao manda nome: e-mail sem conta, entao nao cria. */
          before: async (user, ctx) => {
            const pedido = (ctx?.body ?? {}) as { papel?: unknown };
            const papel = pedido.papel ?? "paciente";
            if (!PAPEIS.includes(papel as Papel)) throw new APIError("BAD_REQUEST", { message: "PAPEL_INVALIDO" });
            const nome = typeof user.name === "string" ? user.name.trim() : "";
            if (!nome) throw new APIError("BAD_REQUEST", { message: "SEM_CONTA" });
            if (nome.length > 120 || /[\r\n]/.test(nome)) throw new APIError("BAD_REQUEST", { message: "NOME_INVALIDO" });
            return { data: { ...user, name: nome, papel } };
          },
        },
        update: {
          /* papel nunca muda pela API */
          before: async (dados) => {
            if ("papel" in dados) throw new APIError("BAD_REQUEST", { message: "PAPEL_NAO_MUDA" });
            /* o nome do medico vai no assunto do convite: curto e sem quebra de linha */
            if ("name" in dados) {
              const nome = String(dados.name ?? "").trim();
              if (!nome || nome.length > 120 || /[\r\n]/.test(nome)) throw new APIError("BAD_REQUEST", { message: "NOME_INVALIDO" });
              return { data: { ...dados, name: nome } };
            }
            return { data: dados };
          },
        },
      },
    },
  });
}
