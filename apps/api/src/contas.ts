import { enviaEmail, modelo } from "./email";
import type { Env } from "./env";

/* Contas de paciente e medico, codigo do medico, convites e vinculos.
   Todo SQL destas tabelas fica aqui. "eu" e sempre o id do usuario da
   sessao, nunca algo vindo do pedido.

   Regra central: o medico so ve o paciente com quem tem VINCULO, e o
   vinculo so nasce de um ato do paciente (digitar o codigo do medico, ou
   aceitar o convite que chegou no e-mail dele). */

const DIA = 24 * 60 * 60 * 1000;
const VALIDADE_CONVITE = 14 * DIA;
const MAX_NOME = 120;
const LIMITE_CONVITES_DIA = 30;
const ESPERA_REENVIO = 5 * 60 * 1000; // 5 minutos
const MAX_EMAIL = 254;

/* sem 0/O, 1/I/L: o codigo e ditado por telefone e digitado no celular */
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function codigoNovo(): string {
  /* sorteio sem vies: descarta bytes que favoreceriam as primeiras letras */
  const limite = 256 - (256 % ALFABETO.length);
  let s = "";
  while (s.length < 6) {
    for (const x of crypto.getRandomValues(new Uint8Array(12))) {
      if (x < limite && s.length < 6) s += ALFABETO[x % ALFABETO.length];
    }
  }
  return s;
}
function tokenNovo(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function idNovo(): string {
  return crypto.randomUUID().replace(/-/g, "");
}
async function sha256(t: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return Array.from(new Uint8Array(h), (x) => x.toString(16).padStart(2, "0")).join("");
}
export function normalizaEmail(e: string): string {
  return e.trim().toLowerCase();
}
export function normalizaCodigo(c: string): string {
  return c.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export type Eu = { id: string; nome: string; email: string; papel: "paciente" | "medico"; codigo: string | null };
type Sessao = { id: string; name: string; email: string; emailVerified: boolean; papel?: string };

export class ErroConta extends Error {
  constructor(public codigo: string, public status: 400 | 403 | 404 | 409 | 429 = 400) {
    super(codigo);
  }
}

export function contas(env: Env, origem: string) {
  const db = env.DB;

  async function conviteValido(token: string) {
    const c = await db
      .prepare(
        `SELECT c.id, c.medico_id, c.email, c.nome, c.expira, c.usado_em, m.name AS medico
           FROM convite c JOIN "user" m ON m.id = c.medico_id AND m.papel = 'medico'
          WHERE c.token_hash = ?`,
      )
      .bind(await sha256(token))
      .first<{ id: string; medico_id: string; email: string; nome: string; expira: number; usado_em: number | null; medico: string }>();
    if (!c) throw new ErroConta("convite-invalido", 404);
    if (c.usado_em) throw new ErroConta("convite-usado", 409);
    if (c.expira < Date.now()) throw new ErroConta("convite-expirado", 409);
    return c;
  }

  async function mandaConvite(para: string, nome: string, medico: string, token: string) {
    /* o token vai depois do #: o navegador nao o manda ao servidor ao abrir
       a pagina, entao ele nao aparece em log de acesso */
    const link = `${origem}/convite#${token}`;
    await enviaEmail(env, {
      para,
      assunto: `${medico} convidou você para o MYBODY`,
      ...modelo(
        `Olá, ${nome.split(" ")[0]}`,
        `${medico} quer acompanhar sua saúde pelo MYBODY. Se você aceitar, ${medico} passa a ver seus dados no app e a registrar seus exames, remédios e consultas. O convite vale por 14 dias.`,
        "Ver o convite",
        link,
      ),
    });
  }

  return {
    /* quem sou eu; garante que o medico tenha um codigo */
    async eu(user: Sessao): Promise<Eu> {
      const papel = user.papel === "medico" ? "medico" : "paciente";
      let codigo: string | null = null;
      if (papel === "medico") {
        const ler = () => db.prepare("SELECT codigo FROM medico WHERE user_id = ?").bind(user.id).first<{ codigo: string }>();
        codigo = (await ler())?.codigo ?? null;
        for (let i = 0; !codigo && i < 5; i++) {
          await db.prepare("INSERT INTO medico (user_id, codigo) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(user.id, codigoNovo()).run();
          codigo = (await ler())?.codigo ?? null;
        }
      }
      return { id: user.id, nome: user.name, email: user.email, papel, codigo };
    },

    /* publico: mostra "Dra. Fulana" antes do paciente confirmar o codigo */
    async medicoPorCodigo(codigo: string) {
      return db
        .prepare(`SELECT u.id, u.name AS nome FROM medico m JOIN "user" u ON u.id = m.user_id AND u.papel = 'medico' WHERE m.codigo = ?`)
        .bind(normalizaCodigo(codigo))
        .first<{ id: string; nome: string }>();
    },

    /* ---------------- lado do paciente ---------------- */

    /* meus medicos + convites que chegaram para o meu e-mail */
    async meusMedicos(eu: Sessao) {
      const { results: medicos } = await db
        .prepare(
          `SELECT u.id, u.name AS nome, v.criado_em
             FROM vinculo v JOIN "user" u ON u.id = v.medico_id
            WHERE v.paciente_id = ? ORDER BY v.criado_em DESC`,
        )
        .bind(eu.id)
        .all<{ id: string; nome: string; criado_em: number }>();
      const { results: convites } = await db
        .prepare(
          `SELECT c.id, u.name AS medico FROM convite c JOIN "user" u ON u.id = c.medico_id AND u.papel = 'medico'
            WHERE c.email = ? AND c.usado_em IS NULL AND c.expira > ?
              AND NOT EXISTS (SELECT 1 FROM vinculo v WHERE v.medico_id = c.medico_id AND v.paciente_id = ?)
            ORDER BY c.criado_em DESC`,
        )
        .bind(normalizaEmail(eu.email), Date.now(), eu.id)
        .all<{ id: string; medico: string }>();
      return { medicos, convites };
    },
    async vinculaPorCodigo(eu: Sessao, codigo: string) {
      if (eu.papel !== "paciente") throw new ErroConta("so-para-paciente", 403);
      const m = await this.medicoPorCodigo(codigo);
      if (!m) throw new ErroConta("codigo-nao-encontrado", 404);
      /* o paciente digitou o codigo: e ele autorizando */
      await db
        .prepare("INSERT INTO vinculo (medico_id, paciente_id, origem, criado_em) VALUES (?, ?, 'codigo', ?) ON CONFLICT DO NOTHING")
        .bind(m.id, eu.id, Date.now())
        .run();
      return m;
    },
    /* aceitar, dentro do app, um convite que chegou no meu e-mail */
    async aceitaConviteNoApp(eu: Sessao, conviteId: string) {
      if (eu.papel !== "paciente") throw new ErroConta("so-para-paciente", 403);
      if (!eu.emailVerified) throw new ErroConta("email-nao-confirmado", 403);
      const c = await db
        .prepare("SELECT id, medico_id FROM convite WHERE id = ? AND email = ? AND usado_em IS NULL AND expira > ?")
        .bind(conviteId, normalizaEmail(eu.email), Date.now())
        .first<{ id: string; medico_id: string }>();
      if (!c) throw new ErroConta("convite-invalido", 404);
      await db.batch([
        db
          .prepare("INSERT INTO vinculo (medico_id, paciente_id, origem, criado_em) VALUES (?, ?, 'convite', ?) ON CONFLICT DO NOTHING")
          .bind(c.medico_id, eu.id, Date.now()),
        db.prepare("UPDATE convite SET usado_em = ? WHERE id = ?").bind(Date.now(), c.id),
      ]);
    },
    async recusaConvite(eu: Sessao, conviteId: string) {
      await db
        .prepare("UPDATE convite SET usado_em = ? WHERE id = ? AND email = ? AND usado_em IS NULL")
        .bind(Date.now(), conviteId, normalizaEmail(eu.email))
        .run();
    },
    async desvinculaMedico(eu: string, medicoId: string) {
      await db.prepare("DELETE FROM vinculo WHERE medico_id = ? AND paciente_id = ?").bind(medicoId, eu).run();
    },

    /* ---------------- lado do medico ---------------- */

    /* So pacientes vinculados (com nome e e-mail da conta) e os convites que
       EU mandei (com o nome e o e-mail que EU digitei). Nada sobre contas
       que nao me autorizaram. */
    async meusPacientes(eu: string) {
      const { results: pacientes } = await db
        .prepare(
          `SELECT u.id, u.name AS nome, u.email, v.criado_em
             FROM vinculo v JOIN "user" u ON u.id = v.paciente_id
            WHERE v.medico_id = ? ORDER BY u.name COLLATE NOCASE`,
        )
        .bind(eu)
        .all<{ id: string; nome: string; email: string; criado_em: number }>();
      const { results: convites } = await db
        .prepare(
          `SELECT id, nome, email, criado_em, expira < ? AS expirado FROM convite
            WHERE medico_id = ? AND usado_em IS NULL ORDER BY criado_em DESC`,
        )
        .bind(Date.now(), eu)
        .all<{ id: string; nome: string; email: string; criado_em: number; expirado: number }>();
      return { pacientes, convites: convites.map((c) => ({ ...c, expirado: !!c.expirado })) };
    },

    /* O medico convida pelo e-mail. A resposta e sempre a mesma, exista ou
       nao conta com esse e-mail: o medico nao fica sabendo quem usa o app. */
    async convidaPaciente(eu: { id: string; name: string }, nome: string, email: string) {
      email = normalizaEmail(email);
      nome = nome.trim();
      if (!nome) throw new ErroConta("nome-obrigatorio");
      if (nome.length > MAX_NOME) throw new ErroConta("nome-longo");
      if (email.length > MAX_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ErroConta("email-invalido");

      const token = tokenNovo();
      const hash = await sha256(token);
      const agora = Date.now();
      /* no maximo 30 convites por medico por dia (protege o nosso dominio de
         virar canal de spam) */
      const hoje = await db
        .prepare("SELECT COUNT(*) AS n FROM convite WHERE medico_id = ? AND criado_em > ?")
        .bind(eu.id, agora - 24 * 60 * 60 * 1000)
        .first<{ n: number }>();
      if ((hoje?.n ?? 0) >= LIMITE_CONVITES_DIA) throw new ErroConta("limite-de-convites", 429);
      /* convite pendente deste medico para este e-mail? troca o token
         (o link antigo deixa de valer) em vez de criar outro */
      const pendente = await db
        .prepare("SELECT id, criado_em FROM convite WHERE medico_id = ? AND email = ? AND usado_em IS NULL")
        .bind(eu.id, email)
        .first<{ id: string; criado_em: number }>();
      /* acabou de mandar? nao manda de novo (mesma resposta) */
      if (pendente && agora - pendente.criado_em < ESPERA_REENVIO) return { situacao: "convite-enviado" as const };
      if (pendente) {
        await db
          .prepare("UPDATE convite SET token_hash = ?, nome = ?, criado_em = ?, expira = ? WHERE id = ?")
          .bind(hash, nome, agora, agora + VALIDADE_CONVITE, pendente.id)
          .run();
      } else {
        await db
          .prepare("INSERT INTO convite (id, medico_id, email, nome, token_hash, criado_em, expira) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .bind(idNovo(), eu.id, email, nome, hash, agora, agora + VALIDADE_CONVITE)
          .run();
      }
      await mandaConvite(email, nome, eu.name, token);
      return { situacao: "convite-enviado" as const };
    },

    async reenviaConvite(eu: { id: string; name: string }, conviteId: string) {
      const c = await db
        .prepare("SELECT nome, email FROM convite WHERE id = ? AND medico_id = ? AND usado_em IS NULL")
        .bind(conviteId, eu.id)
        .first<{ nome: string; email: string }>();
      if (!c) throw new ErroConta("convite-invalido", 404);
      return this.convidaPaciente(eu, c.nome, c.email);
    },
    async cancelaConvite(eu: string, conviteId: string) {
      await db.prepare("DELETE FROM convite WHERE id = ? AND medico_id = ? AND usado_em IS NULL").bind(conviteId, eu).run();
    },
    async desvinculaPaciente(eu: string, pacienteId: string) {
      await db.prepare("DELETE FROM vinculo WHERE medico_id = ? AND paciente_id = ?").bind(eu, pacienteId).run();
    },

    /* ---------------- pelo link do e-mail (sem login) ---------------- */

    async leConvite(token: string) {
      const c = await conviteValido(token);
      const conta = await db.prepare('SELECT 1 AS ok FROM "user" WHERE email = ?').bind(c.email).first();
      /* quem tem o link provou ser dono do e-mail: pode saber se ja tem conta */
      return { medico: c.medico, nome: c.nome, email: c.email, temConta: !!conta };
    },

    /* aceitar pelo link, ja logado com a conta do mesmo e-mail */
    async aceitaPeloLink(eu: Sessao, token: string) {
      const c = await conviteValido(token);
      if (normalizaEmail(eu.email) !== c.email) throw new ErroConta("convite-de-outro-email", 403);
      if (eu.papel !== "paciente") throw new ErroConta("so-para-paciente", 403);
      /* tudo ou nada: marca o convite usado e cria o vinculo juntos */
      const [r] = await db.batch([
        db.prepare("UPDATE convite SET usado_em = ? WHERE id = ? AND usado_em IS NULL").bind(Date.now(), c.id),
        db
          .prepare(
            `INSERT INTO vinculo (medico_id, paciente_id, origem, criado_em)
             SELECT ?, ?, 'convite', ? WHERE changes() = 1 ON CONFLICT DO NOTHING`,
          )
          .bind(c.medico_id, eu.id, Date.now()),
      ]);
      if (!r?.meta.changes) throw new ErroConta("convite-usado", 409);
    },
  };
}
