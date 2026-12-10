import type { Env } from "./env";

/* Envio de e-mail pelo Resend (https://resend.com).
   So passam por ele: nome, e-mail, o codigo de entrada e o link do convite. Nunca dado de saude.

   Sem RESEND_API_KEY (testes e desenvolvimento local), o e-mail nao sai:
   fica guardado em CAIXA_DE_TESTE, para os testes lerem o link. Em
   producao, a falta da chave e erro. */

export type Email = { para: string; assunto: string; texto: string; html: string };

export const CAIXA_DE_TESTE: Email[] = [];

export async function enviaEmail(env: Env, e: Email): Promise<void> {
  if (!env.RESEND_API_KEY) {
    if (env.EMAIL_MODO === "teste") {
      CAIXA_DE_TESTE.push(e);
      return;
    }
    /* desenvolvimento local (EMAIL_MODO=terminal so no .dev.vars, que nao
       sobe para a Cloudflare): mostra o e-mail no terminal do wrangler dev */
    if (env.EMAIL_MODO === "terminal") {
      console.log(`\n[e-mail local] para ${e.para}\n${e.texto}\n`);
      return;
    }
    throw new Error("RESEND_API_KEY ausente");
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_DE, to: [e.para], subject: e.assunto, text: e.texto, html: e.html }),
  });
  /* nao registra o corpo: tem o link, que da acesso a conta */
  if (!r.ok) throw new Error(`resend ${r.status}`);
}

function esc(t: string): string {
  return t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/* E-mail do codigo de entrada: o codigo grande, sem botao. */
export function modeloCodigo(codigo: string): Pick<Email, "texto" | "html"> {
  const texto = `Seu código do MYBODY: ${codigo}\n\nDigite no app para entrar. Vale por 10 minutos.\n\nSe não foi você, pode ignorar.\n\nMYBODY`;
  const html = `<!doctype html><html><body style="margin:0;background:#eef1f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#16242c">
<div style="max-width:460px;margin:0 auto;padding:32px 22px">
<div style="font-size:20px;font-weight:800">MY<span style="color:#e10600">BODY</span></div>
<div style="background:#fff;border-radius:18px;padding:24px;margin-top:20px;text-align:center">
<p style="font-size:15px;color:#62727a;margin:0 0 14px">Seu código para entrar</p>
<div style="font-size:38px;font-weight:800;letter-spacing:8px">${esc(codigo)}</div>
<p style="font-size:13px;color:#62727a;margin:14px 0 0">Vale por 10 minutos.</p>
</div>
<p style="font-size:12px;color:#9aa6ac;margin-top:18px">Se não foi você, pode ignorar.</p>
</div></body></html>`;
  return { texto, html };
}

/* Modelo com botao (convite do medico). */
export function modelo(titulo: string, paragrafo: string, botao: string, link: string): Pick<Email, "texto" | "html"> {
  const texto = `${titulo}\n\n${paragrafo}\n\n${botao}: ${link}\n\nSe você não esperava este e-mail, pode ignorar.\n\nMYBODY`;
  const html = `<!doctype html><html><body style="margin:0;background:#eef1f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#16242c">
<div style="max-width:460px;margin:0 auto;padding:32px 22px">
<div style="font-size:20px;font-weight:800">MY<span style="color:#e10600">BODY</span></div>
<div style="background:#fff;border-radius:18px;padding:24px;margin-top:20px">
<h1 style="font-size:22px;margin:0 0 12px">${esc(titulo)}</h1>
<p style="font-size:15px;line-height:1.5;color:#62727a;margin:0 0 22px">${esc(paragrafo)}</p>
<a href="${esc(link)}" style="display:block;text-align:center;background:#e10600;color:#fff;text-decoration:none;font-weight:600;padding:15px;border-radius:14px">${esc(botao)}</a>
</div>
<p style="font-size:12px;color:#9aa6ac;margin-top:18px">Se você não esperava este e-mail, pode ignorar.</p>
</div></body></html>`;
  return { texto, html };
}
