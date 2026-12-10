import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import type { Env } from "../src/env";

/* PROVA DE ISOLAMENTO: um medico nunca enxerga, altera ou apaga o
   paciente do outro, e sem sessao nada abre. Se este teste quebrar,
   nao publique. */

const BASE = "https://mybody.test";

function chama(caminho: string, op: RequestInit & { cookie?: string } = {}, extraEnv: Partial<Env> = {}) {
  const h = new Headers(op.headers);
  h.set("Origin", BASE);
  if (op.body) h.set("Content-Type", "application/json");
  if (op.cookie) h.set("Cookie", op.cookie);
  const e = { ...(env as unknown as Env), ...extraEnv };
  return app.fetch(new Request(BASE + caminho, { ...op, headers: h }), e);
}

async function criaMedico(email: string): Promise<string> {
  const r = await chama(
    "/api/auth/sign-up/email",
    { method: "POST", body: JSON.stringify({ email, password: "senha-segura-1", name: email }) },
    { ALLOW_SIGNUP: "true" },
  );
  expect(r.status).toBe(200);
  const cookie = r.headers.get("set-cookie");
  expect(cookie).toBeTruthy();
  return cookie!.split(";")[0]!;
}

const grava = (cookie: string, id: string, dados: object) =>
  chama(`/api/dados/pacientes/${id}`, { method: "PUT", cookie, body: JSON.stringify({ dados, merge: true }) });
const lista = async (cookie: string) =>
  (await (await chama("/api/dados/pacientes", { cookie })).json()) as { id: string; dados: Record<string, unknown> }[];

describe("isolamento entre medicos", () => {
  it("cada medico ve so os proprios pacientes", async () => {
    const a = await criaMedico("a@teste.dev");
    const b = await criaMedico("b@teste.dev");

    expect((await grava(a, "pt1", { creat: "1.2" })).status).toBe(200);
    expect((await grava(b, "pt1", { creat: "3.9" })).status).toBe(200);

    expect(await lista(a)).toEqual([{ id: "pt1", dados: { creat: "1.2" } }]);
    expect(await lista(b)).toEqual([{ id: "pt1", dados: { creat: "3.9" } }]);

    /* B apaga o "pt1" dele; o de A continua */
    await chama("/api/dados/pacientes/pt1", { method: "DELETE", cookie: b });
    expect(await lista(b)).toEqual([]);
    expect(await lista(a)).toEqual([{ id: "pt1", dados: { creat: "1.2" } }]);

    /* B apaga a conta inteira; o de A continua */
    await chama("/api/dados/conta", { method: "DELETE", cookie: b });
    expect(await lista(a)).toHaveLength(1);
  });

  it("sem sessao, nada abre", async () => {
    for (const [metodo, caminho] of [
      ["GET", "/api/dados/pacientes"],
      ["GET", "/api/dados/registro"],
      ["PUT", "/api/dados/pacientes/pt1"],
      ["DELETE", "/api/dados/pacientes/pt1"],
      ["DELETE", "/api/dados/conta"],
    ] as const) {
      const r = await chama(caminho, { method: metodo, body: metodo === "PUT" ? '{"dados":{}}' : undefined });
      expect(r.status, `${metodo} ${caminho}`).toBe(401);
    }
  });

  it("cookie inventado nao abre", async () => {
    const r = await chama("/api/dados/pacientes", { cookie: "better-auth.session_token=inventado" });
    expect(r.status).toBe(401);
  });
});

describe("https", () => {
  it("http vira https (dado de saude nao trafega aberto)", async () => {
    const r = await app.fetch(new Request("http://mybody.test/api/dados/pacientes"), env as unknown as Env);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe("https://mybody.test/api/dados/pacientes");
  });
});

describe("cadastro", () => {
  it("fecha depois da primeira conta", async () => {
    /* banco zerado: simula a instalacao nova */
    const db = (env as unknown as Env).DB;
    await db.batch([db.prepare('DELETE FROM "session"'), db.prepare('DELETE FROM "account"'), db.prepare('DELETE FROM "user"')]);
    const primeira = await chama("/api/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({ email: "dono@teste.dev", password: "senha-segura-1", name: "dono" }),
    });
    expect(primeira.status).toBe(200);
    const segunda = await chama("/api/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({ email: "intruso@teste.dev", password: "senha-segura-1", name: "x" }),
    });
    expect(segunda.status).toBe(403);
  });
});

describe("gravacao", () => {
  it("merge junta campos, como o Firestore fazia", async () => {
    const a = await criaMedico("merge@teste.dev");
    await grava(a, "p9", { mybody_profile: "{}", updatedAt: 1 });
    await grava(a, "p9", { mybody_exams_v1: "[]", updatedAt: 2 });
    expect((await lista(a))[0]!.dados).toEqual({ mybody_profile: "{}", mybody_exams_v1: "[]", updatedAt: 2 });
  });

  it("recusa id estranho e corpo que nao e JSON", async () => {
    const a = await criaMedico("valida@teste.dev");
    expect((await grava(a, "a.b", {})).status).toBe(400);
    const r = await chama("/api/dados/pacientes/p1", { method: "PUT", cookie: a, body: "lixo" });
    expect(r.status).toBe(400);
  });
});
