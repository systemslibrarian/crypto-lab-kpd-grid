/**
 * The worked program and the control, written once in TypeScript so the unit
 * tests and the shared fixtures run exactly what python/solutions/*.py do.
 */
import type { BlomView, EgView } from './kpd-game';

type Oracle = { capture(): Promise<unknown> };

const mulmod = (a: bigint, b: bigint, p: bigint): bigint => (((a * b) % p) + p) % p;
const powmod = (b: bigint, e: bigint, p: bigint): bigint => {
  let r = 1n;
  let x = ((b % p) + p) % p;
  for (let k = e; k > 0n; k >>= 1n) {
    if (k & 1n) r = (r * x) % p;
    x = (x * x) % p;
  }
  return r;
};

/** Lagrange coefficients: v(x) = Σ c_i v(x_i) for the Vandermonde columns v(s) = (1, s, …, s^λ). */
export function lagrange(xs: bigint[], x: bigint, p: bigint): bigint[] {
  return xs.map((xi, i) => {
    let num = 1n;
    let den = 1n;
    xs.forEach((xj, j) => {
      if (j !== i) {
        num = mulmod(num, x - xj, p);
        den = mulmod(den, xi - xj, p);
      }
    });
    return mulmod(num, powmod(den, p - 2n, p), p);
  });
}

/**
 * Blom: with λ + 1 captured columns, g(u) = D v(u) = Σ c_i g(s_i) where v(u) = Σ c_i v(s_i),
 * and K(t, u) = g(u) · v(t). EG: the smallest shared identifier of the two target
 * rings is the link key; look it up among the captured rings.
 */
export async function worked(oracle: Oracle): Promise<{ key: number }> {
  const v = (await oracle.capture()) as BlomView | EgView;
  if (v.scheme === 'eg') {
    const b = new Set(v.targetRings[1]);
    const link = v.targetRings[0].filter((x) => b.has(x)).sort((x, y) => x - y)[0];
    for (const ring of v.captured) if (String(link) in ring) return { key: ring[String(link)] };
    return { key: 0 };
  }
  const p = BigInt(v.p);
  const ids = Object.keys(v.captured);
  if (ids.length <= v.lambda) return { key: 0 };
  const use = ids.slice(0, v.lambda + 1);
  const [t, u] = v.target.map(BigInt);
  const c = lagrange(use.map(BigInt), u, p);
  const gu = Array.from({ length: v.lambda + 1 }, (_, j) => use.reduce((acc, s, i) => (acc + c[i] * BigInt(v.captured[s][j])) % p, 0n));
  const key = gu.reduce((acc, g, j) => (acc + g * powmod(t, BigInt(j), p)) % p, 0n);
  return { key: Number(key) };
}

/** Control: a captured node's own key with u — a real key, but of the wrong link. */
export async function control(oracle: Oracle): Promise<{ key: number }> {
  const v = (await oracle.capture()) as BlomView | EgView;
  if (v.scheme === 'eg') return { key: Object.values(v.captured[0])[0] };
  const p = BigInt(v.p);
  const s = Object.keys(v.captured)[0];
  const u = BigInt(v.target[1]);
  const key = v.captured[s].reduce((acc, g, j) => (acc + BigInt(g) * powmod(u, BigInt(j), p)) % p, 0n);
  return { key: Number(key) };
}
