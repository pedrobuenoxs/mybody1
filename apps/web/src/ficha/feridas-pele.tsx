/* Feridas e dor presas na PELE do avatar (porte de legacy/index.html,
   peleDe / montaUvIndex / pontoDoUv, linhas 7114-7200, e desenhaFeridas,
   7406-7440).

   ANCORA. O achado guarda o (u,v) da pele, nao um ponto no espaco. Os 30
   corpos tem o mesmo conjunto de UV (o exportador reordena os indices,
   entao "triangulo N" nao serve), e as metades do corpo ocupam ilhas
   separadas: um (u,v) e o mesmo ponto anatomico em qualquer idade e porte,
   e continua sendo quando o paciente muda de peso e troca de corpo.

   Este arquivo usa three.js: so o Avatar3D (carregado sob demanda) o importa. */

import { createPortal, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

/** uma marca a desenhar: raio ja em unidades da malha da pele */
export type MarcaNaPele = { id: string; uv: [number, number]; cor: string; raio: number };

/** o que a ficha passa ao avatar para as feridas e a dor */
export type PeleProps = {
  marcas: MarcaNaPele[];
  /** modo "Marcar agora": o proximo toque na pele cria o achado */
  marcando: boolean;
  /** tocou na pele: (u,v) do ponto e o ponto no espaco da malha (para o nome da regiao) */
  aoMarcar: (uv: [number, number], p: { x: number; y: number; z: number }) => void;
  /** marcando, mas o toque nao caiu na pele (semMalha: a malha nao foi achada) */
  aoErrar: (semMalha: boolean) => void;
  /** tocou numa marca ja feita */
  aoTocar: (id: string) => void;
  /** tocou fora de tudo (fecha a folha da ferida, como no legado) */
  aoNada?: () => void;
};

/** a malha da pele: a primeira cujo nome comeca com "pele" e tem UV (legado peleDe) */
export function peleDe(raiz: THREE.Object3D | null): THREE.Mesh | null {
  let m: THREE.Mesh | null = null;
  if (!raiz) return null;
  raiz.traverse((o) => {
    if (!m && o instanceof THREE.Mesh && o.name && o.name.indexOf("pele") === 0 && o.geometry?.attributes?.uv) m = o;
  });
  return m;
}

/* ---- UV -> superficie ------------------------------------------------
   Percorrer os ~26 mil triangulos a cada marca seria caro: uma grade de
   72 x 72 baldes no espaco UV, montada uma vez por malha (legado
   montaUvIndex). Guardada por geometria: troca de corpo, troca de indice. */
type IndiceUv = { g: number; bal: (number[] | undefined)[] };
const INDICES = new WeakMap<THREE.BufferGeometry, IndiceUv>();

export function montaUvIndex(mesh: THREE.Mesh): IndiceUv {
  const g = mesh.geometry;
  const pronto = INDICES.get(g);
  if (pronto) return pronto;
  const uv = g.attributes.uv!, ix = g.index;
  const nTri = ix ? ix.count / 3 : g.attributes.position!.count / 3;
  const G = 72, bal: (number[] | undefined)[] = new Array(G * G);
  const at = (i: number) => (ix ? ix.getX(i) : i);
  for (let t = 0; t < nTri; t++) {
    const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2);
    const u0 = uv.getX(a), v0 = uv.getY(a), u1 = uv.getX(b), v1 = uv.getY(b), u2 = uv.getX(c), v2 = uv.getY(c);
    const i0 = Math.max(0, Math.min(G - 1, Math.floor(Math.min(u0, u1, u2) * G)));
    const i1 = Math.max(0, Math.min(G - 1, Math.floor(Math.max(u0, u1, u2) * G)));
    const j0 = Math.max(0, Math.min(G - 1, Math.floor(Math.min(v0, v1, v2) * G)));
    const j1 = Math.max(0, Math.min(G - 1, Math.floor(Math.max(v0, v1, v2) * G)));
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const k = j * G + i;
        (bal[k] ??= []).push(t);
      }
  }
  const r = { g: G, bal };
  INDICES.set(g, r);
  return r;
}

/** o ponto e a normal (espaco LOCAL da malha da pele) de um (u,v); legado pontoDoUv */
export function pontoDoUv(mesh: THREE.Mesh, u: number, v: number): { p: THREE.Vector3; n: THREE.Vector3 } | null {
  if (!mesh?.geometry?.attributes.uv) return null;
  const ix3 = montaUvIndex(mesh), G = ix3.g;
  const i = Math.max(0, Math.min(G - 1, Math.floor(u * G))), j = Math.max(0, Math.min(G - 1, Math.floor(v * G)));
  let cand = ix3.bal[j * G + i];
  if (!cand || !cand.length) {
    /* a costura pode deixar o ponto num balde vazio: olha a volta */
    cand = [];
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= G || jj >= G) continue;
        const b = ix3.bal[jj * G + ii];
        if (b) cand = cand.concat(b);
      }
    if (!cand.length) return null;
  }
  const g = mesh.geometry, uv = g.attributes.uv!, po = g.attributes.position!, ix = g.index;
  const at = (k: number) => (ix ? ix.getX(k) : k);
  let melhor: [number, number, number, number, number, number] | null = null, melhorD = 1e9;
  for (let q = 0; q < cand.length; q++) {
    const t = cand[q]!, a = at(t * 3), b2 = at(t * 3 + 1), c = at(t * 3 + 2);
    const ax = uv.getX(a), ay = uv.getY(a), bx = uv.getX(b2), by = uv.getY(b2), cx = uv.getX(c), cy = uv.getY(c);
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-12) continue;
    const l1 = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / den;
    const l2 = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / den;
    const l3 = 1 - l1 - l2;
    /* a distancia a dentro do triangulo: 0 quando cai dentro */
    const fora = Math.max(0, -l1) + Math.max(0, -l2) + Math.max(0, -l3);
    if (fora < melhorD) {
      melhorD = fora;
      melhor = [a, b2, c, l1, l2, l3];
      if (fora === 0) break;
    }
  }
  if (!melhor) return null;
  const [A, B, C] = melhor;
  let [, , , w1, w2, w3] = melhor;
  if (melhorD > 0) {
    /* fora de todos: prende na borda */
    w1 = Math.max(0, w1); w2 = Math.max(0, w2); w3 = Math.max(0, w3);
    const s = w1 + w2 + w3 || 1;
    w1 /= s; w2 /= s; w3 /= s;
  }
  const p = new THREE.Vector3(
    po.getX(A) * w1 + po.getX(B) * w2 + po.getX(C) * w3,
    po.getY(A) * w1 + po.getY(B) * w2 + po.getY(C) * w3,
    po.getZ(A) * w1 + po.getZ(B) * w2 + po.getZ(C) * w3,
  );
  const na = g.attributes.normal;
  const n = na
    ? new THREE.Vector3(
        na.getX(A) * w1 + na.getX(B) * w2 + na.getX(C) * w3,
        na.getY(A) * w1 + na.getY(B) * w2 + na.getY(C) * w3,
        na.getZ(A) * w1 + na.getZ(B) * w2 + na.getZ(C) * w3,
      ).normalize()
    : new THREE.Vector3(0, 0, 1);
  return { p, n };
}

/** toque no corpo durante o modo "Marcar agora": so a pele vale (legado pick, modoFerida) */
export function tocaNaPele(e: ThreeEvent<MouseEvent>, raiz: THREE.Object3D, pele: PeleProps) {
  e.stopPropagation();
  const malha = peleDe(raiz);
  const hp = malha ? e.intersections.find((i) => i.object === malha) : undefined;
  if (malha && hp && hp.uv) {
    const p = malha.worldToLocal(hp.point.clone());
    pele.aoMarcar([hp.uv.x, hp.uv.y], { x: p.x, y: p.y, z: p.z });
  } else pele.aoErrar(!malha);
}

/* ---- as marcas ------------------------------------------------------- */
/* area de toque: 3 cm de raio num adulto (unidades da malha de 1,80) */
const esferaToque = new THREE.SphereGeometry(0.03, 8, 6);
const SEM_TINTA = { semTinta: true };
/** As marcas, filhas da malha da pele (seguem o corpo como no legado).
 *  Fora do modo de marcar, tocar numa marca abre o achado. */
export function MarcasNaPele({ raiz, pele, toque }: { raiz: THREE.Object3D; pele: PeleProps; toque: () => boolean }) {
  const malha = useMemo(() => peleDe(raiz), [raiz]);
  const invalida = useThree((s) => s.invalidate);

  /* uma geometria e um material por marca; refeitos quando a lista muda */
  const chave = pele.marcas.map((m) => `${m.id}:${m.uv[0]}:${m.uv[1]}:${m.cor}:${m.raio}`).join("|");
  const pecas = useMemo(() => {
    if (!malha) return [];
    const r: { id: string; geo: THREE.SphereGeometry; mat: THREE.MeshStandardMaterial; pos: THREE.Vector3 }[] = [];
    for (const m of pele.marcas) {
      const q = pontoDoUv(malha, m.uv[0], m.uv[1]);
      if (!q) continue;
      /* new Color("#...") ja e linear (ColorManagement): o SC do legado */
      const cor = new THREE.Color(m.cor);
      const mat = new THREE.MeshStandardMaterial({
        color: cor,
        roughness: 0.42,
        metalness: 0,
        emissive: cor.clone().multiplyScalar(0.55),
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      });
      r.push({ id: m.id, geo: new THREE.SphereGeometry(m.raio, 18, 14), mat, pos: q.p.clone().addScaledVector(q.n, m.raio * 0.45) });
    }
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [malha, chave]);
  useEffect(
    () => () =>
      pecas.forEach((p) => {
        p.geo.dispose();
        p.mat.dispose();
      }),
    [pecas],
  );
  useEffect(() => invalida(), [pecas, invalida]);

  if (!malha) return null;
  return createPortal(
    <group>
      {pecas.map((p) => (
        <group key={p.id} position={p.pos}>
          {/* semTinta: pintaCorpo repinta toda malha do corpo (ao vestir, por
              exemplo); sem isto a marca virava pele (legado userData.noTint) */}
          <mesh geometry={p.geo} material={p.mat} renderOrder={8} frustumCulled={false} userData={SEM_TINTA} />
          {/* a marca tem o tamanho real da lesao (1 cm vira 2 px no celular):
              uma esfera invisivel maior recebe o toque, como nas marcas dos sistemas */}
          {!pele.marcando && (
            <mesh
              geometry={esferaToque}
              visible={false}
              userData={SEM_TINTA}
              onClick={(e) => {
                e.stopPropagation();
                if (toque()) pele.aoTocar(p.id);
              }}
            />
          )}
        </group>
      ))}
    </group>,
    malha,
  );
}
