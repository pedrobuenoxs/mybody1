import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import { CAIXA_DE_TESTE } from "../src/email";
import type { Env } from "../src/env";

/* Contas de paciente e medico e o vinculo entre eles.
   Regras que estes testes protegem:
   - so entra quem confirmou o e-mail;
   - o papel (paciente / medico) nao muda depois de criado;
   - o vinculo so nasce de um gesto do PACIENTE (codigo, aceite, link);
   - o medico nunca ve o link do convite nem descobre quem tem conta;
   - o medico so ve paciente vinculado;
   - o link do e-mail vale uma vez so, e so para aquele e-mail. */

const BASE = "https://mybody.test";
let n = 0;
const unico = (p: string) => `${p}${++n}-${Date.now()}@teste.dev`;
/* cada pedido vem de um "IP" diferente, para o limite por IP nao atrapalhar */
let ip = 0;
const ipNovo = () => `10.0.${Math.floor(++ip / 250)}.${ip % 250}`;

type Op = { method?: string; body?: unknown; cookie?: string; ip?: string };
async function bruto(caminho: string, op: Op = {}) {
  const h = new Headers({ Origin: BASE, "cf-connecting-ip": op.ip ?? ipNovo() });
  if (op.body !== undefined) h.set("Content-Type", "application/json");
  if (op.cookie) h.set("Cookie", op.cookie);
  return app.fetch(
    new Request(BASE + caminho, {
      method: op.method ?? "GET",
      headers: h,
      body: op.body === undefined ? undefined : JSON.stringify(op.body),
      redirect: "manual",
    }),
    env as unknown as Env,
  );
}
const cookieDe = (r: Response) =>
  r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
async function chama(caminho: string, op: Op = {}) {
  const r = await bruto(caminho, op);
  const txt = await r.text();
  let json: any = null;
  try {
    json = JSON.parse(txt);
  } catch {}
  return { status: r.status, json, cookie: cookieDe(r), headers: r.headers };
}

/* o ultimo e-mail que "saiu" para este endereco, e o link dentro dele */
function linkDoEmail(para: string): string {
  const e = [...CAIXA_DE_TESTE].reverse().find((x) => x.para === para);
  if (!e) throw new Error("nenhum e-mail para " + para);
  return e.texto.match(/: (https:\/\/\S+)/)![1]!;
}
const tokenDoConvite = (para: string) => linkDoEmail(para).split("#")[1]!;
const abreLink = (para: string) => bruto(linkDoEmail(para).slice(BASE.length));

/* cria a conta e confirma o e-mail pelo link (como a pessoa faria) */
async function cria(papel: "medico" | "paciente", nome: string = papel, email = unico(papel)) {
  const r = await chama("/api/auth/sign-up/email", { method: "POST", body: { email, password: "senha-segura-1", name: nome, papel } });
  expect(r.status).toBe(200);
  const cookie = cookieDe(await abreLink(email));
  expect(cookie).toContain("session_token");
  const eu = await chama("/api/eu", { cookie });
  return { cookie, email, id: eu.json.id as string };
}
const entra = (email: string, password: string) =>
  chama("/api/auth/sign-in/email", { method: "POST", body: { email, password } });
const codigoDe = async (m: { cookie: string }) => (await chama("/api/eu", { cookie: m.cookie })).json.codigo as string;

describe("criar conta", () => {
  it("so entra depois de confirmar o e-mail", async () => {
    const email = unico("confirma");
    await chama("/api/auth/sign-up/email", { method: "POST", body: { email, password: "senha-segura-1", name: "Lia", papel: "paciente" } });
    expect((await entra(email, "senha-segura-1")).status).toBe(403);
    await abreLink(email);
    expect((await entra(email, "senha-segura-1")).status).toBe(200);
  });

  it("medico ganha um codigo curto e estavel", async () => {
    const m = await cria("medico", "Dra. Ana");
    const e1 = await chama("/api/eu", { cookie: m.cookie });
    expect(e1.json).toMatchObject({ papel: "medico", nome: "Dra. Ana" });
    expect(e1.json.codigo).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(await codigoDe(m)).toBe(e1.json.codigo);
  });

  it("paciente e o padrao, papel inventado e recusado, e o papel nao muda depois", async () => {
    const email = unico("sem-papel");
    await chama("/api/auth/sign-up/email", { method: "POST", body: { email, password: "senha-segura-1", name: "x" } });
    const cookie = cookieDe(await abreLink(email));
    expect((await chama("/api/eu", { cookie })).json.papel).toBe("paciente");

    const ruim = await chama("/api/auth/sign-up/email", {
      method: "POST",
      body: { email: unico("admin"), password: "senha-segura-1", name: "x", papel: "admin" },
    });
    expect(ruim.status).toBe(400);

    await chama("/api/auth/update-user", { method: "POST", cookie, body: { papel: "medico" } });
    expect((await chama("/api/eu", { cookie })).json.papel).toBe("paciente");
  });

  it("esqueci a senha: o link do e-mail troca a senha uma vez", async () => {
    const p = await cria("paciente");
    await chama("/api/auth/request-password-reset", { method: "POST", body: { email: p.email, redirectTo: "/nova-senha" } });
    const abre = await abreLink(p.email);
    const token = new URL(abre.headers.get("location")!, BASE).searchParams.get("token")!;
    expect(token).toBeTruthy();
    const troca = await chama("/api/auth/reset-password", { method: "POST", body: { token, newPassword: "senha-nova-123" } });
    expect(troca.status).toBe(200);
    expect((await entra(p.email, "senha-segura-1")).status).toBe(401);
    expect((await entra(p.email, "senha-nova-123")).status).toBe(200);
    expect((await chama("/api/auth/reset-password", { method: "POST", body: { token, newPassword: "outra-senha-99" } })).status).toBe(400);
  });
});

describe("paciente se vincula pelo codigo do medico", () => {
  it("mostra o nome do medico, vincula, e o medico passa a ver", async () => {
    const m = await cria("medico", "Dr. Bruno");
    const codigo = await codigoDe(m);
    const p = await cria("paciente", "Carla");

    expect((await chama(`/api/medicos/${codigo.toLowerCase()}`)).json).toEqual({ nome: "Dr. Bruno" });
    expect((await chama("/api/medicos/ZZZZZZ")).status).toBe(404);

    expect((await chama("/api/meus-medicos", { method: "POST", cookie: p.cookie, body: { codigo } })).json).toEqual({ nome: "Dr. Bruno" });
    expect((await chama("/api/meus-medicos", { cookie: p.cookie })).json.medicos).toMatchObject([{ nome: "Dr. Bruno" }]);
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json.pacientes).toMatchObject([{ nome: "Carla", email: p.email }]);

    /* o paciente desfaz, e o medico deixa de ver */
    await chama(`/api/meus-medicos/${m.id}`, { method: "DELETE", cookie: p.cookie });
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json.pacientes).toEqual([]);
  });

  it("paciente pode ter mais de um medico", async () => {
    const p = await cria("paciente");
    for (const nome of ["Dr. Um", "Dr. Dois"]) {
      const codigo = await codigoDe(await cria("medico", nome));
      await chama("/api/meus-medicos", { method: "POST", cookie: p.cookie, body: { codigo } });
    }
    expect((await chama("/api/meus-medicos", { cookie: p.cookie })).json.medicos).toHaveLength(2);
  });
});

describe("medico convida o paciente pelo e-mail", () => {
  it("e-mail sem conta: o paciente cria a conta pelo link e ja fica vinculado", async () => {
    const m = await cria("medico", "Dra. Eva");
    const email = unico("novo");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Davi", email: email.toUpperCase() } });
    expect(r.json).toEqual({ situacao: "convite-enviado" });

    const token = tokenDoConvite(email);
    expect(linkDoEmail(email)).toBe(`${BASE}/convite#${token}`);

    /* o medico ve o convite que mandou, mas nao o link, e ainda nao ve paciente */
    const lista = (await chama("/api/meus-pacientes", { cookie: m.cookie })).json;
    expect(lista.pacientes).toEqual([]);
    expect(lista.convites).toMatchObject([{ nome: "Davi", email, expirado: false }]);
    expect(JSON.stringify(lista)).not.toContain(token);

    expect((await chama("/api/convites/ler", { method: "POST", body: { token } })).json).toEqual({
      medico: "Dra. Eva",
      nome: "Davi",
      email,
      temConta: false,
    });
    expect((await chama("/api/convites/criar-conta", { method: "POST", body: { token, nome: "Davi", senha: "curta" } })).status).toBe(400);
    expect((await chama("/api/convites/criar-conta", { method: "POST", body: { token, nome: "Davi", senha: "senha-do-davi-1" } })).status).toBe(200);
    /* link usado nao serve de novo */
    expect((await chama("/api/convites/criar-conta", { method: "POST", body: { token, nome: "X", senha: "outra-senha-99" } })).status).toBe(409);

    const login = await entra(email, "senha-do-davi-1");
    expect(login.status).toBe(200);
    expect((await chama("/api/eu", { cookie: login.cookie })).json).toMatchObject({ papel: "paciente", nome: "Davi" });
    expect((await chama("/api/meus-medicos", { cookie: login.cookie })).json.medicos).toMatchObject([{ nome: "Dra. Eva" }]);
    const depois = (await chama("/api/meus-pacientes", { cookie: m.cookie })).json;
    expect(depois.pacientes).toMatchObject([{ nome: "Davi" }]);
    expect(depois.convites).toEqual([]);
  });

  it("e-mail com conta: mesma resposta ao medico, e ele so ve depois do aceite do paciente", async () => {
    const m = await cria("medico", "Dr. Gil");
    const p = await cria("paciente", "Hana");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "outro nome", email: p.email } });
    expect(r.json).toEqual({ situacao: "convite-enviado" });
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json.pacientes).toEqual([]);

    const meus = (await chama("/api/meus-medicos", { cookie: p.cookie })).json;
    expect(meus.medicos).toEqual([]);
    expect(meus.convites).toMatchObject([{ medico: "Dr. Gil" }]);

    expect((await chama(`/api/convites-recebidos/${meus.convites[0].id}/aceitar`, { method: "POST", cookie: p.cookie })).status).toBe(200);
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json.pacientes).toMatchObject([{ nome: "Hana" }]);
    expect((await chama("/api/meus-medicos", { cookie: p.cookie })).json.convites).toEqual([]);
  });

  it("paciente com conta aceita pelo link do e-mail, mas so logado com aquele e-mail", async () => {
    const m = await cria("medico");
    const p = await cria("paciente");
    const outro = await cria("paciente");
    await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Ivo", email: p.email } });
    const token = tokenDoConvite(p.email);

    expect((await chama("/api/convites/ler", { method: "POST", body: { token } })).json.temConta).toBe(true);
    /* quem tem conta nao cria outra por cima */
    expect((await chama("/api/convites/criar-conta", { method: "POST", body: { token, nome: "x", senha: "senha-segura-9" } })).status).toBe(409);

    expect((await chama("/api/convites/aceitar", { method: "POST", body: { token } })).status).toBe(401);
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: outro.cookie, body: { token } })).status).toBe(403);
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: p.cookie, body: { token } })).status).toBe(200);
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json.pacientes).toHaveLength(1);
  });

  it("paciente recusa o convite, e o medico continua sem ver", async () => {
    const m = await cria("medico");
    const p = await cria("paciente");
    await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Jo", email: p.email } });
    const id = (await chama("/api/meus-medicos", { cookie: p.cookie })).json.convites[0].id;
    await chama(`/api/convites-recebidos/${id}`, { method: "DELETE", cookie: p.cookie });
    expect((await chama(`/api/convites-recebidos/${id}/aceitar`, { method: "POST", cookie: p.cookie })).status).toBe(404);
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json.pacientes).toEqual([]);
  });

  it("reenviar troca o link: o antigo deixa de abrir; token inventado nao abre", async () => {
    const m = await cria("medico");
    const email = unico("dois-links");
    await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Fia", email } });
    const t1 = tokenDoConvite(email);
    const id = (await chama("/api/meus-pacientes", { cookie: m.cookie })).json.convites[0].id;
    expect((await chama(`/api/convites-enviados/${id}/reenviar`, { method: "POST", cookie: m.cookie })).json).toEqual({ situacao: "convite-enviado" });
    const t2 = tokenDoConvite(email);
    expect(t2).not.toBe(t1);
    expect((await chama("/api/convites/ler", { method: "POST", body: { token: t1 } })).status).toBe(404);
    expect((await chama("/api/convites/ler", { method: "POST", body: { token: t2 } })).status).toBe(200);
    expect((await chama("/api/convites/ler", { method: "POST", body: { token: "inventado" } })).status).toBe(404);
    expect((await chama("/api/convites/ler", { method: "POST", body: {} })).status).toBe(404);
  });

  it("dois toques no mesmo link ao mesmo tempo criam uma conta so", async () => {
    const m = await cria("medico");
    const email = unico("corrida");
    await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Gui", email } });
    const token = tokenDoConvite(email);
    const [a, b] = await Promise.all(
      ["senha-primeira-1", "senha-segunda-2"].map((senha) =>
        chama("/api/convites/criar-conta", { method: "POST", body: { token, nome: "Gui", senha } }),
      ),
    );
    expect([a!.status, b!.status].sort()).toEqual([200, 409]);
    const { results } = await (env as unknown as Env).DB.prepare(
      `SELECT a.id FROM account a JOIN "user" u ON u.id = a."userId" WHERE u.email = ?`,
    )
      .bind(email)
      .all();
    expect(results).toHaveLength(1);
  });

  it("campos grandes demais e e-mail torto sao recusados", async () => {
    const m = await cria("medico");
    const manda = (nome: string, email: string) =>
      chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome, email } });
    expect((await manda("x".repeat(121), unico("longo"))).json.erro).toBe("nome-longo");
    expect((await manda("", unico("vazio"))).json.erro).toBe("nome-obrigatorio");
    expect((await manda("Ok", "sem-arroba")).json.erro).toBe("email-invalido");
    expect((await manda("Ok", "a".repeat(250) + "@x.dev")).json.erro).toBe("email-invalido");
  });
});

describe("cada um no seu lado", () => {
  it("medico nao ve nem mexe no convite de outro medico", async () => {
    const m1 = await cria("medico");
    const m2 = await cria("medico");
    await chama("/api/meus-pacientes", { method: "POST", cookie: m1.cookie, body: { nome: "Jo", email: unico("jo") } });
    const id = (await chama("/api/meus-pacientes", { cookie: m1.cookie })).json.convites[0].id;
    expect((await chama("/api/meus-pacientes", { cookie: m2.cookie })).json).toEqual({ pacientes: [], convites: [] });
    expect((await chama(`/api/convites-enviados/${id}/reenviar`, { method: "POST", cookie: m2.cookie })).status).toBe(404);
    await chama(`/api/convites-enviados/${id}`, { method: "DELETE", cookie: m2.cookie });
    expect((await chama("/api/meus-pacientes", { cookie: m1.cookie })).json.convites).toHaveLength(1);
  });

  it("medico nao tira o paciente de outro medico", async () => {
    const m1 = await cria("medico");
    const m2 = await cria("medico");
    const p = await cria("paciente");
    await chama("/api/meus-medicos", { method: "POST", cookie: p.cookie, body: { codigo: await codigoDe(m1) } });
    await chama(`/api/meus-pacientes/${p.id}`, { method: "DELETE", cookie: m2.cookie });
    expect((await chama("/api/meus-pacientes", { cookie: m1.cookie })).json.pacientes).toHaveLength(1);
  });

  it("medico nao vira paciente de outro medico", async () => {
    const m1 = await cria("medico");
    const m2 = await cria("medico");
    expect((await chama("/api/meus-medicos", { method: "POST", cookie: m2.cookie, body: { codigo: await codigoDe(m1) } })).status).toBe(403);
    await chama("/api/meus-pacientes", { method: "POST", cookie: m1.cookie, body: { nome: "x", email: m2.email } });
    const token = tokenDoConvite(m2.email);
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: m2.cookie, body: { token } })).status).toBe(403);
  });

  it("paciente nao usa rota de medico; medico nao usa rota de paciente; sem login, nada", async () => {
    const m = await cria("medico");
    const p = await cria("paciente");
    expect((await chama("/api/meus-pacientes", { cookie: p.cookie })).status).toBe(403);
    expect((await chama("/api/convites-enviados/x/reenviar", { method: "POST", cookie: p.cookie })).status).toBe(403);
    expect((await chama("/api/meus-medicos", { cookie: m.cookie })).status).toBe(403);
    expect((await chama("/api/convites-recebidos/x/aceitar", { method: "POST", cookie: m.cookie })).status).toBe(403);
    expect((await chama("/api/meus-pacientes")).status).toBe(401);
    expect((await chama("/api/meus-medicos")).status).toBe(401);
    expect((await chama("/api/eu")).status).toBe(401);
  });

  it("cookie inventado nao abre", async () => {
    expect((await chama("/api/meus-pacientes", { cookie: "better-auth.session_token=inventado" })).status).toBe(401);
  });
});

describe("protecoes gerais", () => {
  it("http vira https (dado de saude nao trafega aberto)", async () => {
    const r = await app.fetch(new Request("http://mybody.test/api/meus-pacientes"), env as unknown as Env);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe("https://mybody.test/api/meus-pacientes");
  });

  it("links com token nao vazam pelo Referer", async () => {
    expect((await chama("/api/saude")).headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("rota de API que nao existe da 404, nao a pagina do app", async () => {
    expect((await chama("/api/dados/pacientes")).status).toBe(404);
  });

  it("muitas tentativas do mesmo IP param no limite", async () => {
    const ip = "10.99.99.99";
    const r: number[] = [];
    for (let i = 0; i < 35; i++) r.push((await chama("/api/medicos/ZZZZZZ", { ip })).status);
    expect(r.slice(0, 30).every((s) => s === 404)).toBe(true);
    expect(r).toContain(429);
  });
});
