/**
 * The long runs behind exhibits 02, 03 and 05. Pure functions of their inputs and
 * a RandomBytes source; the page runs them in a Web Worker (trials.worker.ts)
 * with a time budget, the unit tests run them seeded. A run stopped by its budget
 * reports `completed: false` and the page shows no rate for it.
 */
import { attack } from '../blom/attack';
import { allKeys, setupBlom } from '../blom/blom';
import { drawRing, linkKey } from '../eg/pool';
import { batchInterval, randomInt, type RandomBytes } from '../rng';

export interface SharingResult {
  readonly P: number;
  readonly k: number;
  /** Independent pairs of fresh rings drawn. */
  readonly trials: number;
  /** Pairs that shared at least one key. */
  readonly shared: number;
  readonly completed: boolean;
}

/** N independent pairs of fresh rings: how many share a key? */
export function measureSharing(req: { P: number; k: number; trials: number }, random: RandomBytes, shouldStop: () => boolean = () => false): SharingResult {
  let shared = 0;
  for (let t = 0; t < req.trials; t++) {
    if (shouldStop()) return { ...req, trials: t, shared, completed: false };
    if (linkKey(drawRing(req.P, req.k, random), drawRing(req.P, req.k, random)) !== null) shared++;
  }
  return { ...req, shared, completed: true };
}

export interface CpsResult {
  readonly m: number;
  readonly S: number;
  readonly x: number;
  /** Fresh pairs of uncaptured rings drawn. */
  readonly trials: number;
  /** Of those, pairs that shared a key (a link exists). */
  readonly links: number;
  /** Of those links, the ones whose link key a captured node held. */
  readonly exposed: number;
  readonly capturedKeys: number;
  readonly completed: boolean;
}

/**
 * Chan–Perrig–Song's setting for the basic scheme: x captured rings of m keys
 * from a pool of S; then fresh pairs of uncaptured nodes. A link (the pair
 * shares a key) is exposed when its link key is among the captured keys.
 */
export function cpsRun(req: { m: number; S: number; x: number; trials: number }, random: RandomBytes, shouldStop: () => boolean = () => false): CpsResult {
  const keys = new Set<number>();
  for (let i = 0; i < req.x; i++) for (const key of drawRing(req.S, req.m, random)) keys.add(key);
  let links = 0;
  let exposed = 0;
  for (let t = 0; t < req.trials; t++) {
    if (shouldStop()) return { ...req, trials: t, links, exposed, capturedKeys: keys.size, completed: false };
    const lk = linkKey(drawRing(req.S, req.m, random), drawRing(req.S, req.m, random));
    if (lk === null) continue;
    links++;
    if (keys.has(lk)) exposed++;
  }
  return { ...req, links, exposed, capturedKeys: keys.size, completed: true };
}

/** A uniformly random order of 0 … n − 1 (Fisher–Yates). */
export function shuffle(n: number, random: RandomBytes): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i + 1, random);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface TradeoffPoint {
  readonly x: number;
  /** EG: mean over deployments of (exposed links ÷ links between uncaptured nodes), with a 95% t-interval. */
  readonly egMean: number;
  readonly egLo: number;
  readonly egHi: number;
  /** EG: the approximation 1 − (1 − m/P)^x, for comparison. */
  readonly egFormula: number;
  /** Blom: links between uncaptured nodes whose key the attack got right, and how many links. */
  readonly blomExposed: number;
  readonly blomLinks: number;
}

export interface TradeoffResult {
  readonly n: number;
  readonly m: number;
  readonly P: number;
  readonly p: string;
  readonly deployments: number;
  readonly points: TradeoffPoint[];
  readonly completed: boolean;
}

/**
 * Equal memory per node: an EG ring of m keys against a Blom column of m = λ + 1
 * field elements. Both networks have n nodes, every pair a potential link; nodes
 * are captured in a random order and exposure is counted key by key.
 */
export function tradeoff(req: { n: number; m: number; P: number; p: bigint; deployments: number; xs: number[] }, random: RandomBytes, shouldStop: () => boolean = () => false): TradeoffResult {
  const { n, m, P, p, deployments, xs } = req;
  const base = { n, m, P, p: String(p), deployments };
  // EG: each deployment fixes rings and every pair's link key once, then captures along one random order.
  const fractions: number[][] = xs.map(() => []);
  for (let d = 0; d < deployments; d++) {
    if (shouldStop()) return { ...base, points: [], completed: false };
    const rings = Array.from({ length: n }, () => drawRing(P, m, random));
    const links: [number, number, number][] = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const lk = linkKey(rings[a], rings[b]);
      if (lk !== null) links.push([a, b, lk]);
    }
    const order = shuffle(n, random);
    xs.forEach((x, i) => {
      const captured = new Set(order.slice(0, x));
      const keys = new Set<number>();
      for (const id of captured) for (const key of rings[id]) keys.add(key);
      let live = 0;
      let exposed = 0;
      for (const [a, b, lk] of links) {
        if (captured.has(a) || captured.has(b)) continue;
        live++;
        if (keys.has(lk)) exposed++;
      }
      fractions[i].push(live ? exposed / live : 0);
    });
  }
  // Blom: one network of n nodes with identifiers 1 … n and λ = m − 1.
  const ids = Array.from({ length: n }, (_, i) => BigInt(i + 1));
  const net = setupBlom({ p, lambda: m - 1, ids }, random);
  const truth = new Map(allKeys(net).map((k) => [`${k.s}-${k.t}`, k.bySource]));
  const order = shuffle(n, random);
  const points: TradeoffPoint[] = [];
  for (let i = 0; i < xs.length; i++) {
    if (shouldStop()) return { ...base, points, completed: false };
    const x = xs[i];
    const captured = order.slice(0, x).map((j) => ({ id: ids[j], stored: net.stored[j] }));
    const r = attack({ p, lambda: m - 1, ids, captured });
    const free = n - x;
    const blomLinks = (free * (free - 1)) / 2;
    const blomExposed = r.kind === 'solved' ? r.keys.filter((k) => truth.get(`${k.t}-${k.u}`) === k.key).length : r.unresolved.length;
    const ci = batchInterval(fractions[i]);
    points.push({ x, egMean: ci.mean, egLo: Math.max(0, ci.lo), egHi: Math.min(1, ci.hi), egFormula: 1 - (1 - m / P) ** x, blomExposed, blomLinks });
  }
  return { ...base, points, completed: true };
}
