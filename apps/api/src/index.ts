import { Hono } from "hono";
import { cadastroAberto, criaAuth } from "./auth";
import { dadosDo } from "./db";
import type { Env } from "./env";

type Vars = { dono: string };
const app = new Hono<{ Bindings: Env; Variables: Vars }>();

const LIMITE = 5 * 1024 * 1024; // 5 MB por gravacao
const ID_OK = /^[A-Za-z0-9_-]{1,64}$/;

/* Dado de saude nunca trafega sem criptografia: http vira https. */
app.use("*", async (c, next) => {
  const u = new URL(c.req.url);
  if (u.protocol === "http:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") {
    u.protocol = "https:";
    return c.redirect(u.toString(), 301);
  }
  await next();
  c.header("Strict-Transport-Security", "max-age=31536000");
});

/* Fase 1: o app e o antigo, servido em /legacy/. */
app.get("/", (c) => c.redirect("/legacy/", 302));

app.get("/api/saude", (c) => c.json({ ok: true }));

/* a tela de entrada pergunta isto para saber se oferece "criar conta" */
app.get("/api/cadastro", async (c) => c.json({ aberto: await cadastroAberto(c.env) }));

app.on(["GET", "POST"], "/api/auth/*", (c) => criaAuth(c.env, c.req.raw).handler(c.req.raw));

/* daqui para baixo, so com sessao; o dono vem da sessao, nunca do pedido */
app.use("/api/dados/*", async (c, next) => {
  const s = await criaAuth(c.env, c.req.raw).api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ erro: "sem-sessao" }, 401);
  c.set("dono", s.user.id);
  await next();
});

async function corpo(req: Request): Promise<{ dados: Record<string, unknown>; merge: boolean } | null> {
  const txt = await req.text();
  if (txt.length > LIMITE) return null;
  let o: { dados?: unknown; merge?: unknown };
  try {
    o = JSON.parse(txt);
  } catch {
    return null;
  }
  if (!o || typeof o.dados !== "object" || o.dados === null || Array.isArray(o.dados)) return null;
  return { dados: o.dados as Record<string, unknown>, merge: o.merge === true };
}

app.get("/api/dados/registro", async (c) => {
  const d = await dadosDo(c.env, c.get("dono")).lerRegistro();
  return c.json({ existe: d !== null, dados: d });
});
app.put("/api/dados/registro", async (c) => {
  const b = await corpo(c.req.raw);
  if (!b) return c.json({ erro: "pedido-invalido" }, 400);
  await dadosDo(c.env, c.get("dono")).gravarRegistro(b.dados, b.merge);
  return c.json({ ok: true });
});
app.delete("/api/dados/registro", async (c) => {
  await dadosDo(c.env, c.get("dono")).apagarDados();
  return c.json({ ok: true });
});
app.delete("/api/dados/conta", async (c) => {
  await dadosDo(c.env, c.get("dono")).apagarConta();
  return c.json({ ok: true });
});

app.get("/api/dados/pacientes", async (c) => {
  return c.json(await dadosDo(c.env, c.get("dono")).listarPacientes());
});
app.put("/api/dados/pacientes/:id", async (c) => {
  const id = c.req.param("id") ?? "";
  if (!ID_OK.test(id)) return c.json({ erro: "id-invalido" }, 400);
  const b = await corpo(c.req.raw);
  if (!b) return c.json({ erro: "pedido-invalido" }, 400);
  await dadosDo(c.env, c.get("dono")).gravarPaciente(id, b.dados, b.merge);
  return c.json({ ok: true });
});
app.delete("/api/dados/pacientes/:id", async (c) => {
  const id = c.req.param("id") ?? "";
  if (!ID_OK.test(id)) return c.json({ erro: "id-invalido" }, 400);
  await dadosDo(c.env, c.get("dono")).apagarPaciente(id);
  return c.json({ ok: true });
});

/* todo o resto: arquivos do site (app antigo, modelos 3D) */
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

/* erro: mensagem generica; nunca registrar corpo de pedido (dado de paciente) */
app.onError((err, c) => {
  const rid = crypto.randomUUID().slice(0, 8);
  console.error(`erro ${rid}: ${err.name} em ${c.req.method} ${new URL(c.req.url).pathname}`);
  return c.json({ erro: "falha-no-servidor", rid }, 500);
});

export default app;
