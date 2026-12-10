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

/* Arquivos anexados aos exames (PDF ou foto), no R2, em <ficha>/<chave>.
   A chave e a do app antigo: "exam_" + data em milissegundos. So PDF e
   imagem: a tela abre o arquivo no navegador, e outro tipo (HTML, por
   exemplo) poderia rodar codigo dentro do app. */
const CHAVE_ARQUIVO = /^exam_\d{1,16}$/;
const TIPOS_ARQUIVO = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif"]);
export const MAX_ARQUIVO = 15 * 1024 * 1024; /* o mesmo limite do app antigo */
const MAX_ARQUIVOS_POR_FICHA = 300;
/* anexo novo ainda sem exame salvo (o envio do exame vem logo depois) */
const TOLERANCIA_ARQUIVO_SOLTO = 60 * 60 * 1000;

/* apaga os arquivos de uma ficha que deixou de existir */
export async function apagaArquivos(r2: R2Bucket, pacienteId: string) {
  let cursor: string | undefined;
  do {
    const l = await r2.list({ prefix: `${pacienteId}/`, cursor });
    if (l.objects.length) await r2.delete(l.objects.map((o) => o.key));
    cursor = l.truncated ? l.cursor : undefined;
  } while (cursor);
}

export function prontuario(env: Env) {
  const db = env.DB;

  /* "medico" se tem vinculo com a ficha; "paciente" se a ficha e dele; senao nada.
     Sem acesso, a resposta e a mesma de ficha inexistente. */
  /* apaga do R2 os anexos que nenhum exame da ficha cita */
  async function varreArquivos(pacienteId: string) {
    const r = await db
      .prepare("SELECT valor FROM prontuario WHERE paciente_id = ? AND chave = 'mybody_exams_v1'")
      .bind(pacienteId)
      .first<{ valor: string }>();
    const usados = new Set<string>();
    try {
      for (const e of JSON.parse(r?.valor ?? "[]")) if (e && e.f && e.ts) usados.add(`${pacienteId}/exam_${e.ts}`);
    } catch {
      return; /* lista ilegivel: nao apaga nada */
    }
    const velho = Date.now() - TOLERANCIA_ARQUIVO_SOLTO;
    let cursor: string | undefined;
    do {
      const l = await env.ARQUIVOS.list({ prefix: `${pacienteId}/`, cursor, include: ["customMetadata"] });
      const enviado = (o: R2Object) => Number(o.customMetadata?.enviado) || o.uploaded.getTime();
      const soltos = l.objects.filter((o) => !usados.has(o.key) && enviado(o) < velho).map((o) => o.key);
      if (soltos.length) await env.ARQUIVOS.delete(soltos);
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
  }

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
      /* a lista de exames mudou: apaga os anexos que nenhum exame usa mais.
         Quem apaga arquivo e so isto (nunca a tela): assim um exame que
         volta (salvamento que falhou, outra aba) nao perde o arquivo. */
      if (papel === "medico" && typeof (dados as Record<string, unknown>)["mybody_exams_v1"] === "string")
        await varreArquivos(pacienteId);
      /* o que o paciente tentou gravar e e so do medico: a tela avisa */
      return { ok: true, ignoradas };
    },

    /* anexo de exame: o medico grava, os dois leem; apagar e pela varredura */
    async guardaArquivo(eu: Quem, pacienteId: string, chave: string, tipo: string, corpo: ArrayBuffer) {
      if ((await acesso(eu, pacienteId)) !== "medico") throw new ErroConta("so-para-medico", 403);
      if (!CHAVE_ARQUIVO.test(chave)) throw new ErroConta("arquivo-invalido");
      const t = tipo.split(";")[0]!.trim().toLowerCase();
      if (!TIPOS_ARQUIVO.has(t)) throw new ErroConta("tipo-de-arquivo", 415);
      if (!corpo.byteLength) throw new ErroConta("arquivo-invalido");
      if (corpo.byteLength > MAX_ARQUIVO) throw new ErroConta("grande-demais", 413);
      /* cada exame tem o seu arquivo: nao troca o de ninguem */
      if (await env.ARQUIVOS.head(`${pacienteId}/${chave}`)) throw new ErroConta("arquivo-existe", 409);
      const l = await env.ARQUIVOS.list({ prefix: `${pacienteId}/`, limit: MAX_ARQUIVOS_POR_FICHA });
      if (l.objects.length >= MAX_ARQUIVOS_POR_FICHA) throw new ErroConta("muitos-arquivos", 413);
      await env.ARQUIVOS.put(`${pacienteId}/${chave}`, corpo, { httpMetadata: { contentType: t }, customMetadata: { enviado: String(Date.now()) } });
    },

    async leArquivo(eu: Quem, pacienteId: string, chave: string) {
      await acesso(eu, pacienteId);
      if (!CHAVE_ARQUIVO.test(chave)) throw new ErroConta("arquivo-invalido");
      const o = await env.ARQUIVOS.get(`${pacienteId}/${chave}`);
      if (!o) throw new ErroConta("arquivo-nao-encontrado", 404);
      const tipo = o.httpMetadata?.contentType ?? "";
      return { corpo: o.body, tipo: TIPOS_ARQUIVO.has(tipo) ? tipo : "application/octet-stream" };
    },
  };
}
