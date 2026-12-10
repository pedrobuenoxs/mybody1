/* Anexos dos exames (PDF, foto): ficam no servidor, em
   /api/prontuario/:id/arquivos/exam_<ts>. So o medico envia; os dois abrem.
   Nao ha "apagar": quando o exame sai da lista salva, o servidor varre o
   arquivo (assim um salvamento que falha nao perde o anexo). */

/* a mesma lista do servidor (TIPOS_ARQUIVO em apps/api/src/prontuario.ts) */
export const TIPOS_ANEXO = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif|gif))$/;
/* o mesmo limite do app antigo e do servidor (MAX_ARQUIVO) */
export const MAX_ANEXO = 15 * 1024 * 1024;

export type ResultadoEnvio = "ok" | "existe" | "tipo" | "grande" | "sessao" | "erro";

export function urlArquivo(id: string, chave: string): string {
  return `/api/prontuario/${encodeURIComponent(id)}/arquivos/${encodeURIComponent(chave)}`;
}

/* confere antes de enviar (o servidor confere de novo) */
export function confereAnexo(f: File): "ok" | "tipo" | "grande" {
  if (!TIPOS_ANEXO.test(f.type || "")) return "tipo";
  if (f.size > MAX_ANEXO) return "grande";
  return "ok";
}

/* envia o arquivo cru, com o tipo no Content-Type */
export async function guardaArquivo(id: string, chave: string, f: File): Promise<ResultadoEnvio> {
  try {
    const r = await fetch(urlArquivo(id, chave), {
      method: "PUT",
      body: f,
      headers: { "Content-Type": f.type || "application/octet-stream" },
      credentials: "same-origin",
    });
    if (r.ok) return "ok";
    if (r.status === 409) return "existe";
    if (r.status === 415) return "tipo";
    if (r.status === 413) return "grande";
    if (r.status === 401) return "sessao";
    return "erro";
  } catch {
    return "erro";
  }
}

/* abre o anexo numa aba nova: baixa, vira endereco local e solta depois */
export async function abreArquivo(id: string, chave: string): Promise<boolean> {
  let blob: Blob;
  try {
    const r = await fetch(urlArquivo(id, chave), { credentials: "same-origin" });
    if (!r.ok) return false;
    blob = await r.blob();
    /* o endereco local herda a origem do app: so abre os tipos aceitos */
    if (!TIPOS_ANEXO.test(blob.type)) return false;
  } catch {
    return false;
  }
  const u = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = u;
  a.target = "_blank";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  /* o antigo soltava em 5 s; um PDF grande no celular pode demorar mais para abrir */
  setTimeout(() => {
    URL.revokeObjectURL(u);
    a.remove();
  }, 60000);
  return true;
}
