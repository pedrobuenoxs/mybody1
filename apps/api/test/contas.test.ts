import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import type { Env } from "../src/env";

/* Contas de paciente e medico e o vinculo entre eles.
   Regras que estes testes protegem:
   - o medico so ve paciente com vinculo ATIVO;
   - pedido do medico a paciente que ja tem conta so vale depois do aceite;
   - o link de ativacao vale uma vez so, e so o paciente certo ativa;
   - paciente nao usa rotas de medico, e vice-versa. */

const BASE = "https://mybody.test";
let n = 0;
const unico = (p: string) => `${p}${++n}-${Date.now()}@teste.dev`;

async function chama(caminho: string, op: { method?: string; body?: unknown; cookie?: string } = {}) {
  const h = new Headers({ Origin: BASE });
  if (op.body !== undefined) h.set("Content-Type", "application/json");
  if (op.cookie) h.set("Cookie", op.cookie);
  const r = await app.fetch(
    new Request(BASE + caminho, {
      method: op.method ?? "GET",
      headers: h,
      body: op.body === undefined ? undefined : JSON.stringify(op.body),
    }),
    env as unknown as Env,
  );
  const txt = await r.text();
  let json: any = null;
  try {
    json = JSON.parse(txt);
  } catch {}
  return { status: r.status, json, cookie: r.headers.get("set-cookie")?.split(";")[0] ?? "" };
}

async function cria(papel: "medico" | "paciente", nome: string = papel) {
  const email = unico(papel);
  const r = await chama("/api/auth/sign-up/email", { method: "POST", body: { email, password: "senha-segura-1", name: nome, papel } });
  expect(r.status).toBe(200);
  return { cookie: r.cookie, email, id: r.json.user.id as string };
}
const entra = (email: string, password: string) =>
  chama("/api/auth/sign-in/email", { method: "POST", body: { email, password } });

describe("criar conta", () => {
  it("medico ganha um codigo curto e estavel", async () => {
    const m = await cria("medico", "Dra. Ana");
    const e1 = await chama("/api/eu", { cookie: m.cookie });
    expect(e1.json).toMatchObject({ papel: "medico", nome: "Dra. Ana" });
    expect(e1.json.codigo).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    const e2 = await chama("/api/eu", { cookie: m.cookie });
    expect(e2.json.codigo).toBe(e1.json.codigo);
  });

  it("paciente e o papel padrao, e papel inventado e recusado", async () => {
    const r = await chama("/api/auth/sign-up/email", {
      method: "POST",
      body: { email: unico("sem-papel"), password: "senha-segura-1", name: "x" },
    });
    expect((await chama("/api/eu", { cookie: r.cookie })).json.papel).toBe("paciente");
    const ruim = await chama("/api/auth/sign-up/email", {
      method: "POST",
      body: { email: unico("admin"), password: "senha-segura-1", name: "x", papel: "admin" },
    });
    expect(ruim.status).toBe(400);
  });
});

describe("paciente se vincula pelo codigo do medico", () => {
  it("mostra o nome do medico, vincula ja ativo, e o medico passa a ver", async () => {
    const m = await cria("medico", "Dr. Bruno");
    const codigo = (await chama("/api/eu", { cookie: m.cookie })).json.codigo as string;
    const p = await cria("paciente", "Carla");

    expect((await chama(`/api/medicos/${codigo.toLowerCase()}`)).json).toEqual({ nome: "Dr. Bruno" });
    expect((await chama("/api/medicos/ZZZZZZ")).status).toBe(404);

    expect((await chama("/api/meus-medicos", { method: "POST", cookie: p.cookie, body: { codigo } })).json).toEqual({ nome: "Dr. Bruno" });
    expect((await chama("/api/meus-medicos", { cookie: p.cookie })).json).toMatchObject([{ nome: "Dr. Bruno", status: "ativo" }]);
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json).toMatchObject([{ nome: "Carla", status: "ativo", ativada: true }]);

    /* o paciente desfaz, e o medico deixa de ver */
    await chama(`/api/meus-medicos/${m.id}`, { method: "DELETE", cookie: p.cookie });
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json).toEqual([]);
  });

  it("paciente pode ter mais de um medico", async () => {
    const m1 = await cria("medico", "Dr. Um");
    const m2 = await cria("medico", "Dr. Dois");
    const p = await cria("paciente");
    for (const m of [m1, m2]) {
      const codigo = (await chama("/api/eu", { cookie: m.cookie })).json.codigo;
      await chama("/api/meus-medicos", { method: "POST", cookie: p.cookie, body: { codigo } });
    }
    expect((await chama("/api/meus-medicos", { cookie: p.cookie })).json).toHaveLength(2);
  });
});

describe("medico cadastra o paciente pelo e-mail", () => {
  it("e-mail novo: cria a conta, o paciente ativa pelo link e entra", async () => {
    const m = await cria("medico", "Dra. Eva");
    const email = unico("novo");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Davi", email: email.toUpperCase() } });
    expect(r.json.situacao).toBe("conta-criada");
    const token = r.json.token as string;

    /* antes de ativar: o medico ja trabalha; o paciente ainda nao entra */
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json).toMatchObject([{ nome: "Davi", status: "ativo", ativada: false }]);
    expect((await entra(email, "qualquer-coisa")).status).toBe(401);

    /* o paciente abre o link */
    expect((await chama(`/api/convites/${token}`)).json).toEqual({ nome: "Davi", email, medico: "Dra. Eva" });
    expect((await chama(`/api/convites/${token}`, { method: "POST", body: { senha: "curta" } })).status).toBe(400);
    expect((await chama(`/api/convites/${token}`, { method: "POST", body: { senha: "senha-do-davi-1" } })).status).toBe(200);

    /* link usado nao serve de novo */
    expect((await chama(`/api/convites/${token}`, { method: "POST", body: { senha: "outra-senha-99" } })).status).toBe(409);

    const login = await entra(email, "senha-do-davi-1");
    expect(login.status).toBe(200);
    expect((await chama("/api/eu", { cookie: login.cookie })).json).toMatchObject({ papel: "paciente", nome: "Davi" });
    expect((await chama("/api/meus-medicos", { cookie: login.cookie })).json).toMatchObject([{ nome: "Dra. Eva", status: "ativo" }]);
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json).toMatchObject([{ ativada: true }]);
  });

  it("o paciente nao consegue criar conta por cima da que o medico criou", async () => {
    const m = await cria("medico");
    const email = unico("tomado");
    await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Eli", email } });
    const r = await chama("/api/auth/sign-up/email", { method: "POST", body: { email, password: "senha-segura-1", name: "intruso", papel: "paciente" } });
    expect(r.status).not.toBe(200);
  });

  it("link novo invalida o anterior quando a conta e ativada, e token inventado nao abre", async () => {
    const m = await cria("medico");
    const email = unico("dois-links");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Fia", email } });
    const t2 = (await chama(`/api/meus-pacientes/${r.json.id}/convite`, { method: "POST", cookie: m.cookie })).json.token;
    expect((await chama(`/api/convites/${t2}`, { method: "POST", body: { senha: "senha-segura-2" } })).status).toBe(200);
    expect((await chama(`/api/convites/${r.json.token}`)).status).toBe(409);
    expect((await chama(`/api/meus-pacientes/${r.json.id}/convite`, { method: "POST", cookie: m.cookie })).status).toBe(409);
    expect((await chama("/api/convites/inventado")).status).toBe(404);
  });

  it("paciente que ja tem conta: vira pedido, e o medico so ve depois do aceite", async () => {
    const m = await cria("medico", "Dr. Gil");
    const p = await cria("paciente", "Hana");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "outro nome", email: p.email } });
    expect(r.json).toMatchObject({ situacao: "pedido-enviado" });
    expect(r.json.token).toBeUndefined();

    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json).toMatchObject([{ status: "pendente" }]);
    expect((await chama("/api/meus-medicos", { cookie: p.cookie })).json).toMatchObject([{ nome: "Dr. Gil", status: "pendente", criado_por: "medico" }]);

    expect((await chama(`/api/meus-medicos/${m.id}/aceitar`, { method: "POST", cookie: p.cookie })).status).toBe(200);
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json).toMatchObject([{ nome: "Hana", status: "ativo" }]);
  });

  it("medico nao cadastra outro medico como paciente", async () => {
    const m = await cria("medico");
    const outro = await cria("medico");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "x", email: outro.email } });
    expect(r.status).toBe(409);
  });

  it("desvincular paciente que nunca ativou apaga a conta vazia", async () => {
    const m = await cria("medico");
    const email = unico("descartado");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Ivo", email } });
    await chama(`/api/meus-pacientes/${r.json.id}`, { method: "DELETE", cookie: m.cookie });
    /* o e-mail fica livre para o paciente criar a propria conta */
    const s = await chama("/api/auth/sign-up/email", { method: "POST", body: { email, password: "senha-segura-1", name: "Ivo", papel: "paciente" } });
    expect(s.status).toBe(200);
  });
});

describe("cada um no seu lado", () => {
  it("medico nao ve paciente de outro medico, nem gera link para ele", async () => {
    const m1 = await cria("medico");
    const m2 = await cria("medico");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m1.cookie, body: { nome: "Jo", email: unico("jo") } });
    expect((await chama("/api/meus-pacientes", { cookie: m2.cookie })).json).toEqual([]);
    expect((await chama(`/api/meus-pacientes/${r.json.id}/convite`, { method: "POST", cookie: m2.cookie })).status).toBe(404);
    /* m2 "desvincular" paciente de m1 nao tira o vinculo de m1 */
    await chama(`/api/meus-pacientes/${r.json.id}`, { method: "DELETE", cookie: m2.cookie });
    expect((await chama("/api/meus-pacientes", { cookie: m1.cookie })).json).toHaveLength(1);
  });

  it("paciente nao usa rota de medico; medico nao usa rota de paciente; sem login, nada", async () => {
    const m = await cria("medico");
    const p = await cria("paciente");
    expect((await chama("/api/meus-pacientes", { cookie: p.cookie })).status).toBe(403);
    expect((await chama("/api/meus-medicos", { cookie: m.cookie })).status).toBe(403);
    expect((await chama("/api/meus-pacientes")).status).toBe(401);
    expect((await chama("/api/meus-medicos")).status).toBe(401);
    expect((await chama("/api/eu")).status).toBe(401);
  });

  it("cookie inventado nao abre", async () => {
    const r = await app.fetch(
      new Request(BASE + "/api/meus-pacientes", { headers: { Cookie: "better-auth.session_token=inventado" } }),
      env as unknown as Env,
    );
    expect(r.status).toBe(401);
  });

  it("http vira https (dado de saude nao trafega aberto)", async () => {
    const r = await app.fetch(new Request("http://mybody.test/api/meus-pacientes"), env as unknown as Env);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe("https://mybody.test/api/meus-pacientes");
  });

  it("rota de API que nao existe da 404, nao a pagina do app", async () => {
    expect((await chama("/api/dados/pacientes")).status).toBe(404);
  });

  it("paciente nao aceita pedido que nao existe", async () => {
    const m = await cria("medico");
    const p = await cria("paciente");
    expect((await chama(`/api/meus-medicos/${m.id}/aceitar`, { method: "POST", cookie: p.cookie })).status).toBe(404);
  });
});
