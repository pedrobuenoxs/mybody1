import type { Env } from "./env";
import { hashSenha } from "./senha";

/* Contas de paciente e medico, codigo do medico, vinculos e convites.
   Todo SQL destas tabelas fica aqui. Quem chama ja passou pela sessao:
   "eu" e sempre o id do usuario logado, nunca algo vindo do pedido. */

const DIA = 24 * 60 * 60 * 1000;
const VALIDADE_CONVITE = 14 * DIA;

/* sem 0/O, 1/I/L: o codigo e ditado por telefone e digitado no celular */
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function codigoNovo(): string {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(b, (x) => ALFABETO[x % ALFABETO.length]).join("");
}
function tokenNovo(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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

export class ErroConta extends Error {
  constructor(public codigo: string, public status: 400 | 403 | 404 | 409 = 400) {
    super(codigo);
  }
}

export function contas(env: Env) {
  const db = env.DB;

  async function usuarioPorEmail(email: string) {
    return db
      .prepare('SELECT id, name, papel FROM "user" WHERE email = ?')
      .bind(normalizaEmail(email))
      .first<{ id: string; name: string; papel: string }>();
  }
  async function temSenha(userId: string): Promise<boolean> {
    const r = await db
      .prepare("SELECT 1 AS ok FROM account WHERE \"userId\" = ? AND \"providerId\" = 'credential'")
      .bind(userId)
      .first();
    return !!r;
  }
  async function criaConvite(pacienteId: string, medicoId: string): Promise<string> {
    const token = tokenNovo();
    await db
      .prepare("INSERT INTO convite (token_hash, paciente_id, medico_id, expira) VALUES (?, ?, ?, ?)")
      .bind(await sha256(token), pacienteId, medicoId, Date.now() + VALIDADE_CONVITE)
      .run();
    return token;
  }

  return {
    /* quem sou eu; garante que o medico tenha um codigo */
    async eu(user: { id: string; name: string; email: string; papel?: string }): Promise<Eu> {
      const papel = user.papel === "medico" ? "medico" : "paciente";
      let codigo: string | null = null;
      if (papel === "medico") {
        const r = await db.prepare("SELECT codigo FROM medico WHERE user_id = ?").bind(user.id).first<{ codigo: string }>();
        codigo = r?.codigo ?? null;
        for (let i = 0; !codigo && i < 5; i++) {
          const c = codigoNovo();
          const ok = await db
            .prepare("INSERT INTO medico (user_id, codigo) VALUES (?, ?) ON CONFLICT DO NOTHING")
            .bind(user.id, c)
            .run();
          if (ok.meta.changes) codigo = c;
          else {
            /* outro pedido pode ter criado o codigo deste medico ao mesmo tempo */
            const r2 = await db.prepare("SELECT codigo FROM medico WHERE user_id = ?").bind(user.id).first<{ codigo: string }>();
            codigo = r2?.codigo ?? null;
          }
        }
      }
      return { id: user.id, nome: user.name, email: user.email, papel, codigo };
    },

    /* publico: mostra "Dra. Fulana" antes do paciente confirmar o codigo */
    async medicoPorCodigo(codigo: string) {
      return db
        .prepare('SELECT u.id, u.name AS nome FROM medico m JOIN "user" u ON u.id = m.user_id WHERE m.codigo = ?')
        .bind(normalizaCodigo(codigo))
        .first<{ id: string; nome: string }>();
    },

    /* ---------------- lado do paciente ---------------- */
    async meusMedicos(eu: string) {
      const { results } = await db
        .prepare(
          `SELECT u.id, u.name AS nome, v.status, v.criado_por, v.criado_em
             FROM vinculo v JOIN "user" u ON u.id = v.medico_id
            WHERE v.paciente_id = ? ORDER BY v.criado_em DESC`,
        )
        .bind(eu)
        .all<{ id: string; nome: string; status: string; criado_por: string; criado_em: number }>();
      return results;
    },
    async vinculaPorCodigo(eu: string, codigo: string) {
      const m = await this.medicoPorCodigo(codigo);
      if (!m) throw new ErroConta("codigo-nao-encontrado", 404);
      if (m.id === eu) throw new ErroConta("codigo-proprio");
      /* o paciente digitou o codigo: e ele autorizando, entao ja vale */
      await db
        .prepare(
          `INSERT INTO vinculo (medico_id, paciente_id, status, criado_por, criado_em) VALUES (?, ?, 'ativo', 'paciente', ?)
           ON CONFLICT (medico_id, paciente_id) DO UPDATE SET status = 'ativo'`,
        )
        .bind(m.id, eu, Date.now())
        .run();
      return m;
    },
    async aceitaMedico(eu: string, medicoId: string) {
      const r = await db
        .prepare("UPDATE vinculo SET status = 'ativo' WHERE medico_id = ? AND paciente_id = ? AND status = 'pendente'")
        .bind(medicoId, eu)
        .run();
      if (!r.meta.changes) throw new ErroConta("pedido-nao-encontrado", 404);
    },
    async desvinculaMedico(eu: string, medicoId: string) {
      await db.prepare("DELETE FROM vinculo WHERE medico_id = ? AND paciente_id = ?").bind(medicoId, eu).run();
    },

    /* ---------------- lado do medico ---------------- */
    async meusPacientes(eu: string) {
      const { results } = await db
        .prepare(
          `SELECT u.id, u.name AS nome, u.email, v.status, v.criado_em,
                  EXISTS (SELECT 1 FROM account a WHERE a."userId" = u.id AND a."providerId" = 'credential') AS ativada
             FROM vinculo v JOIN "user" u ON u.id = v.paciente_id
            WHERE v.medico_id = ? ORDER BY u.name COLLATE NOCASE`,
        )
        .bind(eu)
        .all<{ id: string; nome: string; email: string; status: string; criado_em: number; ativada: number }>();
      return results.map((r) => ({ ...r, ativada: !!r.ativada }));
    },

    /* O medico cadastra o paciente pelo e-mail.
       - e-mail novo: cria a conta do paciente (sem senha) ja vinculada, e
         devolve o link de ativacao para o medico mandar;
       - paciente que ja tem conta: vira pedido, que ele aceita no app. */
    async adicionaPaciente(eu: string, nome: string, email: string) {
      email = normalizaEmail(email);
      nome = nome.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroConta("email-invalido");
      if (!nome) throw new ErroConta("nome-obrigatorio");

      const existe = await usuarioPorEmail(email);
      if (existe) {
        if (existe.papel !== "paciente") throw new ErroConta("email-de-medico", 409);
        const v = await db
          .prepare("SELECT status FROM vinculo WHERE medico_id = ? AND paciente_id = ?")
          .bind(eu, existe.id)
          .first<{ status: string }>();
        if (v) return { situacao: v.status === "ativo" ? ("ja-vinculado" as const) : ("pedido-enviado" as const), id: existe.id };
        await db
          .prepare("INSERT INTO vinculo (medico_id, paciente_id, status, criado_por, criado_em) VALUES (?, ?, 'pendente', 'medico', ?)")
          .bind(eu, existe.id, Date.now())
          .run();
        return { situacao: "pedido-enviado" as const, id: existe.id };
      }

      const id = crypto.randomUUID().replace(/-/g, "");
      const agora = new Date().toISOString();
      await db.batch([
        db
          .prepare('INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt", papel) VALUES (?, ?, ?, 0, ?, ?, \'paciente\')')
          .bind(id, nome, email, agora, agora),
        db
          .prepare("INSERT INTO vinculo (medico_id, paciente_id, status, criado_por, criado_em) VALUES (?, ?, 'ativo', 'medico', ?)")
          .bind(eu, id, Date.now()),
      ]);
      const token = await criaConvite(id, eu);
      return { situacao: "conta-criada" as const, id, token };
    },

    /* link novo, para o paciente que ainda nao ativou a conta */
    async novoConvite(eu: string, pacienteId: string) {
      const v = await db
        .prepare("SELECT 1 AS ok FROM vinculo WHERE medico_id = ? AND paciente_id = ? AND status = 'ativo'")
        .bind(eu, pacienteId)
        .first();
      if (!v) throw new ErroConta("paciente-nao-encontrado", 404);
      if (await temSenha(pacienteId)) throw new ErroConta("conta-ja-ativada", 409);
      return { token: await criaConvite(pacienteId, eu) };
    },

    async desvinculaPaciente(eu: string, pacienteId: string) {
      await db.prepare("DELETE FROM vinculo WHERE medico_id = ? AND paciente_id = ?").bind(eu, pacienteId).run();
      /* conta que o medico criou e o paciente nunca ativou, sem outro
         medico: some junto, para nao ficar e-mail preso no banco */
      if (!(await temSenha(pacienteId))) {
        const outro = await db.prepare("SELECT 1 AS ok FROM vinculo WHERE paciente_id = ?").bind(pacienteId).first();
        if (!outro) await db.prepare('DELETE FROM "user" WHERE id = ? AND papel = \'paciente\'').bind(pacienteId).run();
      }
    },

    /* ---------------- convite (publico, pelo link) ---------------- */
    async leConvite(token: string) {
      const c = await db
        .prepare(
          `SELECT c.paciente_id, c.expira, c.usado_em, p.name AS nome, p.email, m.name AS medico
             FROM convite c JOIN "user" p ON p.id = c.paciente_id JOIN "user" m ON m.id = c.medico_id
            WHERE c.token_hash = ?`,
        )
        .bind(await sha256(token))
        .first<{ paciente_id: string; expira: number; usado_em: number | null; nome: string; email: string; medico: string }>();
      if (!c) throw new ErroConta("convite-invalido", 404);
      if (c.usado_em || (await temSenha(c.paciente_id))) throw new ErroConta("conta-ja-ativada", 409);
      if (c.expira < Date.now()) throw new ErroConta("convite-expirado", 409);
      return c;
    },
    async ativaConta(token: string, senha: string) {
      if (senha.length < 8) throw new ErroConta("senha-curta");
      if (senha.length > 128) throw new ErroConta("senha-longa");
      const c = await this.leConvite(token);
      const agora = new Date().toISOString();
      const r = await db
        .prepare("UPDATE convite SET usado_em = ? WHERE token_hash = ? AND usado_em IS NULL")
        .bind(Date.now(), await sha256(token))
        .run();
      if (!r.meta.changes) throw new ErroConta("conta-ja-ativada", 409); // dois toques ao mesmo tempo
      await db.batch([
        db
          .prepare(
            'INSERT INTO account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt") VALUES (?, ?, \'credential\', ?, ?, ?, ?)',
          )
          .bind(crypto.randomUUID().replace(/-/g, ""), c.paciente_id, c.paciente_id, await hashSenha(senha), agora, agora),
        /* o paciente provou que recebeu o link do medico */
        db.prepare('UPDATE "user" SET "emailVerified" = 1, "updatedAt" = ? WHERE id = ?').bind(agora, c.paciente_id),
        /* os outros links deste paciente deixam de valer */
        db.prepare("UPDATE convite SET usado_em = ? WHERE paciente_id = ? AND usado_em IS NULL").bind(Date.now(), c.paciente_id),
      ]);
      return { email: c.email };
    },
  };
}
