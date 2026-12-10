import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import type { Env } from "./env";
import { confereSenha, hashSenha } from "./senha";

/* Cadastro aberto? So enquanto nao existe nenhuma conta, ou se
   ALLOW_SIGNUP for "true". */
export async function cadastroAberto(env: Env): Promise<boolean> {
  if (env.ALLOW_SIGNUP === "true") return true;
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM "user"').first<{ n: number }>();
  return !r || r.n === 0;
}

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
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 dias: o medico nao deve ter de entrar todo dia
      updateAge: 60 * 60 * 24,
    },
    databaseHooks: {
      user: {
        create: {
          /* Cadastro fechado: so a primeira conta (a do medico) pode ser
             criada, a menos que ALLOW_SIGNUP seja "true". Equivale ao
             PERMITE_CADASTRO=false do app antigo, mas agora no servidor,
             onde ninguem consegue desligar pelo navegador. */
          before: async (user) => {
            if (!(await cadastroAberto(env))) throw new APIError("FORBIDDEN", { message: "SIGNUP_CLOSED" });
            return { data: user };
          },
        },
      },
    },
  });
}
