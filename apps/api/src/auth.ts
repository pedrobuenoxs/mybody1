import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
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
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      password: { hash: hashSenha, verify: confereSenha },
    },
    user: {
      additionalFields: {
        /* escolhido na tela de criar conta: "Sou paciente" / "Sou medico" */
        papel: { type: "string", required: false, defaultValue: "paciente", input: true },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 dias
      updateAge: 60 * 60 * 24,
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const papel = (user as { papel?: unknown }).papel ?? "paciente";
            if (!PAPEIS.includes(papel as Papel)) throw new APIError("BAD_REQUEST", { message: "PAPEL_INVALIDO" });
            return { data: { ...user, papel } };
          },
        },
      },
    },
  });
}
