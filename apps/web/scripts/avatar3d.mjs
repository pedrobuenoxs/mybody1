/* Copia os arquivos 3D do avatar (corpos, anatomia, rosto) de legacy/
   para public/3d/v1/ (gerado a cada build, fora do git).

   O celular guarda GLB por muito tempo: quando um GLB mudar, suba a versao
   AQUI e em src/avatar/corpo.ts (BASE_3D). O build confere que as duas
   estao iguais. */
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const legacy = join(web, "..", "..", "legacy");

const VERSAO_3D = "v1";
const base3d = `/3d/${VERSAO_3D}/`;
const corpoTs = readFileSync(join(web, "src", "avatar", "corpo.ts"), "utf8");
if (!corpoTs.includes(`BASE_3D = "${base3d}"`)) throw new Error(`versao 3D: src/avatar/corpo.ts deveria ter BASE_3D = "${base3d}"`);
const destino3d = join(web, "public", "3d");
rmSync(destino3d, { recursive: true, force: true });
mkdirSync(join(destino3d, VERSAO_3D), { recursive: true });
for (const f of ["anatomia.glb", "rosto.jpg", "corpos"]) cpSync(join(legacy, f), join(destino3d, VERSAO_3D, f), { recursive: true });
console.log(`avatar 3D em public${base3d}`);
