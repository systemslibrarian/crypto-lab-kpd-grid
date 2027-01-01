/**
 * Eschenauer–Gligor random key predistribution (ACM CCS 2002, §2.1, §3.1).
 *
 * A key pool of P keys with identifiers 0 … P − 1; each node gets a ring of k
 * DISTINCT keys drawn uniformly without replacement. Two rings share at least one
 * key with probability
 *
 *     p = 1 − C(P − k, k) / C(P, k) = 1 − ((P − k)!)² / ((P − 2k)! · P!)
 *
 * (EG §3.1 and its Appendix A). When 2k > P any two rings must meet
 * (pigeonhole), so p = 1 exactly; k > P is no ring at all and is refused.
 *
 * The lab's link key (stated on the page): the shared key with the SMALLEST key
 * identifier. A link is exposed when that key is among the keys held by captured
 * nodes.
 */
import { randomInt, type RandomBytes } from '../rng';

export const RING_TOO_BIG = 'A ring cannot hold more keys than the pool has: k must be at most P.';
export const BAD_PARAMS = 'P and k must be whole numbers with P ≥ 1 and k ≥ 1.';

export interface ShareProbability {
  readonly p: number;
  /** 'pigeonhole' when 2k > P (p = 1 exactly), 'formula' otherwise. */
  readonly reason: 'pigeonhole' | 'formula';
}

function checkParams(P: number, k: number): void {
  if (!Number.isInteger(P) || !Number.isInteger(k) || P < 1 || k < 1) throw new RangeError(BAD_PARAMS);
  if (k > P) throw new RangeError(RING_TOO_BIG);
}

/**
 * The probability two rings share a key, piecewise. The combination ratio is
 * computed in log space as Σ_{i<k} log(1 − k/(P − i)) — C(P − k, k)/C(P, k) =
 * Π_{i<k} (P − k − i)/(P − i) — so P = 10^6 costs k terms and never overflows.
 */
export function shareProbability(P: number, k: number): ShareProbability {
  checkParams(P, k);
  if (2 * k > P) return { p: 1, reason: 'pigeonhole' };
  let logMiss = 0;
  for (let i = 0; i < k; i++) logMiss += Math.log1p(-k / (P - i));
  return { p: -Math.expm1(logMiss), reason: 'formula' };
}

/** The approximation 1 − (1 − k/P)^x: P(a fixed pool key is in at least one of x captured rings). */
export function captureApprox(P: number, k: number, x: number): number {
  checkParams(P, k);
  return 1 - (1 - k / P) ** x;
}

/** The largest pool size S with shareProbability(S, m) ≥ target (p falls as S grows). */
export function largestPoolFor(m: number, target: number): number {
  let lo = 2 * m; // p = 1 here
  let hi = 2 * m;
  while (shareProbability(hi, m).p >= target) hi *= 2;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (shareProbability(mid, m).p >= target) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * A ring: k distinct key identifiers from [0, P), uniform without replacement,
 * by a sparse Fisher–Yates shuffle (only the touched positions are stored).
 * Returned sorted ascending.
 */
export function drawRing(P: number, k: number, random: RandomBytes): number[] {
  checkParams(P, k);
  const swapped = new Map<number, number>();
  const ring: number[] = [];
  for (let i = 0; i < k; i++) {
    const j = i + randomInt(P - i, random);
    const at = (x: number): number => swapped.get(x) ?? x;
    const pick = at(j);
    swapped.set(j, at(i));
    ring.push(pick);
  }
  return ring.sort((a, b) => a - b);
}

/** The key identifiers two sorted rings share, ascending (a linear merge). */
export function sharedKeys(a: readonly number[], b: readonly number[]): number[] {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push(a[i]);
      i++;
      j++;
    } else if (a[i] < b[j]) i++;
    else j++;
  }
  return out;
}

/** The lab's link key: the smallest shared identifier, or null when the rings are disjoint. */
export function linkKey(a: readonly number[], b: readonly number[]): number | null {
  const s = sharedKeys(a, b);
  return s.length ? s[0] : null;
}

// [extension] point: q-composite keys (Chan–Perrig–Song §5) would require
// sharedKeys(a, b).length ≥ q and hash ALL shared keys into the link key.
// Not built here.
