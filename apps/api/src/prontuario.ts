import { ErroConta } from "./contas";
import type { Env } from "./env";

/* O prontuario de cada ficha: todo SQL de dado clinico fica aqui, e toda
   leitura ou gravacao passa por acesso(), que decide pelo usuario da
   sessao (nunca por algo do pedido).

   Por enquanto o prontuario e o do app antigo (legacy/), aberto dentro do
   app novo: uma linha por chave que ele grava no navegador. */

/* as chaves do app antigo que pertencem ao paciente (SYNC_KEYS do legacy) */
export const CHAVES = [
  "mybody_profile",
  "mybody_systems_v1",
  "mybody_clinical_v1",
  "mybody_exams_v1",
  "mybody_gyneco",
  "mybody_mood_v1",
  "mybody_checkin_last",
  "mybody_onbmed",
  "mybody_achados_v1",
  "mybody_fotos_v1",
] as const;

/* O medico escreve tudo. O paciente ve tudo, mas so escreve os proprios
   dados do dia a dia: perfil (idade, peso, altura), humor, check-in e
   ciclo. Exames, remedios, consultas e medidas clinicas sao do medico. */
const PACIENTE_ESCREVE = new Set(["mybody_profile", "mybody_mood_v1", "mybody_checkin_last", "mybody_gyneco"]);

/* o D1 aceita ate 2 MB por valor; fotos demais estouram (fotos vao para o R2 depois) */
const MAX_VALOR = 1_900_000;

type Quem = { id: string; papel?: string };

export function prontuario(env: Env) {
  const db = env.DB;

  /* "medico" se tem vinculo com a ficha; "paciente" se a ficha e dele; senao nada.
     Sem acesso, a resposta e a mesma de ficha inexistente. */
  async function acesso(eu: Quem, pacienteId: string): Promise<"medico" | "paciente"> {
    const r =
      eu.papel === "medico"
        ? await db.prepare("SELECT 1 AS ok FROM vinculo WHERE medico_id = ? AND paciente_id = ?").bind(eu.id, pacienteId).first()
        : await db.prepare("SELECT 1 AS ok FROM paciente WHERE id = ? AND user_id = ?").bind(pacienteId, eu.id).first();
    if (!r) throw new ErroConta("paciente-nao-encontrado", 404);
    return eu.papel === "medico" ? "medico" : "paciente";
  }

  return {
    async le(eu: Quem, pacienteId: string) {
      const papel = await acesso(eu, pacienteId);
      const p = await db.prepare("SELECT nome FROM paciente WHERE id = ?").bind(pacienteId).first<{ nome: string }>();
      const { results } = await db
        .prepare("SELECT chave, valor FROM prontuario WHERE paciente_id = ?")
        .bind(pacienteId)
        .all<{ chave: string; valor: string }>();
      const dados: Record<string, string> = {};
      for (const r of results) dados[r.chave] = r.valor;
      return { id: pacienteId, nome: p?.nome ?? "", papel, dados };
    },

    /* grava as chaves recebidas (as outras ficam como estao) */
    async grava(eu: Quem, pacienteId: string, dados: unknown) {
      const papel = await acesso(eu, pacienteId);
      if (!dados || typeof dados !== "object") throw new ErroConta("dados-invalidos");
      const agora = Date.now();
      const passos: D1PreparedStatement[] = [];
      let nome: string | null = null;
      const ignoradas: string[] = [];
      for (const chave of CHAVES) {
        const valor = (dados as Record<string, unknown>)[chave];
        if (typeof valor !== "string") continue;
        if (papel === "paciente" && !PACIENTE_ESCREVE.has(chave)) {
          ignoradas.push(chave);
          continue;
        }
        /* em bytes: texto com acento ocupa mais que o numero de letras */
        if (new TextEncoder().encode(valor).length > MAX_VALOR) throw new ErroConta("grande-demais", 413);
        passos.push(
          db
            .prepare(
              `INSERT INTO prontuario (paciente_id, chave, valor, atualizado, por) VALUES (?, ?, ?, ?, ?)
               ON CONFLICT (paciente_id, chave) DO UPDATE SET valor = excluded.valor, atualizado = excluded.atualizado, por = excluded.por
               WHERE prontuario.valor <> excluded.valor`,
            )
            .bind(pacienteId, chave, valor, agora, eu.id),
        );
        if (chave === "mybody_profile") {
          try {
            const n = String(JSON.parse(valor)?.nome ?? "").trim();
            if (n && n.length <= 120) nome = n;
          } catch {
            /* perfil ilegivel: o nome da lista fica como estava */
          }
        }
      }
      /* o nome da lista acompanha o nome do perfil, na ficha sem conta (na
         ficha com conta, o nome e o da pessoa) */
      if (nome)
        passos.push(db.prepare("UPDATE paciente SET nome = ? WHERE id = ? AND user_id IS NULL").bind(nome, pacienteId));
      if (passos.length) await db.batch(passos);
      /* o que o paciente tentou gravar e e so do medico: a tela avisa */
      return { ok: true, ignoradas };
    },
  };
}
