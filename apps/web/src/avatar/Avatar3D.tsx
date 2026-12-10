/* O avatar 3D do paciente (porta do app antigo, legacy/index.html
   ~5855-7053). Este arquivo e tudo o que ele puxa (three.js, R3F) so sao
   baixados quando o cartao "Seu corpo" aparece: ver React.lazy em
   telas/PainelPaciente.tsx. As telas de entrar e criar conta nao pagam isso.

   O que aparece: o corpo do tipo do paciente (faixa etaria, sexo, porte),
   a pele translucida, o esqueleto de fundo e os orgaos dos 5 sistemas na
   posicao do Z-Anatomy, pintados pelo estado ja gravado na ficha. Arrastar
   gira; pinca (ou ctrl+roda) aproxima; tocar numa marca destaca o sistema. */
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SISTEMAS, type DadosDoAvatar, type Estado, type Sistema } from "../api";
import { BASE_3D, corDaPele, corDoCabelo, corpoChave, idade, respDaIdade } from "./corpo";
import {
  HEX,
  LUZES,
  MARK_POS,
  STX,
  ambienteDeEstudio,
  encaixaGeo,
  encaixaPonto,
  encaixe,
  materialMarca,
  materialOrgao,
  materialOsso,
  novaVida,
  pintaCorpo,
  texturaHalo,
  texturaPiso,
  type Medida,
  type Vida,
} from "./cena";
import { MarcasNaPele, tocaNaPele, type PeleProps } from "../ficha/feridas-pele";

const NOME: Record<Sistema, string> = { snc: "Neuro", cardio: "Cardio", resp: "Respir", gastro: "Gastro", renal: "Renal" };
const COR_SISTEMA: Record<Sistema, string> = { snc: "#8b6fc4", cardio: "#d1495b", resp: "#4a90b8", gastro: "#c98a3e", renal: "#5aa87a" };
const FUNDO_SELO: Record<Estado, string> = { ok: "#e3f8ef", warn: "#fcf0d8", alert: "#ffe6e2", none: "#eef1f3" };
const TEXTO_SELO: Record<Estado, string> = { ok: "#0d7a55", warn: "#9a6a10", alert: "#b53528", none: "#566069" };

/* estado do gesto: fica num ref, fora do React, para nao re-renderizar a cada quadro */
type Gesto = { rotY: number; rotX: number; zoom: number; movido: number; ocioso: number; arrastando: boolean };
const ZOOM = 9.6;
const TOQUE_PX = 7; /* abaixo disto e toque; acima, e giro (igual ao app antigo) */

const reduzMovimento = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/* escolhido / aoEscolher (opcionais): quem usa controla o sistema escolhido
   (a ficha abre a folha do sistema). Sem eles, o avatar guarda sozinho.
   pele (opcional, so a ficha): feridas e dor presas na pele, e o modo de marcar. */
export default function Avatar3D({
  dados,
  escolhido: escolhidoFora,
  aoEscolher,
  aviso = "Carregando seu corpo…",
  pele,
}: {
  dados: DadosDoAvatar;
  escolhido?: Sistema | null;
  aoEscolher?: (id: Sistema | null) => void;
  aviso?: string;
  pele?: PeleProps;
}) {
  const { perfil, estados } = dados;
  const chave = corpoChave(perfil);
  const anos = idade(perfil);
  const corPele = corDaPele(perfil);
  const cabelo = corDoCabelo(anos);
  const reduz = useMemo(reduzMovimento, []);
  const vida = useMemo(() => novaVida(respDaIdade(anos)), [anos]);

  const [vestido, setVestido] = useState(false);
  const [escolhidoAqui, setEscolhidoAqui] = useState<Sistema | null>(null);
  const escolhido = aoEscolher ? (escolhidoFora ?? null) : escolhidoAqui;
  const [pronto, setPronto] = useState(false);
  const [visivel, setVisivel] = useState(true);
  const gesto = useRef<Gesto>({ rotY: 0.35, rotX: 0, zoom: ZOOM, movido: 0, ocioso: 0, arrastando: false });
  const palco = useRef<HTMLDivElement>(null);
  const invalida = useRef<() => void>(() => {});

  /* pausa o desenho quando o cartao sai da tela ou a aba fica escondida */
  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    let naTela = true;
    const atualiza = () => setVisivel(naTela && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      naTela = !!e?.isIntersecting;
      atualiza();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", atualiza);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", atualiza);
    };
  }, []);

  /* arrastar e pinca, com Pointer Events (dedo e mouse) */
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const distPinca = useRef(0);
  function aoBaixar(e: React.PointerEvent) {
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current;
    if (dedos.current.size === 1) {
      g.arrastando = true;
      g.movido = 0;
    }
    g.ocioso = 0;
    distPinca.current = 0;
  }
  function aoMover(e: React.PointerEvent) {
    const antes = dedos.current.get(e.pointerId);
    if (!antes) return;
    const g = gesto.current;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.current.size === 2) {
      const [a, b] = [...dedos.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (distPinca.current) g.zoom = Math.max(4, Math.min(15, g.zoom - (d - distPinca.current) * 0.025));
      distPinca.current = d;
      g.movido += TOQUE_PX;
    } else if (g.arrastando) {
      const dx = e.clientX - antes.x;
      const dy = e.clientY - antes.y;
      g.rotY += dx * 0.01;
      g.rotX = Math.max(-0.5, Math.min(0.5, g.rotX + dy * 0.006));
      g.movido += Math.abs(dx) + Math.abs(dy);
    }
    g.ocioso = 0;
    invalida.current();
  }
  function aoSoltar(e: React.PointerEvent) {
    dedos.current.delete(e.pointerId);
    distPinca.current = 0;
    if (dedos.current.size === 0) gesto.current.arrastando = false;
  }
  function aoRolar(e: React.WheelEvent) {
    /* so com ctrl (pinca no trackpad): a roda sozinha continua rolando a pagina */
    if (!e.ctrlKey) return;
    const g = gesto.current;
    g.zoom = Math.max(4, Math.min(15, g.zoom + e.deltaY * 0.0025));
    invalida.current();
  }
  /* a roda com ctrl precisa de preventDefault, que o React nao deixa (passivo) */
  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const f = (e: WheelEvent) => e.ctrlKey && e.preventDefault();
    el.addEventListener("wheel", f, { passive: false });
    return () => el.removeEventListener("wheel", f);
  }, []);

  const toque = () => gesto.current.movido < TOQUE_PX;
  const escolhe = (id: Sistema | null) => {
    if (aoEscolher) aoEscolher(id);
    else setEscolhidoAqui(id);
    gesto.current.ocioso = 0;
  };

  return (
    <div className="avatar">
      <div
        ref={palco}
        className="palco"
        onPointerDown={aoBaixar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        onPointerLeave={aoSoltar}
        onWheel={aoRolar}
      >
        <Canvas
          dpr={[1, 2]}
          flat /* sem tone mapping, como o app antigo */
          frameloop={!visivel ? "never" : reduz ? "demand" : "always"}
          camera={{ fov: 38, position: [0, 0, ZOOM], near: 0.1, far: 100 }}
          gl={{ antialias: true, alpha: true, powerPreference: "default" }}
          onPointerMissed={() => {
            if (!toque()) return;
            if (pele?.marcando) return pele.aoErrar(false);
            escolhe(null);
            pele?.aoNada?.();
          }}
        >
          <Estudio />
          <Controle gesto={gesto} vida={vida} reduz={reduz} parado={escolhido != null || !!pele?.marcando} invalida={invalida}>
            <Suspense fallback={null}>
              <Corpo chave={chave} pele={corPele} cabelo={cabelo} vestido={vestido} vida={vida} achados={pele} toque={toque} aoCarregar={() => setPronto(true)}>
                {!vestido && (
                  <Suspense fallback={null}>
                    <Orgaos chave={chave} estados={estados} escolhido={escolhido} marcando={!!pele?.marcando} aoTocar={(id) => toque() && escolhe(id)} />
                  </Suspense>
                )}
              </Corpo>
            </Suspense>
          </Controle>
          <Piso />
        </Canvas>
        {!pronto && <div className="palco-aviso">{aviso}</div>}
        <div className="palco-modo" role="group" aria-label="Como ver o corpo">
          <button type="button" className={vestido ? "" : "on"} onClick={() => setVestido(false)}>
            Órgãos
          </button>
          <button type="button" className={vestido ? "on" : ""} onClick={() => setVestido(true)}>
            Com roupa
          </button>
        </div>
      </div>
      {!vestido && (
        <div className="legenda">
          {SISTEMAS.map((id) => {
            const st = estados[id];
            const sinal = st === "warn" || st === "alert";
            return (
              <button
                type="button"
                key={id}
                className={escolhido === id ? "on" : ""}
                aria-pressed={escolhido === id}
                onClick={() => escolhe(escolhido === id ? null : id)}
              >
                <i style={{ background: COR_SISTEMA[id] }} />
                {NOME[id]}
                {/* so "Acompanhar"/"Atencao": sem medida, o app nao afirma "sem alerta" */}
                {sinal && (
                  <b style={{ background: FUNDO_SELO[st], color: TEXTO_SELO[st] }}>{STX[st]}</b>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ambiente de estudio (canvas, sem rede) e as 6 luzes do app antigo */
function Estudio() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const rt = ambienteDeEstudio(gl);
    scene.environment = rt.texture;
    return () => {
      scene.environment = null;
      rt.dispose();
    };
  }, [gl, scene]);
  return (
    <>
      <ambientLight intensity={LUZES.ambiente} />
      <hemisphereLight args={[LUZES.hemi.ceu, LUZES.hemi.chao, LUZES.hemi.i]} />
      {LUZES.direcionais.map((l, i) => (
        <directionalLight key={i} color={l.cor} intensity={l.i} position={l.pos} />
      ))}
    </>
  );
}

/* giro, zoom, respiracao e o leve balanco; nada e alocado por quadro */
function Controle({
  gesto,
  vida,
  reduz,
  parado,
  invalida,
  children,
}: {
  gesto: React.RefObject<Gesto>;
  vida: Vida;
  reduz: boolean;
  parado: boolean;
  invalida: React.RefObject<() => void>;
  children: React.ReactNode;
}) {
  const grupo = useRef<THREE.Group>(null);
  const inv = useThree((s) => s.invalidate);
  useEffect(() => {
    invalida.current = inv;
  }, [inv, invalida]);
  useFrame((s, dt) => {
    const g = gesto.current;
    const o = grupo.current;
    if (!o) return;
    const t = s.clock.elapsedTime;
    g.ocioso += dt;
    if (!reduz && !parado && !g.arrastando && g.ocioso > 1.5) g.rotY += 0.0035 * 60 * Math.min(dt, 0.1);
    vida.vAmp.value = reduz ? 0 : 1;
    if (!reduz) vida.vT.value = t;
    const sw = reduz ? 0 : 1;
    /* legacy: balanco de peso no grupo (t em ms la, em segundos aqui) */
    o.rotation.set(g.rotX, g.rotY, Math.sin(t * 0.31) * 0.006 * sw);
    o.position.y = Math.sin(t * 0.52 + 1.1) * 0.016 * sw;
    const cam = s.camera;
    cam.position.z += (g.zoom - cam.position.z) * 0.12;
    if (Math.abs(g.zoom - cam.position.z) > 0.001) s.invalidate();
  });
  return <group ref={grupo}>{children}</group>;
}

/* um dos 30 corpos, escalado para 5,6 de altura e centrado (legacy loadInto) */
function Corpo({
  chave,
  pele,
  cabelo,
  vestido,
  vida,
  achados,
  toque,
  aoCarregar,
  children,
}: {
  chave: string;
  pele: string;
  cabelo: string;
  vestido: boolean;
  vida: Vida;
  achados?: PeleProps;
  toque: () => boolean;
  aoCarregar: () => void;
  children: React.ReactNode;
}) {
  const url = `${BASE_3D}corpos/corpo-${chave}.glb`;
  const gltf = useLoader(GLTFLoader, url);
  const rosto = useLoader(THREE.TextureLoader, `${BASE_3D}rosto.jpg`);
  useMemo(() => {
    rosto.flipY = false; /* o glTF ja vem com o V invertido */
    rosto.colorSpace = THREE.SRGBColorSpace;
    rosto.needsUpdate = true;
  }, [rosto]);

  const { raiz, escala, posicao } = useMemo(() => {
    const raiz = gltf.scene;
    const caixa = new THREE.Box3().setFromObject(raiz);
    const c = caixa.getCenter(new THREE.Vector3());
    const tam = caixa.getSize(new THREE.Vector3());
    const escala = 5.6 / (tam.y || 1);
    return { raiz, escala, posicao: [-c.x * escala, -c.y * escala, -c.z * escala] as [number, number, number] };
  }, [gltf]);

  useLayoutEffect(() => {
    const criados = pintaCorpo(raiz, { pele, cabelo, vestido, rosto, vida });
    return () => criados.forEach((m) => m.dispose());
  }, [raiz, pele, cabelo, vestido, rosto, vida]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => aoCarregar(), [raiz]);

  /* ao trocar de corpo ou sair da tela: solta a malha da GPU e do cache */
  useEffect(
    () => () => {
      raiz.traverse((x) => x instanceof THREE.Mesh && x.geometry.dispose());
      useLoader.clear(GLTFLoader, url);
    },
    [raiz, url],
  );
  useEffect(() => () => rosto.dispose(), [rosto]);

  return (
    <group scale={escala} position={posicao}>
      {/* marcando uma ferida ou dor, o corpo inteiro ouve o toque; so a pele vale */}
      <primitive object={raiz} onClick={achados?.marcando ? (e: ThreeEvent<MouseEvent>) => toque() && tocaNaPele(e, raiz, achados) : undefined} />
      {achados && <MarcasNaPele raiz={raiz} pele={achados} toque={toque} />}
      {children}
    </group>
  );
}

/* os orgaos e o esqueleto do anatomia.glb, encaixados neste corpo */
function Orgaos({
  chave,
  estados,
  escolhido,
  marcando,
  aoTocar,
}: {
  chave: string;
  estados: Record<Sistema, Estado>;
  escolhido: Sistema | null;
  marcando: boolean;
  aoTocar: (id: Sistema) => void;
}) {
  const anat = useLoader(GLTFLoader, `${BASE_3D}anatomia.glb`);
  const medidasTxt = useLoader(THREE.FileLoader, `${BASE_3D}corpos/medidas.json`);
  const enc = useMemo(() => encaixe(JSON.parse(String(medidasTxt)) as Record<string, Medida>, chave), [medidasTxt, chave]);

  /* malhas agrupadas pelo prefixo do nome: "cardio_coracao" -> cardio */
  const pecas = useMemo(() => {
    const m: Record<string, { nome: string; geo: THREE.BufferGeometry }[]> = {};
    anat.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.name || o.name.indexOf("_") < 1) return;
      const s = o.name.split("_")[0]!;
      (m[s] ??= []).push({ nome: o.name, geo: encaixaGeo(o.geometry, enc) });
    });
    return m;
  }, [anat, enc]);
  useEffect(() => () => Object.values(pecas).forEach((l) => l.forEach((p) => p.geo.dispose())), [pecas]);

  const osso = useMemo(materialOsso, []);
  useEffect(() => () => osso.dispose(), [osso]);

  const chaveEstados = SISTEMAS.map((id) => estados[id]).join();
  const mats = useMemo(() => {
    const r = {} as Record<string, THREE.Material>;
    for (const id of SISTEMAS) for (const p of pecas[id] ?? []) r[p.nome] = materialOrgao(id, estados[id], p.nome);
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pecas, chaveEstados]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  return (
    <group>
      {(pecas["osso"] ?? []).map((p) => (
        <mesh key={p.nome} name={p.nome} geometry={p.geo} material={osso} renderOrder={0} frustumCulled={false} />
      ))}
      {SISTEMAS.map((id) => (
        <group key={id}>
          {(pecas[id] ?? []).map((p) => (
            <mesh key={p.nome} name={p.nome} geometry={p.geo} material={mats[p.nome]} renderOrder={1} frustumCulled={false} />
          ))}
          <Marca id={id} estado={estados[id]} pos={encaixaPonto(MARK_POS[id], enc)} escolhida={escolhido === id} aoTocar={marcando ? null : aoTocar} />
        </group>
      ))}
    </group>
  );
}

/* a marca do sistema: halo na cor do sistema, nucleo escuro (amarelo ou
   vermelho em "warn"/"alert") e o anel quando escolhida (legacy addOrgans/selectSystem) */
const esfera = new THREE.SphereGeometry(0.0155, 18, 14);
const esferaToque = new THREE.SphereGeometry(0.05, 8, 6); /* invisivel: area de toque maior que o ponto */
const anel = new THREE.TorusGeometry(0.032, 0.0035, 10, 40);
function Marca({
  id,
  estado,
  pos,
  escolhida,
  aoTocar,
}: {
  id: Sistema;
  estado: Estado;
  pos: [number, number, number];
  escolhida: boolean;
  /* null: modo de marcar ferida, o toque vai para a pele */
  aoTocar: ((id: Sistema) => void) | null;
}) {
  const nucleo = useMemo(() => materialMarca(estado), [estado]);
  useEffect(() => () => nucleo.dispose(), [nucleo]);
  const halo = useMemo(() => texturaHalo(id), [id]);
  useEffect(() => () => halo.dispose(), [halo]);
  return (
    <group position={pos}>
      <sprite scale={[0.095, 0.095, 1]} renderOrder={5} frustumCulled={false}>
        <spriteMaterial map={halo} transparent opacity={0.55} depthTest={false} depthWrite={false} />
      </sprite>
      <mesh geometry={esfera} material={nucleo} renderOrder={6} frustumCulled={false} scale={escolhida ? 1.45 : 1} />
      {aoTocar && (
        <mesh
          geometry={esferaToque}
          visible={false}
          onClick={(e) => {
            e.stopPropagation();
            aoTocar(id);
          }}
        />
      )}
      {escolhida && (
        <mesh geometry={anel} renderOrder={7} frustumCulled={false}>
          <meshBasicMaterial color={HEX[estado]} transparent opacity={0.92} depthTest={false} />
        </mesh>
      )}
    </group>
  );
}

/* sombra de contato no chao: o pe de qualquer corpo fica em -2,8 */
function Piso() {
  const tx = useMemo(texturaPiso, []);
  useEffect(() => () => tx.dispose(), [tx]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -2.8, 0]} renderOrder={-1}>
      <planeGeometry args={[2.9, 2.9]} />
      <meshBasicMaterial map={tx} transparent depthWrite={false} opacity={0.95} toneMapped={false} />
    </mesh>
  );
}
