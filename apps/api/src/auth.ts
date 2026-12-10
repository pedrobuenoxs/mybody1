import { waitUntil } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { enviaEmail, modelo } from "./email";
import type { Env } from "./env";
import { confereSenha, hashSenha } from "./senha";

export const PAPEIS = ["paciente", "medico"] as const;
export type Papel = (typeof PAPEIS)[number];

/* Uma instancia por requisicao: no Workers o env so existe dentro dela. */
export function criaAuth(env: Env, req: Request) {
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: new URL(req.url).origin,
    basePath: "/api/auth",
    /* o e-mail de confirmacao sai depois da resposta; waitUntil segura o
       Worker vivo ate o envio terminar */
    advanced: { backgroundTasks: { handler: waitUntil } },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      password: { hash: hashSenha, verify: confereSenha },
      /* So entra quem confirmou o e-mail. Sem isto, qualquer um criava
         conta com o e-mail de outra pessoa e tomava o lugar dela. */
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60, // 1 hora
      sendResetPassword: async ({ user, url }) => {
        await enviaEmail(env, {
          para: user.email,
          assunto: "Trocar a senha do MYBODY",
          ...modelo("Trocar a senha", "Recebemos um pedido para trocar a senha da sua conta. O link vale por 1 hora.", "Criar nova senha", url),
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24, // 24 horas
      sendVerificationEmail: async ({ user, url }) => {
        await enviaEmail(env, {
          para: user.email,
          assunto: "Confirme seu e-mail no MYBODY",
          ...modelo(`Olá, ${user.name.split(" ")[0]}`, "Confirme seu e-mail para começar a usar o MYBODY.", "Confirmar e-mail", url),
        });
      },
    },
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
          before: async (user, ctx) => {
            const pedido = (ctx?.body ?? {}) as { papel?: unknown };
            const papel = pedido.papel ?? "paciente";
            if (!PAPEIS.includes(papel as Papel)) throw new APIError("BAD_REQUEST", { message: "PAPEL_INVALIDO" });
            if (typeof user.name !== "string" || user.name.trim().length === 0 || user.name.length > 120)
              throw new APIError("BAD_REQUEST", { message: "NOME_INVALIDO" });
            return { data: { ...user, name: user.name.trim(), papel } };
          },
        },
        update: {
          /* papel nunca muda pela API */
          before: async (dados) => {
            if ("papel" in dados) throw new APIError("BAD_REQUEST", { message: "PAPEL_NAO_MUDA" });
            return { data: dados };
          },
        },
      },
    },
  });
}
