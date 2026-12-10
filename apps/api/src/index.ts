import { Hono } from "hono";
import { criaAuth } from "./auth";
import { contas, ErroConta } from "./contas";
import { dadosDo } from "./db";
import type { Env } from "./env";

type Sessao = { id: string; name: string; email: string; papel?: string };
type Vars = { dono: string; usuario: Sessao };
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

app.get("/api/saude", (c) => c.json({ ok: true }));

app.on(["GET", "POST"], "/api/auth/*", (c) => criaAuth(c.env, c.req.raw).handler(c.req.raw));

/* ---------------- sem login ---------------- */

/* o paciente digita o codigo e ve o nome do medico antes de confirmar */
app.get("/api/medicos/:codigo", async (c) => {
  const m = await contas(c.env).medicoPorCodigo(c.req.param("codigo") ?? "");
  return m ? c.json({ nome: m.nome }) : c.json({ erro: "codigo-nao-encontrado" }, 404);
});

/* link de ativacao que o medico manda ao paciente */
app.get("/api/convites/:token", async (c) => {
  const k = await contas(c.env).leConvite(c.req.param("token") ?? "");
  return c.json({ nome: k.nome, email: k.email, medico: k.medico });
});
app.post("/api/convites/:token", async (c) => {
  const b = await c.req.json<{ senha?: unknown }>().catch(() => ({}) as { senha?: unknown });
  if (typeof b.senha !== "string") return c.json({ erro: "senha-curta" }, 400);
  return c.json(await contas(c.env).ativaConta(c.req.param("token") ?? "", b.senha));
});

/* ---------------- com login ---------------- */

/* o usuario vem da sessao, nunca do pedido */
const exigeSessao = async (c: any, next: () => Promise<void>) => {
  const s = await criaAuth(c.env, c.req.raw).api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ erro: "sem-sessao" }, 401);
  c.set("usuario", s.user as Sessao);
  c.set("dono", s.user.id);
  await next();
};
const exigePapel = (papel: "paciente" | "medico") => async (c: any, next: () => Promise<void>) => {
  if ((c.get("usuario") as Sessao).papel !== papel) return c.json({ erro: "so-para-" + papel }, 403);
  await next();
};
app.use("/api/eu", exigeSessao);
app.use("/api/meus-medicos/*", exigeSessao, exigePapel("paciente"));
app.use("/api/meus-medicos", exigeSessao, exigePapel("paciente"));
app.use("/api/meus-pacientes/*", exigeSessao, exigePapel("medico"));
app.use("/api/meus-pacientes", exigeSessao, exigePapel("medico"));
app.use("/api/dados/*", exigeSessao, exigePapel("medico"));

app.get("/api/eu", async (c) => c.json(await contas(c.env).eu(c.get("usuario"))));

/* paciente */
app.get("/api/meus-medicos", async (c) => c.json(await contas(c.env).meusMedicos(c.get("dono"))));
app.post("/api/meus-medicos", async (c) => {
  const b = await c.req.json<{ codigo?: unknown }>().catch(() => ({}) as { codigo?: unknown });
  const m = await contas(c.env).vinculaPorCodigo(c.get("dono"), String(b.codigo ?? ""));
  return c.json({ nome: m.nome });
});
app.post("/api/meus-medicos/:id/aceitar", async (c) => {
  await contas(c.env).aceitaMedico(c.get("dono"), c.req.param("id") ?? "");
  return c.json({ ok: true });
});
app.delete("/api/meus-medicos/:id", async (c) => {
  await contas(c.env).desvinculaMedico(c.get("dono"), c.req.param("id") ?? "");
  return c.json({ ok: true });
});

/* medico */
app.get("/api/meus-pacientes", async (c) => c.json(await contas(c.env).meusPacientes(c.get("dono"))));
app.post("/api/meus-pacientes", async (c) => {
  const b = await c.req.json<{ nome?: unknown; email?: unknown }>().catch(() => ({}) as { nome?: unknown; email?: unknown });
  return c.json(await contas(c.env).adicionaPaciente(c.get("dono"), String(b.nome ?? ""), String(b.email ?? "")));
});
app.post("/api/meus-pacientes/:id/convite", async (c) => {
  return c.json(await contas(c.env).novoConvite(c.get("dono"), c.req.param("id") ?? ""));
});
app.delete("/api/meus-pacientes/:id", async (c) => {
  await contas(c.env).desvinculaPaciente(c.get("dono"), c.req.param("id") ?? "");
  return c.json({ ok: true });
});

/* ---- prontuario antigo (/legacy/), so para medicos ---- */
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

/* API que nao existe: 404 de verdade, nao a pagina do app */
app.all("/api/*", (c) => c.json({ erro: "nao-encontrado" }, 404));

/* todo o resto: o app (React), o prontuario antigo e os modelos 3D */
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

/* erro: mensagem generica; nunca registrar corpo de pedido (dado de paciente) */
app.onError((err, c) => {
  if (err instanceof ErroConta) return c.json({ erro: err.codigo }, err.status);
  const rid = crypto.randomUUID().slice(0, 8);
  console.error(`erro ${rid}: ${err.name} em ${c.req.method} ${new URL(c.req.url).pathname}`);
  return c.json({ erro: "falha-no-servidor", rid }, 500);
});

export default app;
