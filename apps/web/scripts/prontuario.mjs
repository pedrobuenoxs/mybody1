/* Monta o prontuario (o app antigo) dentro do app novo, em
   public/prontuario/ (gerado a cada build, fora do git).

   O original em legacy/ nao muda. Aqui so se aplicam remendos pequenos,
   cada um conferido: se o legacy mudar e um remendo nao encaixar, o build
   para com erro, em vez de publicar algo quebrado. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const legacy = join(web, "..", "..", "legacy");
const destino = join(web, "public", "prontuario");

let html = readFileSync(join(legacy, "index.html"), "utf8");

function remenda(nome, velho, novo) {
  const n = html.split(velho).length - 1;
  if (n !== 1) throw new Error(`remendo "${nome}": esperava achar 1 vez, achei ${n}`);
  html = html.replace(velho, () => novo);
}

/* a ponte com o servidor no lugar da antiga ponte com o Firebase */
remenda("ponte", '<script src="mybody-api.js?v=3"></script>', '<script src="ponte.js?v=1"></script>');

/* abre direto a ficha pedida (sem a lista de pacientes do app antigo);
   ficha nova, sem perfil: vai para o cadastro com o nome ja preenchido */
remenda(
  "abre a ficha",
  "ptBind();show('pts');",
  "ptBind();var _P=window.MYBODY_PRONTUARIO;" +
    "if(_P){ptOpen(_P.id);if(!profile){novoPaciente=true;try{el('name').value=_P.nome||'';el('onbTitle').textContent='Dados do paciente';}catch(e){}show('onb');}else show('home');}" +
    "else show('pts');",
);

/* "voltar para a lista" volta para o app novo, depois de salvar */
remenda(
  "voltar",
  "el('toPts').onclick=function(){ptClose();show('pts');};",
  "el('toPts').onclick=function(){if(window.MYBODY_PRONTUARIO){try{ptPersist();}catch(e){}window.MYBODY_PRONTUARIO.voltar();}else{ptClose();show('pts');}};",
);

/* sem a barra do "modo local" (backup, usar conta): aqui o servidor guarda tudo */
remenda(
  "barra do modo local",
  "var b=el('lcBar');if(!b)return;",
  "var b=el('lcBar');if(!b)return;if(window.MYBODY_PRONTUARIO){b.classList.add('hidden');return;}",
);

/* sem a abertura de 2 segundos */
remenda("abertura", "reduce?700:2300", "window.MYBODY_PRONTUARIO?0:(reduce?700:2300)");

/* clima desligado: mandaria a localizacao do aparelho para um servico de fora */
remenda("clima", "if(!navigator.geolocation){cb(null);return;}", "cb(null);return;");

/* arquivos anexados aos exames (PDF/foto): no app antigo ficavam so neste
   aparelho (IndexedDB). Agora vao para o servidor (R2), pela ponte. As
   tres funcoes de arquivo passam a chamar MYBODY_PRONTUARIO.arquivo. */
remenda("anexos: sempre", "var HASIDB=typeof indexedDB!=='undefined';", "var HASIDB=true;");
{
  const ini = "function putFile(key,blob,cb){";
  const fim = "function renderExames(){";
  const a = html.indexOf(ini);
  const b = html.indexOf(fim);
  if (a < 0 || b < a || html.indexOf(ini, a + 1) >= 0 || b - a > 1500) throw new Error('remendo "anexos no servidor": funcoes de arquivo nao encontradas');
  html =
    html.slice(0, a) +
    "function putFile(key,blob,cb){MYBODY_PRONTUARIO.arquivo.guarda(key,blob,cb);}\n" +
    "  function getFile(key,cb){MYBODY_PRONTUARIO.arquivo.le(key,cb);}\n" +
    "  function delFile(key){MYBODY_PRONTUARIO.arquivo.apaga(key);}\n  " +
    html.slice(b);
}
remenda(
  "anexos: privacidade",
  "Os PDFs e fotos anexados aos exames <b>não saem do aparelho</b>. Não são enviados e não voltam na troca de aparelho.",
  "Os PDFs e fotos anexados aos exames ficam guardados no servidor, junto com a ficha.",
);
remenda(
  "anexos: aviso",
  "Não encontrei o arquivo neste aparelho. Anexos ficam salvos no aparelho em que foram adicionados.",
  "Não consegui abrir o arquivo. Confira a internet e tente de novo.",
);

/* A ficha aberta fica na memoria DESTA aba (sessionStorage), nao no
   localStorage, que e um so para todas as abas: com duas fichas abertas
   em duas abas, os dados de um paciente iam parar na ficha do outro.
   O app antigo usa localStorage em ~60 lugares; troca todos. */
const usos = html.split("localStorage").length - 1;
if (usos < 50) throw new Error(`remendo "por aba": esperava ~60 usos de localStorage, achei ${usos}`);
html = html.replaceAll("localStorage", "sessionStorage");

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });
writeFileSync(join(destino, "index.html"), html);
cpSync(join(web, "prontuario", "ponte.js"), join(destino, "ponte.js"));
for (const f of ["corpo.glb", "anatomia.glb", "rosto.jpg", "corpos"]) cpSync(join(legacy, f), join(destino, f), { recursive: true });
console.log("prontuario montado em public/prontuario/");

/* Arquivos 3D do avatar novo (React), num caminho proprio e com versao:
   public/3d/v1/. O celular guarda GLB por muito tempo; quando um GLB
   mudar, suba a versao AQUI e em src/avatar/corpo.ts (BASE_3D). O build
   confere que as duas estao iguais. */
const VERSAO_3D = "v1";
const base3d = `/3d/${VERSAO_3D}/`;
const corpoTs = readFileSync(join(web, "src", "avatar", "corpo.ts"), "utf8");
if (!corpoTs.includes(`BASE_3D = "${base3d}"`)) throw new Error(`versao 3D: src/avatar/corpo.ts deveria ter BASE_3D = "${base3d}"`);
const destino3d = join(web, "public", "3d");
rmSync(destino3d, { recursive: true, force: true });
mkdirSync(join(destino3d, VERSAO_3D), { recursive: true });
for (const f of ["anatomia.glb", "rosto.jpg", "corpos"]) cpSync(join(legacy, f), join(destino3d, VERSAO_3D, f), { recursive: true });
console.log(`avatar 3D em public${base3d}`);
