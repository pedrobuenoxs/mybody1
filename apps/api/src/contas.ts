import { apagaArquivos } from "./prontuario";
import { enviaEmail, modelo } from "./email";
import type { Env } from "./env";

/* Contas de paciente e medico, codigo do medico, convites e vinculos.
   Todo SQL destas tabelas fica aqui. "eu" e sempre o id do usuario da
   sessao, nunca algo vindo do pedido.

   A ficha do paciente (tabela paciente) existe por si: o medico pode
   abrir uma ficha so com o nome. Se a pessoa tiver conta, a ficha e dela
   (paciente.user_id).

   Regras centrais:
   - o medico so ve a ficha com quem tem VINCULO;
   - o vinculo nasce quando o medico abre a ficha, ou por um ato do
     paciente (digitar o codigo do medico, aceitar o convite);
   - a ficha de quem tem conta nunca ganha medico novo sem o paciente. */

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

export type Eu = {
  id: string;
  nome: string;
  email: string;
  papel: "paciente" | "medico";
  codigo: string | null;
  /* a ficha do proprio paciente (so para paciente) */
  ficha: string | null;
};
type Sessao = { id: string; name: string; email: string; emailVerified: boolean; papel?: string };

export class ErroConta extends Error {
  constructor(public codigo: string, public status: 400 | 403 | 404 | 409 | 413 | 415 | 429 = 400) {
    super(codigo);
  }
}

function confereNome(nome: string): string {
  nome = nome.trim();
  if (!nome) throw new ErroConta("nome-obrigatorio");
  if (nome.length > MAX_NOME || /[\r\n]/.test(nome)) throw new ErroConta("nome-longo");
  return nome;
}
function confereEmail(email: string): string {
  email = normalizaEmail(email);
  if (email.length > MAX_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ErroConta("email-invalido");
  return email;
}

export function contas(env: Env, origem: string) {
  const db = env.DB;

  async function conviteValido(token: string) {
    const c = await db
      .prepare(
        `SELECT c.id, c.medico_id, c.paciente_id, c.email, c.nome, c.expira, c.usado_em, m.name AS medico
           FROM convite c JOIN "user" m ON m.id = c.medico_id AND m.papel = 'medico'
          WHERE c.token_hash = ?`,
      )
      .bind(await sha256(token))
      .first<{ id: string; medico_id: string; paciente_id: string; email: string; nome: string; expira: number; usado_em: number | null; medico: string }>();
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
        `${medico} quer acompanhar sua saúde pelo MYBODY. Se você aceitar, sua ficha passa a ser sua: você vê no app o que ${medico} registra e pode compartilhar com outros médicos. O convite vale por 14 dias.`,
        "Ver o convite",
        link,
      ),
    });
  }

  /* A ficha do paciente com conta; cria na primeira vez. */
  async function fichaDe(user: { id: string; name: string }): Promise<string> {
    const ler = () => db.prepare("SELECT id FROM paciente WHERE user_id = ?").bind(user.id).first<{ id: string }>();
    const tem = await ler();
    if (tem) return tem.id;
    await db
      .prepare("INSERT INTO paciente (id, nome, user_id, criado_por, criado_em) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(idNovo(), user.name, user.id, user.id, Date.now())
      .run();
    return (await ler())!.id;
  }

  /* Aceitar um convite: a ficha que o medico abriu passa a ser minha.
     Se eu ja tenho uma ficha com dados ou com outro medico, nao da para
     juntar as duas sozinho: o medico passa a acompanhar a MINHA ficha, e
     a que ele tinha aberto continua com ele, como estava.
     Tudo num batch: o primeiro comando marca o convite usado com uma
     marca unica, e os outros so rodam se a marca for desta chamada. */
  async function aceita(eu: Sessao, c: { id: string; medico_id: string; paciente_id: string }) {
    if (eu.papel !== "paciente") throw new ErroConta("so-para-paciente", 403);
    const minha = await db
      .prepare(
        `SELECT p.id,
                EXISTS (SELECT 1 FROM prontuario r WHERE r.paciente_id = p.id) OR
                EXISTS (SELECT 1 FROM vinculo v WHERE v.paciente_id = p.id) AS em_uso
           FROM paciente p WHERE p.user_id = ?`,
      )
      .bind(eu.id)
      .first<{ id: string; em_uso: number }>();
    const marca = Date.now() * 1000 + Math.floor(Math.random() * 1000);
    const desta = "EXISTS (SELECT 1 FROM convite WHERE id = ? AND usado_em = ?)";
    const passos = [db.prepare("UPDATE convite SET usado_em = ? WHERE id = ? AND usado_em IS NULL").bind(marca, c.id)];
    if (minha?.em_uso) {
      passos.push(
        db
          .prepare(`INSERT INTO vinculo (medico_id, paciente_id, origem, criado_em) SELECT ?, ?, 'convite', ? WHERE ${desta} ON CONFLICT DO NOTHING`)
          .bind(c.medico_id, minha.id, Date.now(), c.id, marca),
      );
    } else {
      /* so apaga se continuar vazia (o paciente pode ter gravado algo em
         outra aba nesse meio tempo; ai o UNIQUE desfaz o batch inteiro) */
      if (minha)
        passos.push(
          db
            .prepare(
              `DELETE FROM paciente WHERE id = ? AND user_id = ? AND ${desta}
                 AND NOT EXISTS (SELECT 1 FROM prontuario WHERE paciente_id = ?)
                 AND NOT EXISTS (SELECT 1 FROM vinculo WHERE paciente_id = ?)`,
            )
            .bind(minha.id, eu.id, c.id, marca, minha.id, minha.id),
        );
      passos.push(
        db.prepare(`UPDATE paciente SET user_id = ? WHERE id = ? AND user_id IS NULL AND ${desta}`).bind(eu.id, c.paciente_id, c.id, marca),
      );
    }
    const r = await db.batch(passos);
    if (!r[0]?.meta.changes) throw new ErroConta("convite-usado", 409);
    /* a minha ficha vazia foi apagada: algum anexo solto dela tambem */
    if (minha && !minha.em_uso && !(await db.prepare("SELECT 1 AS ok FROM paciente WHERE id = ?").bind(minha.id).first()))
      await apagaArquivos(env.ARQUIVOS, minha.id);
    if (!minha?.em_uso && !r[r.length - 1]?.meta.changes) {
      /* a ficha ja tinha dono: so acompanha a minha */
      await db
        .prepare("INSERT INTO vinculo (medico_id, paciente_id, origem, criado_em) VALUES (?, ?, 'convite', ?) ON CONFLICT DO NOTHING")
        .bind(c.medico_id, await fichaDe(eu), Date.now())
        .run();
    }
  }

  return {
    /* quem sou eu; garante o codigo do medico e a ficha do paciente */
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
      const ficha = papel === "paciente" ? await fichaDe(user) : null;
      return { id: user.id, nome: user.name, email: user.email, papel, codigo, ficha };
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
      const ficha = await fichaDe(eu);
      const { results: medicos } = await db
        .prepare(
          `SELECT u.id, u.name AS nome, v.criado_em
             FROM vinculo v JOIN "user" u ON u.id = v.medico_id
            WHERE v.paciente_id = ? ORDER BY v.criado_em DESC`,
        )
        .bind(ficha)
        .all<{ id: string; nome: string; criado_em: number }>();
      const { results: convites } = await db
        .prepare(
          `SELECT c.id, u.name AS medico FROM convite c JOIN "user" u ON u.id = c.medico_id AND u.papel = 'medico'
            WHERE c.email = ? AND c.usado_em IS NULL AND c.expira > ?
              AND NOT EXISTS (SELECT 1 FROM vinculo v WHERE v.medico_id = c.medico_id AND v.paciente_id = ?)
            ORDER BY c.criado_em DESC`,
        )
        .bind(normalizaEmail(eu.email), Date.now(), ficha)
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
        .bind(m.id, await fichaDe(eu), Date.now())
        .run();
      return m;
    },
    /* aceitar, dentro do app, um convite que chegou no meu e-mail */
    async aceitaConviteNoApp(eu: Sessao, conviteId: string) {
      const c = await db
        .prepare("SELECT id, medico_id, paciente_id FROM convite WHERE id = ? AND email = ? AND usado_em IS NULL AND expira > ?")
        .bind(conviteId, normalizaEmail(eu.email), Date.now())
        .first<{ id: string; medico_id: string; paciente_id: string }>();
      if (!c) throw new ErroConta("convite-invalido", 404);
      await aceita(eu, c);
    },
    async recusaConvite(eu: Sessao, conviteId: string) {
      await db
        .prepare("UPDATE convite SET usado_em = ? WHERE id = ? AND email = ? AND usado_em IS NULL")
        .bind(Date.now(), conviteId, normalizaEmail(eu.email))
        .run();
    },
    async desvinculaMedico(eu: Sessao, medicoId: string) {
      await db.prepare("DELETE FROM vinculo WHERE medico_id = ? AND paciente_id = ?").bind(medicoId, await fichaDe(eu)).run();
    },

    /* ---------------- lado do medico ---------------- */

    /* As fichas que eu acompanho e os convites que EU mandei. */
    async meusPacientes(eu: string) {
      const { results: pacientes } = await db
        .prepare(
          `SELECT p.id, p.nome, u.email, (p.user_id IS NOT NULL) AS tem_conta, v.criado_em,
                  (SELECT MAX(r.atualizado) FROM prontuario r WHERE r.paciente_id = p.id) AS atualizado
             FROM vinculo v JOIN paciente p ON p.id = v.paciente_id
             LEFT JOIN "user" u ON u.id = p.user_id
            WHERE v.medico_id = ? ORDER BY p.nome COLLATE NOCASE`,
        )
        .bind(eu)
        .all<{ id: string; nome: string; email: string | null; tem_conta: number; criado_em: number; atualizado: number | null }>();
      const { results: convites } = await db
        .prepare(
          `SELECT id, paciente_id, nome, email, criado_em, expira < ? AS expirado FROM convite
            WHERE medico_id = ? AND usado_em IS NULL ORDER BY criado_em DESC`,
        )
        .bind(Date.now(), eu)
        .all<{ id: string; paciente_id: string; nome: string; email: string; criado_em: number; expirado: number }>();
      return {
        pacientes: pacientes.map((p) => ({ ...p, tem_conta: !!p.tem_conta })),
        convites: convites.map((c) => ({ ...c, expirado: !!c.expirado })),
      };
    },

    /* Abre uma ficha so com o nome. Com e-mail, ja manda o convite. */
    async novoPaciente(eu: { id: string; name: string }, nome: string, email?: string) {
      nome = confereNome(nome);
      if (email) email = confereEmail(email);
      const id = idNovo();
      const agora = Date.now();
      /* no maximo 200 fichas novas por medico por dia (o banco tem tamanho
         finito e o cadastro de medico e aberto) */
      const hoje = await db
        .prepare("SELECT COUNT(*) AS n FROM paciente WHERE criado_por = ? AND criado_em > ?")
        .bind(eu.id, agora - DIA)
        .first<{ n: number }>();
      if ((hoje?.n ?? 0) >= 200) throw new ErroConta("limite-de-fichas", 429);
      await db.batch([
        db.prepare("INSERT INTO paciente (id, nome, criado_por, criado_em) VALUES (?, ?, ?, ?)").bind(id, nome, eu.id, agora),
        db.prepare("INSERT INTO vinculo (medico_id, paciente_id, origem, criado_em) VALUES (?, ?, 'criou', ?)").bind(eu.id, id, agora),
      ]);
      if (!email) return { id, convite: null };
      /* a ficha fica aberta mesmo se o convite nao sair (ex.: limite do dia) */
      try {
        await this.convidaPaciente(eu, id, email);
        return { id, convite: "enviado" };
      } catch (e) {
        if (e instanceof ErroConta) return { id, convite: e.codigo };
        throw e;
      }
    },

    /* Convite para o e-mail do paciente assumir a ficha. A resposta e sempre
       a mesma, exista ou nao conta com esse e-mail: o medico nao fica
       sabendo quem usa o app. */
    async convidaPaciente(eu: { id: string; name: string }, pacienteId: string, email: string) {
      email = confereEmail(email);
      const p = await db
        .prepare(
          `SELECT p.nome, p.user_id FROM paciente p JOIN vinculo v ON v.paciente_id = p.id AND v.medico_id = ?
            WHERE p.id = ?`,
        )
        .bind(eu.id, pacienteId)
        .first<{ nome: string; user_id: string | null }>();
      if (!p) throw new ErroConta("paciente-nao-encontrado", 404);
      if (p.user_id) throw new ErroConta("ja-tem-conta", 409);

      const agora = Date.now();
      /* no maximo 30 convites por medico por dia (protege o nosso dominio de
         virar canal de spam) */
      const hoje = await db
        .prepare("SELECT COUNT(*) AS n FROM convite WHERE medico_id = ? AND criado_em > ?")
        .bind(eu.id, agora - DIA)
        .first<{ n: number }>();
      if ((hoje?.n ?? 0) >= LIMITE_CONVITES_DIA) throw new ErroConta("limite-de-convites", 429);

      const token = tokenNovo();
      const hash = await sha256(token);
      /* um convite pendente por ficha: se ja existe, troca e-mail e link
         (o link antigo deixa de valer) */
      const pendente = await db
        .prepare("SELECT id, email, criado_em FROM convite WHERE medico_id = ? AND paciente_id = ? AND usado_em IS NULL")
        .bind(eu.id, pacienteId)
        .first<{ id: string; email: string; criado_em: number }>();
      /* acabou de mandar para o mesmo e-mail? nao manda de novo (mesma resposta) */
      if (pendente && pendente.email === email && agora - pendente.criado_em < ESPERA_REENVIO) return { situacao: "convite-enviado" as const };
      if (pendente) {
        await db
          .prepare("UPDATE convite SET token_hash = ?, email = ?, nome = ?, criado_em = ?, expira = ? WHERE id = ?")
          .bind(hash, email, p.nome, agora, agora + VALIDADE_CONVITE, pendente.id)
          .run();
      } else {
        await db
          .prepare(
            "INSERT INTO convite (id, medico_id, paciente_id, email, nome, token_hash, criado_em, expira) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          )
          .bind(idNovo(), eu.id, pacienteId, email, p.nome, hash, agora, agora + VALIDADE_CONVITE)
          .run();
      }
      await mandaConvite(email, p.nome, eu.name, token);
      return { situacao: "convite-enviado" as const };
    },

    async reenviaConvite(eu: { id: string; name: string }, conviteId: string) {
      const c = await db
        .prepare("SELECT paciente_id, email FROM convite WHERE id = ? AND medico_id = ? AND usado_em IS NULL")
        .bind(conviteId, eu.id)
        .first<{ paciente_id: string; email: string }>();
      if (!c) throw new ErroConta("convite-invalido", 404);
      return this.convidaPaciente(eu, c.paciente_id, c.email);
    },
    async cancelaConvite(eu: string, conviteId: string) {
      await db.prepare("DELETE FROM convite WHERE id = ? AND medico_id = ? AND usado_em IS NULL").bind(conviteId, eu).run();
    },
    /* Tirar o paciente da minha lista. Ficha sem dono e sem outro medico
       (aberta por mim e nunca assumida) e apagada junto com o prontuario. */
    async desvinculaPaciente(eu: string, pacienteId: string) {
      /* so mexe em ficha que eu acompanho */
      const meu = await db.prepare("SELECT 1 AS ok FROM vinculo WHERE medico_id = ? AND paciente_id = ?").bind(eu, pacienteId).first();
      if (!meu) return;
      await db.batch([
        db.prepare("DELETE FROM vinculo WHERE medico_id = ? AND paciente_id = ?").bind(eu, pacienteId),
        db
          .prepare(
            `DELETE FROM paciente WHERE id = ? AND user_id IS NULL
               AND NOT EXISTS (SELECT 1 FROM vinculo WHERE paciente_id = ?)`,
          )
          .bind(pacienteId, pacienteId),
      ]);
      /* a ficha foi apagada: os anexos dela tambem */
      const resta = await db.prepare("SELECT 1 AS ok FROM paciente WHERE id = ?").bind(pacienteId).first();
      if (!resta) await apagaArquivos(env.ARQUIVOS, pacienteId);
    },

    /* ---------------- pelo link do e-mail ---------------- */

    async leConvite(token: string) {
      const c = await conviteValido(token);
      const conta = await db.prepare('SELECT 1 AS ok FROM "user" WHERE email = ?').bind(c.email).first();
      /* quem tem o link provou ser dono do e-mail: pode saber se ja tem conta */
      return { medico: c.medico, nome: c.nome, email: c.email, temConta: !!conta };
    },

    /* "nao sou eu": quem recebeu o convite por engano recusa pelo link */
    async recusaPeloLink(token: string) {
      const c = await conviteValido(token);
      await db.prepare("UPDATE convite SET usado_em = ? WHERE id = ? AND usado_em IS NULL").bind(Date.now(), c.id).run();
    },

    /* aceitar pelo link, ja logado com a conta do mesmo e-mail */
    async aceitaPeloLink(eu: Sessao, token: string) {
      const c = await conviteValido(token);
      if (normalizaEmail(eu.email) !== c.email) throw new ErroConta("convite-de-outro-email", 403);
      await aceita(eu, c);
    },
  };
}
