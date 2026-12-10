/* Utilitarios dos testes: grades de entrada, PRNG com semente e comparacao
   legado x TS que aponta a primeira entrada divergente. Dados sinteticos. */
import { isDeepStrictEqual } from 'node:util';
import { expect } from 'vitest';

/** De a ate b (inclusive) em passos de 1/100, sem acumular erro: i/100. */
export function centesimos(a: number, b: number, passo = 1): number[] {
  const out: number[] = [];
  for (let i = Math.round(a * 100); i <= Math.round(b * 100); i += passo) out.push(i / 100);
  return out;
}

/** Cada corte, e ±0,01 em volta (arredondado a 2 casas). */
export function emVolta(cortes: number[], delta = 0.01): number[] {
  const out: number[] = [];
  for (const c of cortes) out.push(Math.round((c - delta) * 100) / 100, c, Math.round((c + delta) * 100) / 100);
  return out;
}

export function unicos<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

/** mulberry32: aleatorio reprodutivel. */
export function prng(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function escolher<T>(r: () => number, xs: readonly T[]): T {
  return xs[Math.floor(r() * xs.length)] as T;
}

type Resultado = { ok: true; v: unknown } | { ok: false; erro: string };

function rodar(f: () => unknown): Resultado {
  try { return { ok: true, v: f() }; } catch (e) { return { ok: false, erro: (e as Error)?.constructor?.name ?? 'erro' }; }
}

/** Compara legado e TS em todas as entradas; falha mostrando a primeira
 *  divergente. Lancar erro dos dois lados (mesmo tipo) conta como igual.
 *  Devolve quantas entradas foram comparadas. */
export function compararGrade<E>(entradas: readonly E[], legado: (e: E) => unknown, ts: (e: E) => unknown): number {
  for (const e of entradas) {
    const a = rodar(() => legado(e));
    const b = rodar(() => structuredClone(ts(e)));
    if (!isDeepStrictEqual(a, b)) {
      expect({ entrada: e, ts: b }).toEqual({ entrada: e, ts: a });
    }
  }
  return entradas.length;
}
