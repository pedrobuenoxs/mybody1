import type { Env } from "./env";

/* TODO acesso a dados de paciente passa por aqui. Cada consulta amarra
   "dono = ?" ao id do usuario da sessao. O D1 nao tem RLS como o
   Postgres; a protecao e esta. Nao escreva SQL de paciente fora deste
   arquivo. */

type Json = Record<string, unknown>;

/* merge = como o set(..., {merge:true}) do Firestore: junta os campos de
   cima, mantendo os que nao vieram. Sem merge, substitui o documento. */
function conflito(merge: boolean, tabela: "registro" | "paciente", chave: string) {
  const novo = merge ? `json_patch(${tabela}.dados, excluded.dados)` : "excluded.dados";
  return `ON CONFLICT(${chave}) DO UPDATE SET dados = ${novo}, atualizado = excluded.atualizado`;
}

export function dadosDo(env: Env, dono: string) {
  const db = env.DB;
  return {
    async lerRegistro(): Promise<Json | null> {
      const r = await db.prepare("SELECT dados FROM registro WHERE dono = ?").bind(dono).first<{ dados: string }>();
      return r ? (JSON.parse(r.dados) as Json) : null;
    },
    async gravarRegistro(dados: Json, merge: boolean) {
      await db
        .prepare(`INSERT INTO registro (dono, dados, atualizado) VALUES (?, ?, ?) ${conflito(merge, "registro", "dono")}`)
        .bind(dono, JSON.stringify(dados), Date.now())
        .run();
    },
    async listarPacientes(): Promise<{ id: string; dados: Json }[]> {
      const { results } = await db
        .prepare("SELECT id, dados FROM paciente WHERE dono = ?")
        .bind(dono)
        .all<{ id: string; dados: string }>();
      return results.map((r) => ({ id: r.id, dados: JSON.parse(r.dados) as Json }));
    },
    async gravarPaciente(id: string, dados: Json, merge: boolean) {
      await db
        .prepare(
          `INSERT INTO paciente (dono, id, dados, atualizado) VALUES (?, ?, ?, ?) ${conflito(merge, "paciente", "dono, id")}`,
        )
        .bind(dono, id, JSON.stringify(dados), Date.now())
        .run();
    },
    async apagarPaciente(id: string) {
      await db.prepare("DELETE FROM paciente WHERE dono = ? AND id = ?").bind(dono, id).run();
    },
    /* apaga o registro e todos os pacientes, mas mantem a conta */
    async apagarDados() {
      await db.batch([
        db.prepare("DELETE FROM paciente WHERE dono = ?").bind(dono),
        db.prepare("DELETE FROM registro WHERE dono = ?").bind(dono),
      ]);
    },
    /* apaga tudo, inclusive a conta e as sessoes */
    async apagarConta() {
      await db.batch([
        db.prepare("DELETE FROM paciente WHERE dono = ?").bind(dono),
        db.prepare("DELETE FROM registro WHERE dono = ?").bind(dono),
        db.prepare('DELETE FROM "session" WHERE "userId" = ?').bind(dono),
        db.prepare('DELETE FROM "account" WHERE "userId" = ?').bind(dono),
        db.prepare('DELETE FROM "user" WHERE "id" = ?').bind(dono),
      ]);
    },
  };
}
