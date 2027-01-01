import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { captureApprox, drawRing, largestPoolFor, linkKey, RING_TOO_BIG, BAD_PARAMS, sharedKeys, shareProbability } from './eg/pool';
import { componentSizes, deploy, exposure } from './eg/network';
import { allKeys, checkParams, DUPLICATE_IDS, fromMatrix, ID_RANGE, isSymmetric, LAMBDA_RANGE, MATRIX_SHAPE, nodeKey, NOT_PRIME, randomSymmetric, setupBlom, TOO_FEW_IDS, vandermonde, vandermondeDet } from './blom/blom';
import { attack, solveD, verifyWitness } from './blom/attack';
import { cpsRun, measureSharing, tradeoff } from './stats/experiments';
import { storageCompare } from './stats/storage';
import { dot, isPrime, matInv, matMul, mod } from './field';
import { seededBytes } from './testing/seeded';

/** Exact C(n, r) on BigInt — a second route to the EG formula, used only here. */
function binom(n: number, r: number): bigint {
  let x = 1n;
  for (let i = 0; i < r; i++) x = (x * BigInt(n - i)) / BigInt(i + 1);
  return x;
}
/** 1 − C(P − k, k)/C(P, k) as a float from exact integers (20 significant digits kept). */
function exactShare(P: number, k: number): number {
  const num = binom(P - k, k);
  const den = binom(P, k);
  return 1 - Number((num * 10n ** 20n) / den) / 1e20;
}

const KAT_D = [[60n, 163n, 52n], [163n, 114n, 215n], [52n, 215n, 251n]];
const KAT_IDS = [5n, 9n, 17n, 33n, 40n, 77n];
const kat = () => fromMatrix({ p: 257n, lambda: 2, ids: KAT_IDS }, KAT_D);

describe('Eschenauer–Gligor: the shared-key probability (source KATs)', () => {
  it('brief A: p(10,000, 75) = 0.432621, p(10,000, 100) = 0.635805, p(1,000, 30) = 0.604461', () => {
    expect(shareProbability(10_000, 75).p).toBeCloseTo(0.432621, 6);
    expect(shareProbability(10_000, 100).p).toBeCloseTo(0.635805, 6);
    expect(shareProbability(1000, 30).p).toBeCloseTo(0.604461, 6);
  });

  it('agrees with exact integer binomials (a second route) to 1e-12', () => {
    for (const [P, k] of [[1000, 30], [200, 20], [10_000, 75], [500, 100]]) {
      expect(Math.abs(shareProbability(P, k).p - exactShare(P, k))).toBeLessThan(1e-12);
    }
  });

  it('brief A: the capture approximation 1 − (1 − 75/10,000)^50 = 0.313681', () => {
    expect(captureApprox(10_000, 75, 50)).toBeCloseTo(0.313681, 6);
    expect(captureApprox(10_000, 75, 0)).toBe(0);
  });

  it('brief D2: 2k > P is certain by pigeonhole — p(100, 60) = 1 exactly, with the reason', () => {
    expect(shareProbability(100, 60)).toEqual({ p: 1, reason: 'pigeonhole' });
    expect(shareProbability(100, 51).reason).toBe('pigeonhole');
    expect(shareProbability(100, 50).reason).toBe('formula');
    // 2k = P: only the complementary ring misses, 1 − 1/C(100, 50).
    expect(1 - shareProbability(100, 50).p).toBeLessThan(1e-28);
  });

  it('fails closed: a ring larger than the pool, or non-whole parameters, is refused', () => {
    expect(() => shareProbability(100, 101)).toThrow(RING_TOO_BIG);
    expect(() => drawRing(10, 11, seededBytes(1))).toThrow(RING_TOO_BIG);
    for (const [P, k] of [[100, 0], [0, 1], [100.5, 3], [100, -1]]) expect(() => shareProbability(P, k)).toThrow(BAD_PARAMS);
  });

  it('Chan–Perrig–Song Figure 2a: m = 200, p = 0.33 gives |S| = 100,080 and 9.52% at 50 captures', () => {
    const S = largestPoolFor(200, 0.33);
    expect(S).toBe(100_080);
    expect(shareProbability(S, 200).p).toBeGreaterThanOrEqual(0.33);
    expect(shareProbability(S + 1, 200).p).toBeLessThan(0.33);
    expect((captureApprox(S, 200, 50) * 100).toFixed(2)).toBe('9.52');
    // The round pool size 100,000 would print 9.53%: the paper's figure used the largest pool with p ≥ 0.33.
    expect((captureApprox(100_000, 200, 50) * 100).toFixed(2)).toBe('9.53');
  });
});

describe('Eschenauer–Gligor: rings, link keys, a deployment', () => {
  it('a ring is k DISTINCT keys from [0, P), sorted (sampling without replacement)', () => {
    const random = seededBytes(7);
    for (let t = 0; t < 300; t++) {
      const ring = drawRing(12, 9, random);
      expect(ring).toHaveLength(9);
      expect(new Set(ring).size).toBe(9);
      expect(ring.every((x, i) => Number.isInteger(x) && x >= 0 && x < 12 && (i === 0 || ring[i - 1] < x))).toBe(true);
    }
    expect(drawRing(5, 5, random)).toEqual([0, 1, 2, 3, 4]);
  });

  it('shared keys by merge; the link key is the smallest shared identifier', () => {
    expect(sharedKeys([1, 4, 7, 9], [2, 4, 9, 11])).toEqual([4, 9]);
    expect(linkKey([1, 4, 7, 9], [2, 4, 9, 11])).toBe(4);
    expect(linkKey([1, 2], [3, 4])).toBeNull();
  });

  it('a seeded deployment: neighbours within range, link keys and exposure re-derived by separate code', () => {
    const net = deploy({ n: 30, P: 200, k: 20, range: 0.35 }, seededBytes(3));
    const d2 = (a: number, b: number) => (net.nodes[a].x - net.nodes[b].x) ** 2 + (net.nodes[a].y - net.nodes[b].y) ** 2;
    let expected = 0;
    for (let a = 0; a < 30; a++) for (let b = a + 1; b < 30; b++) if (d2(a, b) <= 0.35 ** 2) expected++;
    expect(net.pairs).toHaveLength(expected);
    for (const pr of net.pairs) {
      const inB = new Set(net.nodes[pr.b].ring);
      const common = net.nodes[pr.a].ring.filter((x) => inB.has(x));
      expect(pr.linkKey).toBe(common.length ? Math.min(...common) : null);
    }
    const captured = new Set([0, 4, 11]);
    const keys = new Set([0, 4, 11].flatMap((i) => net.nodes[i].ring));
    const links = net.pairs.filter((pr) => pr.linkKey !== null && !captured.has(pr.a) && !captured.has(pr.b));
    const e = exposure(net, captured);
    expect(e.links).toBe(links.length);
    expect(e.exposed).toBe(links.filter((pr) => keys.has(pr.linkKey!)).length);
    expect(e.capturedKeys).toBe(keys.size);
    expect(exposure(net, new Set()).exposed).toBe(0);
  });

  it('components of the secured graph by union–find', () => {
    expect(componentSizes(5, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 3, b: 4 }])).toEqual([3, 2]);
    expect(componentSizes(3, [])).toEqual([1, 1, 1]);
  });

  it('property: with 2k > P every pair of fresh rings shares a key (100 of 100)', () => {
    const r = measureSharing({ P: 100, k: 60, trials: 100 }, seededBytes(11));
    expect(r).toMatchObject({ trials: 100, shared: 100, completed: true });
  });

  it('a run stopped by its budget reports itself incomplete', () => {
    let calls = 0;
    const r = measureSharing({ P: 100, k: 10, trials: 50 }, seededBytes(2), () => ++calls > 5);
    expect(r.completed).toBe(false);
    expect(r.trials).toBe(5);
    const c = cpsRun({ m: 5, S: 100, x: 2, trials: 10 }, seededBytes(2), () => true);
    expect(c).toMatchObject({ completed: false, trials: 0 });
  });
});

describe('Blom: keys (source KAT, brief B)', () => {
  it('v(s) = (1, s, s²) starts at s⁰; node 5 stores D·v(5) = (119, 197, 206) by hand', () => {
    expect(vandermonde(5n, 2, 257n)).toEqual([1n, 5n, 25n]);
    expect(kat().stored[0]).toEqual([119n, 197n, 206n]);
  });

  it('p = 257, λ = 2, the brief’s D: K(5, 9) = K(9, 5) = 74 and K(17, 33) = 255', () => {
    const net = kat();
    expect(nodeKey(net.stored[0], 9n, 2, 257n)).toBe(74n);
    expect(nodeKey(net.stored[1], 5n, 2, 257n)).toBe(74n);
    expect(nodeKey(net.stored[2], 33n, 2, 257n)).toBe(255n);
    expect(nodeKey(net.stored[3], 17n, 2, 257n)).toBe(255n);
  });

  it('every pair computes the same key at both ends, for random symmetric D', () => {
    const net = setupBlom({ p: 2147483647n, lambda: 4, ids: [1n, 2n, 3n, 10n, 99n, 1000n, 2147483646n] }, seededBytes(5));
    expect(isSymmetric(net.D)).toBe(true);
    for (const k of allKeys(net)) expect(k.bySource).toBe(k.byTarget);
    // A non-symmetric D would break agreement: the scheme refuses one.
    const bad = net.D.map((r) => [...r]);
    bad[0][1] = mod(bad[0][1] + 1n, net.p);
    expect(() => fromMatrix({ p: net.p, lambda: 4, ids: net.ids }, bad)).toThrow(MATRIX_SHAPE);
  });

  it('fails closed: λ ≥ p, duplicate identifiers, identifiers outside F_p, a composite p, too few nodes', () => {
    expect(() => checkParams({ p: 7n, lambda: 7, ids: [0n, 1n, 2n, 3n, 4n, 5n, 6n] })).toThrow(LAMBDA_RANGE);
    expect(() => checkParams({ p: 7n, lambda: 0, ids: [0n, 1n, 2n] })).toThrow(LAMBDA_RANGE);
    expect(() => checkParams({ p: 257n, lambda: 2, ids: [5n, 9n, 5n, 17n] })).toThrow(DUPLICATE_IDS);
    expect(() => checkParams({ p: 7n, lambda: 2, ids: [5n, 9n, 1n, 2n] })).toThrow(ID_RANGE);
    expect(() => checkParams({ p: 256n, lambda: 2, ids: [1n, 2n, 3n, 4n] })).toThrow(NOT_PRIME);
    expect(() => checkParams({ p: 257n, lambda: 2, ids: [1n, 2n, 3n] })).toThrow(TOO_FEW_IDS);
    expect(() => setupBlom({ p: 257n, lambda: 2, ids: [5n, 5n, 6n, 7n] }, seededBytes(1))).toThrow(DUPLICATE_IDS);
  });

  it('the Vandermonde determinant is non-zero exactly for distinct identifiers; primes are primes', () => {
    expect(vandermondeDet([5n, 9n, 17n], 257n)).toBe(mod(4n * 12n * 8n, 257n));
    expect(vandermondeDet([5n, 9n, 5n], 257n)).toBe(0n);
    expect([7n, 257n, 65537n, 2147483647n].every(isPrime)).toBe(true);
    expect([1n, 9n, 65535n, 2147483649n].some(isPrime)).toBe(false);
  });
});

describe('Blom: capture (brief C, invariant 3)', () => {
  it('brief C: with {5, 9} captured, D + τΔ fits both captures while K(17, 33) takes all 257 values', () => {
    const net = kat();
    const captured = [0, 1].map((i) => ({ id: net.ids[i], stored: net.stored[i] }));
    const r = attack({ p: 257n, lambda: 2, ids: net.ids, captured });
    expect(r.kind).toBe('undetermined');
    if (r.kind !== 'undetermined') return;
    expect(r.unresolved).toEqual([]);
    expect(r.witnesses).toHaveLength(6); // C(4, 2) links among 17, 33, 40, 77
    const w = r.witnesses.find((x) => x.t === '17' && x.u === '33')!;
    expect(verifyWitness(w, 257n, 2, [5n, 9n])).toBe(true);
    const a = w.a.map(BigInt);
    const delta = a.map((x) => a.map((y) => mod(x * y, 257n)));
    expect(delta.some((row) => row.some((x) => x !== 0n))).toBe(true);
    const values = new Set<bigint>();
    for (let t = 0n; t < 257n; t++) {
      const Dt = KAT_D.map((row, i) => row.map((x, j) => mod(x + t * delta[i][j], 257n)));
      const alt = fromMatrix({ p: 257n, lambda: 2, ids: KAT_IDS }, Dt);
      expect(alt.stored[0]).toEqual(net.stored[0]);
      expect(alt.stored[1]).toEqual(net.stored[1]);
      values.add(nodeKey(alt.stored[2], 33n, 2, 257n));
    }
    expect(values.size).toBe(257);
  });

  it('brief C: capturing {5, 9, 17} recovers D exactly and every key', () => {
    const net = kat();
    const captured = [0, 1, 2].map((i) => ({ id: net.ids[i], stored: net.stored[i] }));
    expect(solveD(257n, 2, captured)).toEqual(KAT_D);
    const r = attack({ p: 257n, lambda: 2, ids: net.ids, captured });
    expect(r.kind).toBe('solved');
    if (r.kind !== 'solved') return;
    const truth = new Map(allKeys(net).map((k) => [`${k.s}-${k.t}`, k.bySource]));
    expect(r.keys).toHaveLength(3);
    for (const k of r.keys) expect(k.key).toBe(truth.get(`${k.t}-${k.u}`));
  });

  it('invariant 3: the attack reads only public data and captured columns — two matrices that agree on the captured nodes give the same attack output', () => {
    const net = setupBlom({ p: 65537n, lambda: 3, ids: [2n, 3n, 5n, 7n, 11n, 13n] }, seededBytes(9));
    const cap = [0, 1, 2].map((i) => ({ id: net.ids[i], stored: net.stored[i] }));
    const r = attack({ p: 65537n, lambda: 3, ids: net.ids, captured: cap });
    if (r.kind !== 'undetermined') throw new Error('expected undetermined');
    const a = r.witnesses[0].a.map(BigInt);
    const D2 = net.D.map((row, i) => row.map((x, j) => mod(x + 12345n * a[i] * a[j], 65537n)));
    const net2 = fromMatrix({ p: 65537n, lambda: 3, ids: net.ids }, D2);
    const cap2 = [0, 1, 2].map((i) => ({ id: net2.ids[i], stored: net2.stored[i] }));
    expect(cap2).toEqual(cap);
    expect(attack({ p: 65537n, lambda: 3, ids: net2.ids, captured: cap2 })).toEqual(r);
    expect(allKeys(net2)).not.toEqual(allKeys(net));
    const src = readFileSync(resolve('src/blom/attack.ts'), 'utf8');
    expect(src).not.toMatch(/BlomNetwork|randomSymmetric|setupBlom|fromMatrix|\.D\b/);
  });

  it('linear algebra: a random matrix times its inverse is the identity mod p', () => {
    const p = 257n;
    const M = randomSymmetric(3, p, seededBytes(4));
    const Mi = matInv(M, p);
    if (Mi) expect(matMul(M, Mi, p)).toEqual(M.map((_, i) => M.map((__, j) => (i === j ? 1n : 0n))));
    expect(dot([1n, 2n], [3n, 4n], 5n)).toBe(1n);
  });
});

describe('Trade-off at equal memory (seeded, exhibit 05)', () => {
  it('Blom exposes no link up to λ captures and every link at λ + 1; EG starts at zero', () => {
    const r = tradeoff({ n: 12, m: 4, P: 40, p: 65537n, deployments: 3, xs: [0, 2, 3, 4, 6] }, seededBytes(21));
    expect(r.completed).toBe(true);
    expect(r.points.map((q) => q.blomExposed)).toEqual([0, 0, 0, 28, 15]);
    expect(r.points.map((q) => q.blomLinks)).toEqual([66, 45, 36, 28, 15]);
    expect(r.points[0].egMean).toBe(0);
    expect(r.points[0].egFormula).toBe(0);
  });
});

// Review K1 (2027-01-01): equal slots compared in bits and bytes, with public data apart.
describe('review K1: storage in bits and bytes', () => {
  it('review K1: 50 slots, pool 10,000, p = 2^31 − 1, 128-bit pool keys — hand-computed sizes', () => {
    const s = storageCompare(50, 10_000, 2n ** 31n - 1n, 128);
    // 9 999 < 2^14 = 16 384, so a key identifier takes 14 bits; p − 1 = 2^31 − 2 takes 31 bits.
    expect([s.egIdBits, s.blomElementBits]).toEqual([14, 31]);
    expect(s.egSecretBits).toBe(6400); // 50 × 128 = 800 bytes
    expect(s.egDiscoveryBits).toBe(700); // 50 × 14
    expect(s.blomSecretBits).toBe(1550); // 50 × 31, 194 bytes packed
    expect(s.blomPublicBits).toBe(31);
    expect([s.egLinkKeyBits, s.blomLinkKeyBits]).toEqual([128, 31]);
    expect(s.blomSecretBitsAtKeyLength).toBe(6400); // a 128-bit field: the same 800 bytes as the ring
    expect([s.egComparisons, s.blomMultiplications]).toEqual([99, 49]);
    const small = storageCompare(20, 1000, 2n ** 31n - 1n, 128);
    expect(small.egIdBits).toBe(10); // 999 < 1024
    expect([small.egDiscoveryBits, small.blomSecretBits]).toEqual([200, 620]);
  });
});

