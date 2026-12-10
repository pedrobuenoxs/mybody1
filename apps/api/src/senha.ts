/* Hash de senha com PBKDF2-SHA256 do proprio Workers (crypto.subtle).
   O padrao do Better Auth (scrypt em JavaScript) pode estourar o limite
   de CPU do plano gratuito do Workers; o PBKDF2 nativo nao.
   100.000 iteracoes e o maximo que o Workers aceita para PBKDF2. */

const ITER = 100_000;

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function deB64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function derivar(senha: string, sal: Uint8Array, iter: number): Promise<Uint8Array> {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iter }, chave, 256);
  return new Uint8Array(bits);
}

export async function hashSenha(senha: string): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const h = await derivar(senha, sal, ITER);
  return `pbkdf2$${ITER}$${b64(sal)}$${b64(h)}`;
}

export async function confereSenha({ hash, password }: { hash: string; password: string }): Promise<boolean> {
  const [alg, iterTxt, salTxt, hTxt] = hash.split("$");
  if (alg !== "pbkdf2" || !iterTxt || !salTxt || !hTxt) return false;
  const esperado = deB64(hTxt);
  const obtido = await derivar(password, deB64(salTxt), Number(iterTxt));
  if (obtido.length !== esperado.length) return false;
  let dif = 0;
  for (let i = 0; i < obtido.length; i++) dif |= obtido[i]! ^ esperado[i]!;
  return dif === 0;
}
