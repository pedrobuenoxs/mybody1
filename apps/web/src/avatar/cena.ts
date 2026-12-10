/* Pecas do avatar em three.js, portadas do app antigo (legacy/index.html,
   linhas ~5963-6830). Os numeros (cores, rugosidade, posicoes, faixas do
   shader) sao os mesmos de la; so a forma de escrever mudou.

   Cor: o app antigo (three r128) convertia cada cor de sRGB para linear na
   mao (SC, linMat). O three atual faz isso sozinho (ColorManagement): new
   Color("#36d39a") ja vem linear. Por isso aqui nao ha SC.

   Luz: o three atual usa luz "fisica"; para dar o mesmo brilho do r128
   as intensidades das luzes sao multiplicadas por PI (guia de migracao
   do three, r155). */
import * as THREE from "three";
import type { Estado, Sistema } from "../api";

/* ---------- cores (legacy CLR/HEX, ORG_COL, RGB) ---------- */
export const HEX: Record<Estado, string> = { ok: "#36d39a", warn: "#f2b13c", alert: "#ff6b5e", none: "#8896a0" };
export const STX: Record<Estado, string> = { ok: "Sem alerta", warn: "Acompanhar", alert: "Atenção", none: "Sem dados" };
const ORG_COL: Record<Sistema, number> = { snc: 0x8b6fc4, cardio: 0xd1495b, resp: 0x4a90b8, gastro: 0xc98a3e, renal: 0x5aa87a };
const RGB: Record<Sistema, string> = {
  snc: "rgb(139,111,196)",
  cardio: "rgb(209,73,91)",
  resp: "rgb(74,144,184)",
  gastro: "rgb(201,138,62)",
  renal: "rgb(90,168,122)",
};
/* posicao das marcas no corpo neutro (legacy MARK_POS) */
export const MARK_POS: Record<Sistema, [number, number, number]> = {
  snc: [0, 0.845, 0.04],
  cardio: [0.03, 0.405, 0.056],
  resp: [-0.085, 0.395, 0.058],
  gastro: [0, 0.215, 0.046],
  renal: [0.125, 0.27, -0.03],
};

/* ---------- respiracao ("vida", legacy VIDA_GLSL) ----------
   Movimento feito no vertice, por formula: os GLB nao tem esqueleto.
   Os mesmos objetos de uniforme vao para pele, cabelo, olhos e roupa,
   para o peito nao atravessar a camisa. */
export type Vida = { vT: { value: number }; vResp: { value: number }; vAmp: { value: number } };
export const novaVida = (resp: number): Vida => ({ vT: { value: 0 }, vResp: { value: resp }, vAmp: { value: 1 } });

const VIDA_GLSL = /* glsl */ `
uniform float vT;uniform float vResp;uniform float vAmp;
vec3 vidaDesloca(vec3 p){
  float y=p.y;
  float fx=exp(-pow((y-0.33)/0.19,2.0));
  float ciclo=sin(6.2831853*vResp*vT)*0.5+0.5;
  float sopro=pow(ciclo,1.4);
  float e=sopro*vAmp;
  p.z+=fx*e*0.013;
  p.x+=fx*e*0.004*sign(p.x+0.0001);
  p.y+=smoothstep(0.30,0.52,y)*e*0.005;
  float h=smoothstep(0.50,0.70,y);
  if(h>0.0){
    float a=sin(vT*0.37)*0.016+sin(vT*0.81+2.1)*0.006;
    float b=sin(vT*0.29+1.7)*0.012;
    vec3 piv=vec3(0.0,0.56,0.0); vec3 r=p-piv;
    float ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
    vec3 q=vec3(r.x*ca-r.z*sa, r.y, r.x*sa+r.z*ca);
    q=vec3(q.x, q.y*cb-q.z*sb, q.y*sb+q.z*cb);
    p=mix(p,piv+q,h);
  }
  return p;
}
`;

type Shader = THREE.WebGLProgramParametersWithUniforms;
function vidaNoVertice(sh: Shader, vida: Vida) {
  Object.assign(sh.uniforms, vida);
  sh.vertexShader =
    VIDA_GLSL + "\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n\ttransformed = vidaDesloca(transformed);");
}
function comVida<M extends THREE.Material>(m: M, vida: Vida): M {
  m.onBeforeCompile = (sh) => vidaNoVertice(sh, vida);
  m.customProgramCacheKey = () => "mybody-vida";
  return m;
}

/* ---------- pele (legacy BODY_FRAG, bodyShader, skinMaterial) ----------
   modo 1 = vestido (pele opaca); modo 0 = orgaos (tronco translucido,
   cabeca e membros opacos, nuca e calota translucidas para ver o cerebro).
   So o caminho do "corpo novo" (os 30 GLB) foi portado: o corpo antigo
   embutido e a roupa desenhada por shader nao existem mais aqui. */
const BODY_FRAG = /* glsl */ `
  float bx = abs(vBodyPos.x); float by = vBodyPos.y;
#if defined( USE_COLOR_ALPHA )
  vec3 pele = uSkin * vColor.rgb;
#elif defined( USE_COLOR )
  vec3 pele = uSkin * vColor;
#else
  vec3 pele = uSkin;
#endif
#ifdef USE_MAP
  pele *= texture2D( map, vMapUv ).rgb;
#endif
  if(uMode > 0.5){
    diffuseColor.rgb = pele;
  } else {
    float a = uAlpha;
    float hy = by;
    a = mix(a, 0.96, smoothstep(0.623,0.681,hy));
    float hz = vBodyPos.z;
    float cabeca = smoothstep(0.660,0.710,hy);
    float nuca   = 1.0 - smoothstep(-0.055,0.005,hz);
    float calota = smoothstep(0.726,0.792,hy);
    a = mix(a, 0.40, clamp(max(nuca,calota),0.0,1.0) * cabeca);
    float limb = max(smoothstep(0.175,0.245,bx), 1.0-smoothstep(-0.34,-0.25,by));
    a = mix(a, 1.0, clamp(limb,0.0,1.0));
    diffuseColor.rgb = pele;
    diffuseColor.a = a;
  }
`;

export function materialPele(pele: string, vestido: boolean, rosto: THREE.Texture | null, vida: Vida) {
  const col = new THREE.Color(pele);
  const m = new THREE.MeshPhysicalMaterial({
    color: col,
    roughness: 0.56,
    metalness: 0,
    emissive: col.clone().multiplyScalar(vestido ? 0.03 : 0.05),
    emissiveIntensity: 0.3,
    envMapIntensity: 0.42,
    clearcoat: 0.26,
    clearcoatRoughness: 0.55,
  });
  if (!vestido) {
    m.transparent = true;
    m.opacity = 1; /* a transparencia vem do shader, por regiao */
    m.depthWrite = true;
  }
  if (rosto) m.map = rosto;
  const modo = vestido ? 1 : 0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAlpha = { value: vestido ? 1.0 : 0.3 };
    sh.uniforms.uMode = { value: modo };
    sh.uniforms.uSkin = { value: new THREE.Vector3(col.r, col.g, col.b) };
    sh.vertexShader = "varying vec3 vBodyPos;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n\tvBodyPos = position;");
    vidaNoVertice(sh, vida);
    sh.fragmentShader =
      "uniform float uAlpha;uniform float uMode;uniform vec3 uSkin;varying vec3 vBodyPos;\n" +
      sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + BODY_FRAG);
  };
  m.customProgramCacheKey = () => `mybody-pele-${modo}-${m.map ? 1 : 0}`;
  return m;
}

/* ---------- pecas do GLB (legacy materialPeca, materialOlhos, tintModel) ---------- */
const COR_PECA: Record<string, string> = { cabelo: "#2a2119", camiseta: "#4d7a9c", calca: "#343b4c", sapato: "#24272f" };
const PECA_OLHO = new Set(["olhos", "iris", "iris_2", "pupila", "pupila_2", "brilho", "brilho_2"]);
const PECA_ROUPA = new Set(["camiseta", "calca", "sapato"]);

/* troca os materiais do corpo carregado; devolve os materiais criados
   (para descartar depois) */
export function pintaCorpo(
  raiz: THREE.Object3D,
  o: { pele: string; cabelo: string; vestido: boolean; rosto: THREE.Texture | null; vida: Vida },
): THREE.Material[] {
  const criados: THREE.Material[] = [];
  raiz.traverse((x) => {
    if (!(x instanceof THREE.Mesh) || x.userData.semTinta) return;
    x.frustumCulled = false;
    if (PECA_OLHO.has(x.name)) {
      const m = comVida(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0, vertexColors: true }), o.vida);
      if (x.name.startsWith("brilho")) {
        m.emissive = new THREE.Color(0xffffff);
        m.emissiveIntensity = 0.55;
      }
      x.material = m;
      x.renderOrder = x.name === "olhos" ? 2 : 3;
      x.visible = true;
      criados.push(m);
      return;
    }
    if (x.name === "cabelo" || PECA_ROUPA.has(x.name)) {
      const nome = x.name;
      const m = comVida(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(nome === "cabelo" ? o.cabelo : COR_PECA[nome]),
          roughness: nome === "cabelo" ? 0.5 : nome === "sapato" ? 0.45 : 0.72,
          metalness: 0,
        }),
        o.vida,
      );
      if (nome === "cabelo") {
        m.side = THREE.DoubleSide;
        /* na tela dos orgaos o cabelo opaco tapava o cerebro */
        if (!o.vestido) {
          m.transparent = true;
          m.opacity = 0.3;
          m.depthWrite = false;
        }
        x.visible = true;
      } else x.visible = o.vestido;
      x.material = m;
      x.renderOrder = 2;
      criados.push(m);
      return;
    }
    /* a pele (unica malha que sobra); a textura do rosto vale para os 30 corpos */
    const temUv = !!x.geometry.attributes.uv;
    const m = materialPele(o.pele, o.vestido, temUv ? o.rosto : null, o.vida);
    m.vertexColors = !!x.geometry.attributes.color;
    x.material = m;
    x.renderOrder = o.vestido ? 1 : 3;
    criados.push(m);
  });
  return criados;
}

/* ---------- orgaos (legacy organMaterial, tomOrgao, markerMaterial, ossoMaterial) ---------- */
/* a cor do sistema; em "warn"/"alert" puxa 45% para amarelo/vermelho.
   "ok" e "none" ficam na cor propria do sistema, como no app antigo. */
function corDoOrgao(id: Sistema, estado: Estado) {
  const c = new THREE.Color(ORG_COL[id]);
  if (estado === "warn" || estado === "alert") c.lerp(new THREE.Color(HEX[estado]), 0.45);
  return c;
}
/* cada peca do mesmo sistema um tom mais claro ou escuro, pelo nome, para
   figado, estomago e alcas nao virarem uma mancha so */
export function materialOrgao(id: Sistema, estado: Estado, nome: string) {
  const base = corDoOrgao(id, estado);
  let h = 0;
  for (let i = 0; i < nome.length; i++) h = (h * 31 + nome.charCodeAt(i)) & 0xffff;
  const f = 1 + ((h % 9) - 4) * 0.052;
  const c = new THREE.Color().setRGB(Math.min(1, base.r * f), Math.min(1, base.g * f), Math.min(1, base.b * f));
  return new THREE.MeshPhysicalMaterial({
    color: c,
    roughness: 0.34,
    metalness: 0,
    emissive: c.clone().multiplyScalar(0.5),
    emissiveIntensity: 0.85,
    envMapIntensity: 0.6,
    clearcoat: 0.7,
    clearcoatRoughness: 0.28,
  });
}
export function materialMarca(estado: Estado) {
  const c = new THREE.Color(0x1d2430);
  if (estado === "warn" || estado === "alert") c.lerp(new THREE.Color(HEX[estado]), 0.7);
  return new THREE.MeshStandardMaterial({
    color: c,
    emissive: c.clone().multiplyScalar(0.55),
    emissiveIntensity: 0.9,
    roughness: 0.22,
    metalness: 0.15,
    depthTest: false,
  });
}
/* esqueleto de fundo: tom de osso, translucido, atras dos orgaos */
export function materialOsso() {
  const c = new THREE.Color(0xcac2b2);
  return new THREE.MeshStandardMaterial({
    color: c,
    roughness: 0.72,
    metalness: 0,
    emissive: c.clone().multiplyScalar(0.26),
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
}

/* halo da marca (legacy glowSprite): degrade radial desenhado em canvas */
export function texturaHalo(id: Sistema) {
  const hex = RGB[id];
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const rg = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  rg.addColorStop(0, "rgba(255,255,255,0.9)");
  rg.addColorStop(0.2, hex);
  rg.addColorStop(0.42, hex.replace(")", ",0.34)").replace("rgb", "rgba"));
  rg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = rg;
  g.beginPath();
  g.arc(64, 64, 64, 0, 6.2832);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- encaixe dos orgaos no corpo do paciente (legacy encaixeOrgaos, dobraY, encaixaGeo) ----------
   A anatomia (Z-Anatomy) foi encaixada no corpo "neutro". Para os outros
   29 corpos ela so e reescalada pelos marcos medidos em medidas.json:
   ombro, quadril, meia-largura do ombro e profundidade do tronco. Nenhuma
   posicao e inventada. */
export type Medida = { ombro: number; quadril: number; ombro_x: number; tronco_z: number; tronco_zc: number };
export type Encaixe = { ombroR: number; quadrilR: number; ombroV: number; quadrilV: number; sx: number; sz: number; zcR: number; zcV: number };

export function encaixe(medidas: Record<string, Medida>, chave: string): Encaixe | null {
  const r = medidas["neutro"];
  const v = medidas[chave];
  if (!r || !v) return null;
  return {
    ombroR: r.ombro,
    quadrilR: r.quadril,
    ombroV: v.ombro,
    quadrilV: v.quadril,
    sx: v.ombro_x / (r.ombro_x || 1),
    sz: v.tronco_z / (r.tronco_z || 1),
    zcR: r.tronco_zc,
    zcV: v.tronco_zc,
  };
}
/* o eixo vertical em tres trechos: pes-quadril, quadril-ombro, ombro-topo */
export function dobraY(y: number, e: Encaixe) {
  const PE = -0.9,
    TOPO = 0.9;
  if (y < e.quadrilR) return PE + (y - PE) * ((e.quadrilV - PE) / (e.quadrilR - PE || 1));
  if (y < e.ombroR) return e.quadrilV + (y - e.quadrilR) * ((e.ombroV - e.quadrilV) / (e.ombroR - e.quadrilR || 1));
  return e.ombroV + (y - e.ombroR) * ((TOPO - e.ombroV) / (TOPO - e.ombroR || 1));
}
export function encaixaPonto(p: readonly [number, number, number], e: Encaixe | null): [number, number, number] {
  if (!e) return [p[0], p[1], p[2]];
  return [p[0] * e.sx, dobraY(p[1], e), e.zcV + (p[2] - e.zcR) * e.sz];
}
/* copia a geometria (a original fica no cache do carregador) e encaixa */
export function encaixaGeo(geo: THREE.BufferGeometry, e: Encaixe | null) {
  const g = geo.clone();
  if (!e) return g;
  const a = g.attributes.position!.array as Float32Array;
  for (let i = 0; i < a.length; i += 3) {
    a[i] = a[i]! * e.sx;
    a[i + 1] = dobraY(a[i + 1]!, e);
    a[i + 2] = e.zcV + (a[i + 2]! - e.zcR) * e.sz;
  }
  g.attributes.position!.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/* ---------- ambiente e luz (legacy envTex, studioEnv, studioLights, pisoSombra) ---------- */
/* "estudio" desenhado em canvas: nenhum HDRI baixado de fora */
export function ambienteDeEstudio(gl: THREE.WebGLRenderer) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d")!;
  const lg = g.createLinearGradient(0, 0, 0, 512);
  lg.addColorStop(0, "#ffffff");
  lg.addColorStop(0.38, "#eef3f8");
  lg.addColorStop(0.54, "#cdd6de");
  lg.addColorStop(0.72, "#a79d95");
  lg.addColorStop(1, "#8d847d");
  g.fillStyle = lg;
  g.fillRect(0, 0, 1024, 512);
  const blob = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
    g.save();
    g.globalAlpha = a;
    g.translate(x, y);
    g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    rg.addColorStop(0, col);
    rg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, rx, 0, 6.2832);
    g.fill();
    g.restore();
  };
  blob(690, 140, 290, 200, "#fffaf1", 0.98);
  blob(430, 70, 240, 160, "#ffffff", 0.55);
  blob(180, 220, 250, 210, "#d6e8f7", 0.62);
  blob(880, 300, 190, 150, "#e8f2ff", 0.35);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(gl);
  const rt = pm.fromEquirectangular(t);
  pm.dispose();
  t.dispose();
  return rt;
}

/* luz de estudio em 4 pontos; ambiente 0,075 como na tela do avatar */
export const LUZES = {
  ambiente: 0.075 * Math.PI,
  hemi: { ceu: "#f2f7fc", chao: "#b5a79b", i: 0.155 * Math.PI },
  direcionais: [
    { cor: "#fff3e4", i: 0.74 * Math.PI, pos: [2.6, 3.4, 4.2] },
    { cor: "#a8cade", i: 0.23 * Math.PI, pos: [-3.8, 0.8, 2.4] },
    { cor: "#dcefff", i: 0.48 * Math.PI, pos: [-1.9, 2.6, -4.4] },
    { cor: "#ffe9d8", i: 0.145 * Math.PI, pos: [0.4, -3.2, 1.8] },
  ] as { cor: string; i: number; pos: [number, number, number] }[],
};

/* sombra de contato: disco com degrade, nao sombra calculada (celular) */
export function texturaPiso() {
  const N = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d")!;
  const rg = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  rg.addColorStop(0.0, "rgba(13,26,36,0.62)");
  rg.addColorStop(0.16, "rgba(13,26,36,0.46)");
  rg.addColorStop(0.4, "rgba(13,26,36,0.18)");
  rg.addColorStop(0.7, "rgba(13,26,36,0.04)");
  rg.addColorStop(1.0, "rgba(13,26,36,0.00)");
  g.fillStyle = rg;
  g.fillRect(0, 0, N, N);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
