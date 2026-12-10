import { Hono, type Context, type Next } from "hono";
import { bodyLimit } from "hono/body-limit";
import { criaAuth } from "./auth";
import { contas, ErroConta } from "./contas";
import { prontuario } from "./prontuario";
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
  /* resposta da API (dado de saude) nao fica guardada no navegador */
  if (u.pathname.startsWith("/api/")) c.header("Cache-Control", "no-store");
  /* paginas do app: o navegador so carrega o que vem do proprio site, e
     nao fala com mais ninguem (um erro de codigo ou um endereco de fora
     gravado na ficha nao conseguem mandar dado para terceiros).
     blob: e data: sao as texturas do avatar e as fotos de ferida. */
  else
    c.header(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
        "connect-src 'self' blob: data:; font-src 'self'; worker-src 'self' blob:; object-src 'none'; " +
        "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    );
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
/* Quem manda e-mail: no maximo 5 por minuto por destinatario (codigo de
   entrada) ou por medico (convites). Segura spam usando o nosso dominio. */
const limitaEmail = (chave: (c: C) => Promise<string>) => async (c: C, next: Next) => {
  if (c.env.LIMITE_EMAIL) {
    const { success } = await c.env.LIMITE_EMAIL.limit({ key: await chave(c) });
    if (!success) return c.json({ erro: "muitas-tentativas" }, 429);
  }
  await next();
};
app.use(
  "/api/auth/email-otp/*",
  limitaEmail(async (c) => {
    const b = (await c.req.raw.clone().json().catch(() => ({}))) as { email?: unknown };
    return "codigo:" + String(b.email ?? "").trim().toLowerCase();
  }),
);
app.use("/api/medicos/*", limita);
app.use("/api/convites/*", limita);
for (const p of ["sign-in/*", "email-otp/*"])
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
app.post("/api/convites/recusar", async (c) => {
  const b = await corpo<{ token: string }>(c);
  await contas(c.env, origem(c)).recusaPeloLink(String(b.token ?? ""));
  return c.json({ ok: true });
});
app.post("/api/convites/ler", async (c) => {
  const b = await corpo<{ token: string }>(c);
  return c.json(await contas(c.env, origem(c)).leConvite(String(b.token ?? "")));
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
app.post("/api/meus-medicos", limita, async (c) => {
  const b = await corpo<{ codigo: string }>(c);
  const m = await contas(c.env, origem(c)).vinculaPorCodigo(c.get("usuario"), String(b.codigo ?? ""));
  return c.json({ nome: m.nome });
});
app.delete("/api/meus-medicos/:id", async (c) => {
  await contas(c.env, origem(c)).desvinculaMedico(c.get("usuario"), c.req.param("id") ?? "");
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
const porMedico = limitaEmail(async (c) => "medico:" + c.get("usuario").id);
/* nova ficha: nome, e e-mail se quiser convidar ja (o convite conta no limite de e-mails) */
const porMedicoFichas = async (c: C, next: Next) => {
  if (c.env.LIMITE) {
    const { success } = await c.env.LIMITE.limit({ key: "fichas:" + c.get("usuario").id });
    if (!success) return c.json({ erro: "muitas-tentativas" }, 429);
  }
  await next();
};
/* anexos: 30 por minuto por usuario (cada um ate 15 MB) */
const porMedicoArquivos = async (c: C, next: Next) => {
  if (c.env.LIMITE) {
    const { success } = await c.env.LIMITE.limit({ key: "arquivos:" + c.get("usuario").id });
    if (!success) return c.json({ erro: "muitas-tentativas" }, 429);
  }
  await next();
};
app.post("/api/meus-pacientes", porMedicoFichas, async (c) => {
  const b = await corpo<{ nome: string; email: string }>(c);
  const email = String(b.email ?? "").trim();
  const cria = async () => c.json(await contas(c.env, origem(c)).novoPaciente(c.get("usuario"), String(b.nome ?? ""), email || undefined));
  if (!email) return cria();
  let r: Response | undefined;
  const parou = await porMedico(c, async () => {
    r = await cria();
  });
  return parou ?? r!;
});
app.post("/api/meus-pacientes/:id/convite", porMedico, async (c) => {
  const b = await corpo<{ email: string }>(c);
  return c.json(await contas(c.env, origem(c)).convidaPaciente(c.get("usuario"), c.req.param("id") ?? "", String(b.email ?? "")));
});
app.delete("/api/meus-pacientes/:id", async (c) => {
  await contas(c.env, origem(c)).desvinculaPaciente(c.get("usuario").id, c.req.param("id") ?? "");
  return c.json({ ok: true });
});
app.post("/api/convites-enviados/:id/reenviar", porMedico, async (c) => {
  return c.json(await contas(c.env, origem(c)).reenviaConvite(c.get("usuario"), c.req.param("id") ?? ""));
});
app.delete("/api/convites-enviados/:id", async (c) => {
  await contas(c.env, origem(c)).cancelaConvite(c.get("usuario").id, c.req.param("id") ?? "");
  return c.json({ ok: true });
});

/* prontuario: medico com vinculo, ou o proprio paciente (decidido em prontuario.ts) */
app.use("/api/prontuario/*", exigeSessao);
/* 10 chaves de ate ~2 MB cada: 25 MB por pedido e mais que suficiente */
app.put("/api/prontuario/*", bodyLimit({ maxSize: 25 * 1024 * 1024, onError: (c) => c.json({ erro: "grande-demais" }, 413) }));
app.get("/api/prontuario/:id", async (c) => c.json(await prontuario(c.env).le(c.get("usuario"), c.req.param("id") ?? "")));
/* anexo de exame: o arquivo vai cru no corpo, com o tipo no Content-Type */
const ARQ = "/api/prontuario/:id/arquivos/:chave";
app.put(ARQ, porMedicoArquivos, async (c) => {
  await prontuario(c.env).guardaArquivo(c.get("usuario"), c.req.param("id") ?? "", c.req.param("chave") ?? "", c.req.header("content-type") ?? "", await c.req.arrayBuffer());
  return c.json({ ok: true });
});
app.get(ARQ, async (c) => {
  const a = await prontuario(c.env).leArquivo(c.get("usuario"), c.req.param("id"), c.req.param("chave"));
  return new Response(a.corpo, {
    headers: {
      "Content-Type": a.tipo,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "Cache-Control": "no-store",
    },
  });
});
app.put("/api/prontuario/:id", async (c) => {
  const b = await corpo<{ dados: unknown }>(c);
  return c.json(await prontuario(c.env).grava(c.get("usuario"), c.req.param("id") ?? "", b.dados));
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
