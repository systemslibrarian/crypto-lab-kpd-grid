/**
 * A deployed Eschenauer–Gligor network: nodes dropped uniformly in the unit
 * square, each with its own ring; neighbours are pairs within radio range;
 * shared-key discovery finds the keys each neighbour pair has in common (EG §2.1:
 * nodes broadcast their key identifiers, which are not secret).
 *
 * Positions are multiples of 1/10,000 drawn with crypto.getRandomValues (via the
 * injected RandomBytes), so distances compare exactly enough to be re-derived by
 * a test in another language.
 */
import { randomInt, type RandomBytes } from '../rng';
import { drawRing, linkKey, sharedKeys } from './pool';

export interface NodeRec {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly ring: number[];
}

export interface PairRec {
  readonly a: number;
  readonly b: number;
  readonly shared: number[];
  /** The smallest shared key id, or null (no secure link). */
  readonly linkKey: number | null;
}

export interface Network {
  readonly n: number;
  readonly P: number;
  readonly k: number;
  readonly range: number;
  readonly nodes: NodeRec[];
  /** Every neighbour pair (distance ≤ range), a < b. */
  readonly pairs: PairRec[];
}

export const GRID = 10_000;

export function deploy(opts: { n: number; P: number; k: number; range: number }, random: RandomBytes): Network {
  const { n, P, k, range } = opts;
  if (!Number.isInteger(n) || n < 2) throw new RangeError('need at least two nodes');
  const nodes: NodeRec[] = [];
  for (let id = 0; id < n; id++) {
    const x = randomInt(GRID + 1, random) / GRID;
    const y = randomInt(GRID + 1, random) / GRID;
    nodes.push({ id, x, y, ring: drawRing(P, k, random) });
  }
  const pairs: PairRec[] = [];
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const dx = nodes[a].x - nodes[b].x;
      const dy = nodes[a].y - nodes[b].y;
      if (dx * dx + dy * dy > range * range) continue;
      const shared = sharedKeys(nodes[a].ring, nodes[b].ring);
      pairs.push({ a, b, shared, linkKey: linkKey(nodes[a].ring, nodes[b].ring) });
    }
  }
  return { n, P, k, range, nodes, pairs };
}

/** Sizes of the connected components of the secured-link graph, largest first (union–find). */
export function componentSizes(n: number, edges: readonly { a: number; b: number }[]): number[] {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (const { a, b } of edges) parent[find(a)] = find(b);
  const sizes = new Map<number, number>();
  for (let i = 0; i < n; i++) sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1);
  return [...sizes.values()].sort((x, y) => y - x);
}

export interface Exposure {
  /** Secure links whose two ends are both uncaptured (the links the count is about). */
  readonly links: number;
  /** Of those, links whose link key is among the captured keys — found by checking keys. */
  readonly exposed: number;
  readonly exposedPairs: [number, number][];
  /** Distinct pool keys held by the captured nodes. */
  readonly capturedKeys: number;
}

/**
 * Which links between UNCAPTURED nodes an attacker can now read: it holds every
 * key of every captured ring, and a link is exposed exactly when its link key is
 * one of them. Computed key by key; the formula is only shown beside it.
 */
export function exposure(net: Network, captured: ReadonlySet<number>): Exposure {
  const keys = new Set<number>();
  for (const id of captured) for (const key of net.nodes[id].ring) keys.add(key);
  let links = 0;
  const exposedPairs: [number, number][] = [];
  for (const pr of net.pairs) {
    if (pr.linkKey === null || captured.has(pr.a) || captured.has(pr.b)) continue;
    links++;
    if (keys.has(pr.linkKey)) exposedPairs.push([pr.a, pr.b]);
  }
  return { links, exposed: exposedPairs.length, exposedPairs, capturedKeys: keys.size };
}
