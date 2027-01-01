/**
 * Blom's symmetric key generation system (EUROCRYPT ’84, LNCS 209, pp. 335–338),
 * in the form Du et al. (ACM CCS 2003, §2) use for sensor networks.
 *
 * A secret symmetric (λ + 1) × (λ + 1) matrix D over F_p; public Vandermonde
 * columns v(s) = (1, s, s², …, s^λ) for node identifiers s ∈ F_p. Node s stores
 * the column g(s) = D · v(s) (λ + 1 field elements). Nodes s and t compute
 *
 *     K(s, t) = g(s) · v(t) = v(s)ᵀ D v(t) = v(t)ᵀ D v(s) = g(t) · v(s) = K(t, s)
 *
 * because D is symmetric. Any λ + 1 distinct identifiers give linearly
 * independent columns (a Vandermonde determinant), which is what makes up to λ
 * captured nodes learn nothing about other keys and λ + 1 of them learn D.
 */
import { dot, isPrime, matVec, mod, powm, type Mat, type Vec } from '../field';
import { randomField, type RandomBytes } from '../rng';

export const NOT_PRIME = 'p must be a prime: Blom’s keys live in the field F_p.';
export const LAMBDA_RANGE = 'λ must be a whole number from 1 to p − 1: a Vandermonde column has λ + 1 entries and λ + 1 distinct identifiers must fit in F_p.';
export const DUPLICATE_IDS = 'Two nodes have the same identifier. Their columns v(s) would be identical, so the capture of one would give away the other’s keys: each identifier must be distinct.';
export const ID_RANGE = 'Every node identifier must be a whole number from 0 to p − 1 (an element of F_p).';
export const TOO_FEW_IDS = 'Give at least λ + 2 node identifiers, so that capturing λ + 1 of them still leaves a link between two uncaptured nodes.';
export const MATRIX_SHAPE = 'D must be a symmetric (λ + 1) × (λ + 1) matrix of elements of F_p.';

export interface BlomParams {
  readonly p: bigint;
  readonly lambda: number;
  readonly ids: readonly bigint[];
}

export interface BlomNetwork extends BlomParams {
  /** The authority's secret. Never given to a node or to the attack. */
  readonly D: Mat;
  /** What node ids[i] stores: g(s) = D · v(s). */
  readonly stored: Vec[];
}

/** v(s) = (1, s, s², …, s^λ) mod p. */
export function vandermonde(s: bigint, lambda: number, p: bigint): Vec {
  return Array.from({ length: lambda + 1 }, (_, i) => powm(s, BigInt(i), p));
}

/** Fail-closed parameter checks; each refusal names its cause. */
export function checkParams({ p, lambda, ids }: BlomParams): void {
  if (!isPrime(p)) throw new RangeError(NOT_PRIME);
  if (!Number.isInteger(lambda) || lambda < 1 || BigInt(lambda) >= p) throw new RangeError(LAMBDA_RANGE);
  for (const s of ids) if (s < 0n || s >= p) throw new RangeError(ID_RANGE);
  if (new Set(ids.map(String)).size !== ids.length) throw new RangeError(DUPLICATE_IDS);
  if (ids.length < lambda + 2) throw new RangeError(TOO_FEW_IDS);
}

export function isSymmetric(D: Mat): boolean {
  return D.every((row, i) => row.length === D.length && row.every((x, j) => x === D[j][i]));
}

/** A uniformly random symmetric matrix over F_p: the upper triangle drawn, the lower mirrored. */
export function randomSymmetric(lambda: number, p: bigint, random: RandomBytes): Mat {
  const n = lambda + 1;
  const D: Mat = Array.from({ length: n }, () => new Array<bigint>(n).fill(0n));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      const x = randomField(p, random);
      D[i][j] = x;
      D[j][i] = x;
    }
  }
  return D;
}

/** Load every node: g(s) = D · v(s). */
export function fromMatrix(params: BlomParams, D: Mat): BlomNetwork {
  checkParams(params);
  const { p, lambda, ids } = params;
  if (D.length !== lambda + 1 || !isSymmetric(D) || D.some((row) => row.some((x) => x < 0n || x >= p))) throw new RangeError(MATRIX_SHAPE);
  return { ...params, D, stored: ids.map((s) => matVec(D, vandermonde(s, lambda, p), p)) };
}

export function setupBlom(params: BlomParams, random: RandomBytes): BlomNetwork {
  checkParams(params);
  return fromMatrix(params, randomSymmetric(params.lambda, params.p, random));
}

/** The key node s computes for its link with t: its stored column times the public v(t). */
export function nodeKey(stored: Vec, t: bigint, lambda: number, p: bigint): bigint {
  return dot(stored, vandermonde(t, lambda, p), p);
}

export interface PairKey {
  readonly s: string;
  readonly t: string;
  /** K(s, t) as node s computes it. */
  readonly bySource: string;
  /** K(t, s) as node t computes it. */
  readonly byTarget: string;
}

/** Every pair's key, computed independently at each end. */
export function allKeys(net: BlomNetwork): PairKey[] {
  const out: PairKey[] = [];
  for (let i = 0; i < net.ids.length; i++) {
    for (let j = i + 1; j < net.ids.length; j++) {
      out.push({
        s: String(net.ids[i]),
        t: String(net.ids[j]),
        bySource: String(nodeKey(net.stored[i], net.ids[j], net.lambda, net.p)),
        byTarget: String(nodeKey(net.stored[j], net.ids[i], net.lambda, net.p)),
      });
    }
  }
  return out;
}

/** The Vandermonde determinant Π_{i<j} (s_j − s_i) mod p: non-zero exactly when the identifiers are distinct. */
export function vandermondeDet(ids: readonly bigint[], p: bigint): bigint {
  let d = 1n;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) d = mod(d * (ids[j] - ids[i]), p);
  return d;
}

// [extension] point: Du et al.'s multiple-space scheme (ACM CCS 2003, §3) gives
// each node τ of ω independent Blom spaces. Not built here.
