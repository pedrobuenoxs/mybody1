import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import { CAIXA_DE_TESTE } from "../src/email";
import type { Env } from "../src/env";

/* Contas de paciente e medico e o vinculo entre eles.
   Regras que estes testes protegem:
   - sem senha: entra quem recebe o codigo no e-mail;
   - a tela de entrar nao cria conta;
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

/* pede o codigo e le no e-mail */
async function pedeCodigo(email: string): Promise<string> {
  const r = await chama("/api/auth/email-otp/send-verification-otp", { method: "POST", body: { email, type: "sign-in" } });
  expect(r.status).toBe(200);
  const e = [...CAIXA_DE_TESTE].reverse().find((x) => x.para === email.toLowerCase());
  return e!.texto.match(/código do MYBODY: (\d{6})/)![1]!;
}
/* entrar (ou criar conta, mandando nome e papel) com o codigo */
const comCodigo = (email: string, otp: string, extra: Record<string, unknown> = {}) =>
  chama("/api/auth/sign-in/email-otp", { method: "POST", body: { email, otp, ...extra } });
const entra = async (email: string) => comCodigo(email, await pedeCodigo(email));

async function cria(papel: "medico" | "paciente", nome: string = papel, email = unico(papel)) {
  const r = await comCodigo(email, await pedeCodigo(email), { name: nome, papel });
  expect(r.status).toBe(200);
  expect(r.cookie).toContain("session_token");
  return { cookie: r.cookie, email, id: r.json.user.id as string };
}
const codigoDe = async (m: { cookie: string }) => (await chama("/api/eu", { cookie: m.cookie })).json.codigo as string;

describe("criar conta", () => {
  it("o codigo do e-mail cria a conta e depois entra nela; codigo errado nao", async () => {
    const email = unico("codigo");
    const otp = await pedeCodigo(email);
    expect((await comCodigo(email, otp === "000000" ? "111111" : "000000", { name: "Lia" })).status).not.toBe(200);
    const r = await comCodigo(email, otp, { name: "Lia", papel: "paciente" });
    expect(r.status).toBe(200);
    expect((await chama("/api/eu", { cookie: r.cookie })).json).toMatchObject({ nome: "Lia", papel: "paciente" });
    /* o mesmo codigo nao serve duas vezes */
    expect((await comCodigo(email, otp)).status).not.toBe(200);
    /* entrar de novo, sem nome: entra na mesma conta */
    const de_novo = await entra(email);
    expect(de_novo.status).toBe(200);
    expect(de_novo.json.user.id).toBe(r.json.user.id);
  });

  it("tres codigos errados: aquele codigo deixa de valer", async () => {
    const email = unico("tentativas");
    const otp = await pedeCodigo(email);
    const errado = otp === "000000" ? "111111" : "000000";
    for (let i = 0; i < 3; i++) await comCodigo(email, errado, { name: "x" });
    expect((await comCodigo(email, otp, { name: "x" })).status).not.toBe(200);
  });

  it("a tela de entrar (sem nome) nao cria conta", async () => {
    const email = unico("sem-conta");
    const r = await entra(email);
    expect(r.status).toBe(400);
    expect(r.json.message).toBe("SEM_CONTA");
    expect(await (env as unknown as Env).DB.prepare('SELECT 1 FROM "user" WHERE email = ?').bind(email).first()).toBeNull();
  });

  it("nao existe mais entrar com senha", async () => {
    const r = await chama("/api/auth/sign-up/email", { method: "POST", body: { email: unico("senha"), password: "senha-segura-1", name: "x" } });
    expect(r.status).not.toBe(200);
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
    const { cookie } = await comCodigo(email, await pedeCodigo(email), { name: "x" });
    expect((await chama("/api/eu", { cookie })).json.papel).toBe("paciente");

    const admin = unico("admin");
    const ruim = await comCodigo(admin, await pedeCodigo(admin), { name: "x", papel: "admin" });
    expect(ruim.status).toBe(400);

    await chama("/api/auth/update-user", { method: "POST", cookie, body: { papel: "medico" } });
    expect((await chama("/api/eu", { cookie })).json.papel).toBe("paciente");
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

describe("medico abre ficha so com o nome", () => {
  it("a ficha aparece na lista na hora, e o medico le e grava o prontuario", async () => {
    const m = await cria("medico");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Seu Joaquim" } });
    expect(r.json).toMatchObject({ convite: null });
    const id = r.json.id as string;
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json.pacientes).toMatchObject([
      { id, nome: "Seu Joaquim", email: null, tem_conta: false },
    ]);
    expect((await chama(`/api/prontuario/${id}`, { cookie: m.cookie })).json).toEqual({ id, nome: "Seu Joaquim", papel: "medico", dados: {} });

    const perfil = JSON.stringify({ nome: "Joaquim Silva", sexo: "Masculino", nascimento: "1950-03-02" });
    const sistemas = JSON.stringify({ renal: { status: "warn", fis: [] } });
    const g = await chama(`/api/prontuario/${id}`, {
      method: "PUT",
      cookie: m.cookie,
      body: { dados: { mybody_profile: perfil, mybody_systems_v1: sistemas, chave_inventada: "x", updatedAt: 1 } },
    });
    expect(g.status).toBe(200);
    const lido = (await chama(`/api/prontuario/${id}`, { cookie: m.cookie })).json;
    expect(lido.dados).toEqual({ mybody_profile: perfil, mybody_systems_v1: sistemas });
    /* o nome da lista acompanha o perfil */
    expect(lido.nome).toBe("Joaquim Silva");
  });

  it("outro medico, outro paciente e quem nao esta logado nao veem a ficha", async () => {
    const m = await cria("medico");
    const outro = await cria("medico");
    const p = await cria("paciente");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Ana" } })).json.id;
    for (const cookie of [outro.cookie, p.cookie]) {
      expect((await chama(`/api/prontuario/${id}`, { cookie })).status).toBe(404);
      expect((await chama(`/api/prontuario/${id}`, { method: "PUT", cookie, body: { dados: { mybody_profile: "{}" } } })).status).toBe(404);
    }
    expect((await chama(`/api/prontuario/${id}`)).status).toBe(401);
  });

  it("tirar da lista apaga a ficha que ninguem mais acompanha", async () => {
    const m = await cria("medico");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Temp" } })).json.id;
    await chama(`/api/prontuario/${id}`, { method: "PUT", cookie: m.cookie, body: { dados: { mybody_profile: "{}" } } });
    await chama(`/api/meus-pacientes/${id}`, { method: "DELETE", cookie: m.cookie });
    const db = (env as unknown as Env).DB;
    expect(await db.prepare("SELECT 1 FROM paciente WHERE id = ?").bind(id).first()).toBeNull();
    expect(await db.prepare("SELECT 1 FROM prontuario WHERE paciente_id = ?").bind(id).first()).toBeNull();
  });

  it("medico sem vinculo nao apaga ficha de ninguem, nem orfa", async () => {
    const m = await cria("medico");
    const outro = await cria("medico");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Orfa" } })).json.id;
    const db = (env as unknown as Env).DB;
    /* a conta do medico que abriu foi apagada: a ficha fica sem vinculo */
    await db.prepare("DELETE FROM vinculo WHERE paciente_id = ?").bind(id).run();
    await chama(`/api/meus-pacientes/${id}`, { method: "DELETE", cookie: outro.cookie });
    expect(await db.prepare("SELECT 1 AS ok FROM paciente WHERE id = ?").bind(id).first()).not.toBeNull();
  });

  it("tamanho medido em bytes: acento conta mais", async () => {
    const m = await cria("medico");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Acentos" } })).json.id;
    /* 1 milhao de letras com acento = 2 MB */
    const r = await chama(`/api/prontuario/${id}`, { method: "PUT", cookie: m.cookie, body: { dados: { mybody_exams_v1: "é".repeat(1_000_000) } } });
    expect(r.status).toBe(413);
  });

  it("resposta da API com dado de saude nao fica no cache do navegador", async () => {
    const m = await cria("medico");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Cache" } })).json.id;
    expect((await chama(`/api/prontuario/${id}`, { cookie: m.cookie })).headers.get("cache-control")).toBe("no-store");
  });

  it("valor grande demais e recusado", async () => {
    const m = await cria("medico");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Fotos" } })).json.id;
    const r = await chama(`/api/prontuario/${id}`, { method: "PUT", cookie: m.cookie, body: { dados: { mybody_fotos_v1: "x".repeat(2_000_000) } } });
    expect(r.status).toBe(413);
  });
});

describe("medico convida o paciente pelo e-mail", () => {
  it("e-mail sem conta: o paciente cria a conta pelo link e a ficha do medico vira dele", async () => {
    const m = await cria("medico", "Dra. Eva");
    const email = unico("novo");
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Davi", email: email.toUpperCase() } });
    expect(r.json).toMatchObject({ convite: "enviado" });
    const ficha = r.json.id as string;
    await chama(`/api/prontuario/${ficha}`, { method: "PUT", cookie: m.cookie, body: { dados: { mybody_exams_v1: "[1]" } } });

    const token = tokenDoConvite(email);
    expect(linkDoEmail(email)).toBe(`${BASE}/convite#${token}`);

    /* o medico ve a ficha e o convite, mas nao o link */
    const lista = (await chama("/api/meus-pacientes", { cookie: m.cookie })).json;
    expect(lista.pacientes).toMatchObject([{ id: ficha, tem_conta: false }]);
    expect(lista.convites).toMatchObject([{ nome: "Davi", email, paciente_id: ficha, expirado: false }]);
    expect(JSON.stringify(lista)).not.toContain(token);

    expect((await chama("/api/convites/ler", { method: "POST", body: { token } })).json).toEqual({
      medico: "Dra. Eva",
      nome: "Davi",
      email,
      temConta: false,
    });
    const davi = await cria("paciente", "Davi", email);
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: davi.cookie, body: { token } })).status).toBe(200);
    /* link usado nao serve de novo */
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: davi.cookie, body: { token } })).status).toBe(409);

    /* a ficha agora e do Davi: ele ve o que a medica registrou */
    const eu = (await chama("/api/eu", { cookie: davi.cookie })).json;
    expect(eu.ficha).toBe(ficha);
    expect((await chama(`/api/prontuario/${ficha}`, { cookie: davi.cookie })).json).toMatchObject({ papel: "paciente", dados: { mybody_exams_v1: "[1]" } });
    expect((await chama("/api/meus-medicos", { cookie: davi.cookie })).json.medicos).toMatchObject([{ nome: "Dra. Eva" }]);
    const depois = (await chama("/api/meus-pacientes", { cookie: m.cookie })).json;
    expect(depois.pacientes).toMatchObject([{ id: ficha, tem_conta: true, email }]);
    expect(depois.convites).toEqual([]);
  });

  it("o paciente ve tudo, mas so grava o proprio dia a dia", async () => {
    const m = await cria("medico");
    const email = unico("so-le");
    const ficha = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Lu", email } })).json.id;
    await chama(`/api/prontuario/${ficha}`, { method: "PUT", cookie: m.cookie, body: { dados: { mybody_exams_v1: "[\"medico\"]" } } });
    const token = tokenDoConvite(email);
    const lu = await cria("paciente", "Lu", email);
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: lu.cookie, body: { token } })).status).toBe(200);
    const g = await chama(`/api/prontuario/${ficha}`, {
      method: "PUT",
      cookie: lu.cookie,
      body: { dados: { mybody_exams_v1: "[\"paciente\"]", mybody_mood_v1: "[\"bem\"]" } },
    });
    /* a tela fica sabendo o que nao foi gravado */
    expect(g.json).toEqual({ ok: true, ignoradas: ["mybody_exams_v1"] });
    const d = (await chama(`/api/prontuario/${ficha}`, { cookie: m.cookie })).json.dados;
    expect(d.mybody_exams_v1).toBe("[\"medico\"]");
    expect(d.mybody_mood_v1).toBe("[\"bem\"]");
  });

  it("e-mail com conta: a ficha do medico fica com ele; a do paciente so com o aceite", async () => {
    const m = await cria("medico", "Dr. Gil");
    const p = await cria("paciente", "Hana");
    const minha = (await chama("/api/eu", { cookie: p.cookie })).json.ficha as string;
    await chama(`/api/prontuario/${minha}`, { method: "PUT", cookie: p.cookie, body: { dados: { mybody_mood_v1: "[1]" } } });

    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "outro nome", email: p.email } });
    expect(r.json).toMatchObject({ convite: "enviado" });
    /* o medico nao ganha acesso a ficha da Hana */
    expect((await chama(`/api/prontuario/${minha}`, { cookie: m.cookie })).status).toBe(404);

    const meus = (await chama("/api/meus-medicos", { cookie: p.cookie })).json;
    expect(meus.medicos).toEqual([]);
    expect(meus.convites).toMatchObject([{ medico: "Dr. Gil" }]);

    expect((await chama(`/api/convites-recebidos/${meus.convites[0].id}/aceitar`, { method: "POST", cookie: p.cookie })).status).toBe(200);
    /* a Hana ja tinha ficha com dados: o medico passa a acompanhar a dela */
    expect((await chama(`/api/prontuario/${minha}`, { cookie: m.cookie })).json.dados).toEqual({ mybody_mood_v1: "[1]" });
    expect((await chama("/api/meus-medicos", { cookie: p.cookie })).json.convites).toEqual([]);
  });

  it("paciente com conta aceita pelo link do e-mail, mas so logado com aquele e-mail", async () => {
    const m = await cria("medico");
    const p = await cria("paciente");
    const outro = await cria("paciente");
    await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Ivo", email: p.email } });
    const token = tokenDoConvite(p.email);

    expect((await chama("/api/convites/ler", { method: "POST", body: { token } })).json.temConta).toBe(true);

    expect((await chama("/api/convites/aceitar", { method: "POST", body: { token } })).status).toBe(401);
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: outro.cookie, body: { token } })).status).toBe(403);
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: p.cookie, body: { token } })).status).toBe(200);
    /* a ficha vazia do Ivo da lugar a ficha que o medico abriu */
    const ficha = (await chama("/api/eu", { cookie: p.cookie })).json.ficha;
    expect((await chama(`/api/prontuario/${ficha}`, { cookie: m.cookie })).status).toBe(200);
  });

  it("paciente recusa o convite, e o medico continua sem ver a ficha dele", async () => {
    const m = await cria("medico");
    const p = await cria("paciente");
    const minha = (await chama("/api/eu", { cookie: p.cookie })).json.ficha;
    await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Jo", email: p.email } });
    const id = (await chama("/api/meus-medicos", { cookie: p.cookie })).json.convites[0].id;
    await chama(`/api/convites-recebidos/${id}`, { method: "DELETE", cookie: p.cookie });
    expect((await chama(`/api/convites-recebidos/${id}/aceitar`, { method: "POST", cookie: p.cookie })).status).toBe(404);
    expect((await chama(`/api/prontuario/${minha}`, { cookie: m.cookie })).status).toBe(404);
  });

  it("quem recebeu o convite por engano recusa pelo link, e ele deixa de valer", async () => {
    const m = await cria("medico");
    const email = unico("engano");
    await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Maria", email } });
    const token = tokenDoConvite(email);
    expect((await chama("/api/convites/recusar", { method: "POST", body: { token } })).status).toBe(200);
    expect((await chama("/api/convites/ler", { method: "POST", body: { token } })).status).toBe(409);
    expect((await chama("/api/meus-pacientes", { cookie: m.cookie })).json.convites).toEqual([]);
  });

  it("convidar depois, pela ficha; reenviar troca o link; token inventado nao abre", async () => {
    const m = await cria("medico");
    const email = unico("dois-links");
    const ficha = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Fia" } })).json.id;
    expect((await chama(`/api/meus-pacientes/${ficha}/convite`, { method: "POST", cookie: m.cookie, body: { email } })).json).toEqual({
      situacao: "convite-enviado",
    });
    const t1 = tokenDoConvite(email);
    const id = (await chama("/api/meus-pacientes", { cookie: m.cookie })).json.convites[0].id;
    const reenvia = () => chama(`/api/convites-enviados/${id}/reenviar`, { method: "POST", cookie: m.cookie });
    /* logo em seguida: mesma resposta, mas nao manda outro e-mail */
    expect((await reenvia()).json).toEqual({ situacao: "convite-enviado" });
    expect(tokenDoConvite(email)).toBe(t1);
    /* 10 minutos depois: manda, com link novo */
    await (env as unknown as Env).DB.prepare("UPDATE convite SET criado_em = criado_em - 600000 WHERE id = ?").bind(id).run();
    expect((await reenvia()).json).toEqual({ situacao: "convite-enviado" });
    const t2 = tokenDoConvite(email);
    expect(t2).not.toBe(t1);
    expect((await chama("/api/convites/ler", { method: "POST", body: { token: t1 } })).status).toBe(404);
    expect((await chama("/api/convites/ler", { method: "POST", body: { token: t2 } })).status).toBe(200);
    expect((await chama("/api/convites/ler", { method: "POST", body: { token: "inventado" } })).status).toBe(404);
    expect((await chama("/api/convites/ler", { method: "POST", body: {} })).status).toBe(404);
  });

  it("medico nao convida para ficha que nao e dele", async () => {
    const m1 = await cria("medico");
    const m2 = await cria("medico");
    const ficha = (await chama("/api/meus-pacientes", { method: "POST", cookie: m1.cookie, body: { nome: "X" } })).json.id;
    expect((await chama(`/api/meus-pacientes/${ficha}/convite`, { method: "POST", cookie: m2.cookie, body: { email: unico("y") } })).status).toBe(404);
  });

  it("no maximo 30 convites por medico por dia (a ficha abre mesmo assim)", async () => {
    const m = await cria("medico");
    const agora = Date.now();
    const db = (env as unknown as Env).DB;
    const ficha = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Base" } })).json.id;
    for (let i = 0; i < 30; i++)
      await db
        .prepare("INSERT INTO convite (id, medico_id, paciente_id, email, nome, token_hash, criado_em, expira) VALUES (?, ?, ?, ?, 'x', ?, ?, ?)")
        .bind(`lote-${m.id}-${i}`, m.id, ficha, `lote${i}@teste.dev`, `h-${m.id}-${i}`, agora, agora + 1e9)
        .run();
    const r = await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Um a mais", email: unico("mais") } });
    expect(r.json).toMatchObject({ convite: "limite-de-convites" });
    expect(r.json.id).toBeTruthy();
  });

  it("um medico nao manda mais de 5 convites por minuto", async () => {
    const m = await cria("medico");
    const r: number[] = [];
    for (let i = 0; i < 7; i++) r.push((await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "x", email: unico("rajada") } })).status);
    expect(r.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(r).toContain(429);
  });

  it("o nome nao vira texto gigante nem quebra linha depois de criado", async () => {
    const m = await cria("medico", "Dr. Ok");
    expect((await chama("/api/auth/update-user", { method: "POST", cookie: m.cookie, body: { name: "x".repeat(200) } })).status).toBe(400);
    expect((await chama("/api/auth/update-user", { method: "POST", cookie: m.cookie, body: { name: "Dr. Ok\nBanco X" } })).status).toBe(400);
    expect((await chama("/api/eu", { cookie: m.cookie })).json.nome).toBe("Dr. Ok");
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

  it("codigo de entrada: no maximo 5 por minuto para o mesmo e-mail", async () => {
    const email = unico("muitos-codigos");
    const r: number[] = [];
    for (let i = 0; i < 7; i++)
      r.push((await chama("/api/auth/email-otp/send-verification-otp", { method: "POST", body: { email, type: "sign-in" } })).status);
    expect(r.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(r).toContain(429);
  });

  it("muitas tentativas do mesmo IP param no limite", async () => {
    const ip = "10.99.99.99";
    const r: number[] = [];
    for (let i = 0; i < 35; i++) r.push((await chama("/api/medicos/ZZZZZZ", { ip })).status);
    expect(r.slice(0, 30).every((s) => s === 404)).toBe(true);
    expect(r).toContain(429);
  });
});

describe("anexos de exame (R2)", () => {
  /* manda o arquivo cru, como a ponte faz */
  function manda(caminho: string, cookie: string, tipo: string, bytes: Uint8Array) {
    return app.fetch(
      new Request(BASE + caminho, {
        method: "PUT",
        headers: { Origin: BASE, "cf-connecting-ip": ipNovo(), Cookie: cookie, "Content-Type": tipo },
        body: bytes,
      }),
      env as unknown as Env,
    );
  }
  const PDF = new TextEncoder().encode("%PDF-1.4 exame de teste");

  it("medico anexa; ele e o paciente dono abrem; outros nao; tipo e chave conferidos", async () => {
    const m = await cria("medico");
    const outro = await cria("medico");
    const email = unico("anexo");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Anexo", email } })).json.id;
    const url = `/api/prontuario/${id}/arquivos/exam_1700000000000`;

    expect((await manda(url, m.cookie, "application/pdf", PDF)).status).toBe(200);
    const r = await bruto(url, { cookie: m.cookie });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(PDF);

    /* outro medico: como se nao existisse */
    expect((await bruto(url, { cookie: outro.cookie })).status).toBe(404);
    expect((await manda(url, outro.cookie, "application/pdf", PDF)).status).toBe(404);

    /* HTML abriria como pagina do app: recusado */
    expect((await manda(`/api/prontuario/${id}/arquivos/exam_1`, m.cookie, "text/html", PDF)).status).toBe(415);
    /* chave fora do formato do app antigo */
    expect((await manda(`/api/prontuario/${id}/arquivos/..%2Fx`, m.cookie, "application/pdf", PDF)).status).toBe(400);
    /* acima de 15 MB */
    expect((await manda(`/api/prontuario/${id}/arquivos/exam_2`, m.cookie, "image/jpeg", new Uint8Array(15 * 1024 * 1024 + 1))).status).toBe(413);

    /* o paciente assume a ficha: le, mas nao grava nem apaga */
    const token = tokenDoConvite(email);
    const p = await cria("paciente", "Anexo", email);
    expect((await chama("/api/convites/aceitar", { method: "POST", cookie: p.cookie, body: { token } })).status).toBe(200);
    expect((await bruto(url, { cookie: p.cookie })).status).toBe(200);
    expect((await manda(url, p.cookie, "application/pdf", PDF)).status).toBe(403);
    /* outro paciente e sem sessao */
    const outroPac = await cria("paciente");
    expect((await bruto(url, { cookie: outroPac.cookie })).status).toBe(404);
    expect((await bruto(url)).status).toBe(401);
    /* nao troca o arquivo de um exame que ja tem */
    expect((await manda(url, m.cookie, "application/pdf", PDF)).status).toBe(409);
    /* o paciente remove o medico: ele perde o acesso ao arquivo */
    expect((await chama(`/api/meus-medicos/${m.id}`, { method: "DELETE", cookie: p.cookie })).status).toBe(200);
    expect((await bruto(url, { cookie: m.cookie })).status).toBe(404);
    expect((await manda(`/api/prontuario/${id}/arquivos/exam_9`, m.cookie, "application/pdf", PDF)).status).toBe(404);
  });

  it("anexo que nenhum exame cita e apagado quando a lista de exames e salva (o recente fica)", async () => {
    const m = await cria("medico");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Varre" } })).json.id;
    const r2 = (env as unknown as Env).ARQUIVOS;
    const ha2h = String(Date.now() - 2 * 60 * 60 * 1000);
    for (const k of ["exam_1", "exam_2"])
      await r2.put(`${id}/${k}`, PDF, { httpMetadata: { contentType: "application/pdf" }, customMetadata: { enviado: ha2h } });
    await manda(`/api/prontuario/${id}/arquivos/exam_3`, m.cookie, "application/pdf", PDF); /* acabou de subir */
    const exames = JSON.stringify([{ nome: "Hemograma", ts: 1, f: 1 }]);
    await chama(`/api/prontuario/${id}`, { method: "PUT", cookie: m.cookie, body: { dados: { mybody_exams_v1: exames } } });
    const sobra = (await r2.list({ prefix: `${id}/` })).objects.map((o) => o.key.split("/")[1]).sort();
    expect(sobra).toEqual(["exam_1", "exam_3"]);
  });

  it("apagar a ficha apaga os anexos dela", async () => {
    const m = await cria("medico");
    const id = (await chama("/api/meus-pacientes", { method: "POST", cookie: m.cookie, body: { nome: "Some" } })).json.id;
    await manda(`/api/prontuario/${id}/arquivos/exam_5`, m.cookie, "image/png", PDF);
    const r2 = (env as unknown as Env).ARQUIVOS;
    expect((await r2.list({ prefix: `${id}/` })).objects.length).toBe(1);
    await chama(`/api/meus-pacientes/${id}`, { method: "DELETE", cookie: m.cookie });
    expect((await r2.list({ prefix: `${id}/` })).objects.length).toBe(0);
  });
});
