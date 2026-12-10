import { Hono, type Context, type Next } from "hono";
import { criaAuth } from "./auth";
import { contas, ErroConta } from "./contas";
import type { Env } from "./env";

type Sessao = { id: string; name: string; email: string; emailVerified: boolean; papel?: string };
type Vars = { usuario: Sessao };
type C = Context<{ Bindings: Env; Variables: Vars }>;
const app = new Hono<{ Bindings: Env; Variables: Vars }>();

const origem = (c: C) => new URL(c.req.url).origin;
const corpo = async <T,>(c: C): Promise<Partial<T>> => (await c.req.json<T>().catch(() => ({}))) ?? {};

/* Dado de saude nunca trafega sem criptografia: http vira https. */
app.use("*", async (c, next) => {
  const u = new URL(c.req.url);
  if (u.protocol === "http:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") {
    u.protocol = "https:";
    return c.redirect(u.toString(), 301);
  }
  await next();
  c.header("Strict-Transport-Security", "max-age=31536000");
  /* links com token (convite, senha) nao vazam para outros sites */
  c.header("Referrer-Policy", "no-referrer");
});

/* Rotas publicas e de senha: no maximo N pedidos por minuto por IP
   (binding LIMITE no wrangler.jsonc). Segura quem tenta adivinhar codigo
   de medico, link de convite ou senha. */
const limita = async (c: C, next: Next) => {
  if (c.env.LIMITE) {
    const ip = c.req.header("cf-connecting-ip") ?? "sem-ip";
    const { success } = await c.env.LIMITE.limit({ key: ip });
    if (!success) return c.json({ erro: "muitas-tentativas" }, 429);
  }
  await next();
};
app.use("/api/medicos/*", limita);
app.use("/api/convites/*", limita);
for (const p of ["sign-in/*", "sign-up/*", "request-password-reset", "reset-password", "send-verification-email"])
  app.use(`/api/auth/${p}`, limita);

app.get("/api/saude", (c) => c.json({ ok: true }));

app.on(["GET", "POST"], "/api/auth/*", (c) => criaAuth(c.env, c.req.raw).handler(c.req.raw));

/* ---------------- sem login ---------------- */

/* o paciente digita o codigo e ve o nome do medico antes de confirmar */
app.get("/api/medicos/:codigo", async (c) => {
  const m = await contas(c.env, origem(c)).medicoPorCodigo(c.req.param("codigo") ?? "");
  return m ? c.json({ nome: m.nome }) : c.json({ erro: "codigo-nao-encontrado" }, 404);
});

/* link do convite (o token vem no corpo, nunca na URL) */
app.post("/api/convites/ler", async (c) => {
  const b = await corpo<{ token: string }>(c);
  return c.json(await contas(c.env, origem(c)).leConvite(String(b.token ?? "")));
});
app.post("/api/convites/criar-conta", async (c) => {
  const b = await corpo<{ token: string; nome: string; senha: string }>(c);
  return c.json(await contas(c.env, origem(c)).criaContaPeloLink(String(b.token ?? ""), String(b.nome ?? ""), String(b.senha ?? "")));
});

/* ---------------- com login ---------------- */

/* o usuario vem da sessao, nunca do pedido */
const exigeSessao = async (c: C, next: Next) => {
  const s = await criaAuth(c.env, c.req.raw).api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ erro: "sem-sessao" }, 401);
  c.set("usuario", s.user as unknown as Sessao);
  await next();
};
const exigePapel = (papel: "paciente" | "medico") => async (c: C, next: Next) => {
  if (c.get("usuario").papel !== papel) return c.json({ erro: "so-para-" + papel }, 403);
  await next();
};
app.use("/api/eu", exigeSessao);
app.use("/api/convites/aceitar", exigeSessao);
for (const p of ["/api/meus-medicos", "/api/meus-medicos/*", "/api/convites-recebidos/*"]) app.use(p, exigeSessao, exigePapel("paciente"));
for (const p of ["/api/meus-pacientes", "/api/meus-pacientes/*", "/api/convites-enviados/*"]) app.use(p, exigeSessao, exigePapel("medico"));

app.get("/api/eu", async (c) => c.json(await contas(c.env, origem(c)).eu(c.get("usuario"))));

/* aceitar pelo link do e-mail, ja logado */
app.post("/api/convites/aceitar", async (c) => {
  const b = await corpo<{ token: string }>(c);
  await contas(c.env, origem(c)).aceitaPeloLink(c.get("usuario"), String(b.token ?? ""));
  return c.json({ ok: true });
});

/* paciente */
app.get("/api/meus-medicos", async (c) => c.json(await contas(c.env, origem(c)).meusMedicos(c.get("usuario"))));
app.post("/api/meus-medicos", async (c) => {
  const b = await corpo<{ codigo: string }>(c);
  const m = await contas(c.env, origem(c)).vinculaPorCodigo(c.get("usuario"), String(b.codigo ?? ""));
  return c.json({ nome: m.nome });
});
app.delete("/api/meus-medicos/:id", async (c) => {
  await contas(c.env, origem(c)).desvinculaMedico(c.get("usuario").id, c.req.param("id") ?? "");
  return c.json({ ok: true });
});
app.post("/api/convites-recebidos/:id/aceitar", async (c) => {
  await contas(c.env, origem(c)).aceitaConviteNoApp(c.get("usuario"), c.req.param("id") ?? "");
  return c.json({ ok: true });
});
app.delete("/api/convites-recebidos/:id", async (c) => {
  await contas(c.env, origem(c)).recusaConvite(c.get("usuario"), c.req.param("id") ?? "");
  return c.json({ ok: true });
});

/* medico */
app.get("/api/meus-pacientes", async (c) => c.json(await contas(c.env, origem(c)).meusPacientes(c.get("usuario").id)));
app.post("/api/meus-pacientes", async (c) => {
  const b = await corpo<{ nome: string; email: string }>(c);
  return c.json(await contas(c.env, origem(c)).convidaPaciente(c.get("usuario"), String(b.nome ?? ""), String(b.email ?? "")));
});
app.delete("/api/meus-pacientes/:id", async (c) => {
  await contas(c.env, origem(c)).desvinculaPaciente(c.get("usuario").id, c.req.param("id") ?? "");
  return c.json({ ok: true });
});
app.post("/api/convites-enviados/:id/reenviar", async (c) => {
  return c.json(await contas(c.env, origem(c)).reenviaConvite(c.get("usuario"), c.req.param("id") ?? ""));
});
app.delete("/api/convites-enviados/:id", async (c) => {
  await contas(c.env, origem(c)).cancelaConvite(c.get("usuario").id, c.req.param("id") ?? "");
  return c.json({ ok: true });
});

/* API que nao existe: 404 de verdade, nao a pagina do app */
app.all("/api/*", (c) => c.json({ erro: "nao-encontrado" }, 404));

/* todo o resto: o app (React) */
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

/* erro: mensagem generica; nunca registrar corpo de pedido (dado de paciente) */
app.onError((err, c) => {
  if (err instanceof ErroConta) return c.json({ erro: err.codigo }, err.status);
  const rid = crypto.randomUUID().slice(0, 8);
  console.error(`erro ${rid}: ${err.name} em ${c.req.method} ${new URL(c.req.url).pathname}`);
  return c.json({ erro: "falha-no-servidor", rid }, 500);
});

export default app;
