/**
 * The Challenge: you captured some sensor nodes. Recover the key of a link
 * between two nodes you did NOT capture.
 *
 * oracle.capture() — once per game — returns what the captured nodes stored and
 * the public data. Return {"key": <the link key>}. Every game is a fresh
 * network: a fresh Blom matrix D (or fresh rings and key values), fresh node
 * identifiers, fresh captured nodes.
 *
 * Exact best success (derived before coding, from the schemes):
 *   blom-over   λ + 1 = 4 captured columns fix D (Lagrange / linear algebra): 1.
 *   blom-at     λ = 3 captured columns leave K(t, u) uniform on F_p: 1/p, p = 2^31 − 1.
 *   eg-ring     the link key is the smallest shared identifier of the two target
 *               rings; each of the 10 captured rings holds a given pool key with
 *               probability exactly k/P, independently of the target rings, so the
 *               key was captured with probability 1 − (1 − 30/1000)^10 ≈ 0.2626;
 *               otherwise the best guess wins with probability 1/(2^31 − 1).
 */
import type { StudentGame, StudentQuery, WireValue } from 'crypto-lab-hidden-bit/experiments';
import { nodeKey, setupBlom } from '../blom/blom';
import { drawRing, linkKey } from '../eg/pool';
import { buffered, DEFAULT_RANDOM, randomInt, type RandomBytes } from '../rng';

export const EXERCISES = {
  'blom-over': { scheme: 'blom', captured: 4, label: 'Blom, λ = 3, four nodes captured' },
  'blom-at': { scheme: 'blom', captured: 3, label: 'Blom, λ = 3, three nodes captured' },
  'eg-ring': { scheme: 'eg', captured: 10, label: 'Eschenauer–Gligor, ten rings captured' },
} as const satisfies Record<string, { scheme: 'blom' | 'eg'; captured: number; label: string }>;
export type ExerciseId = keyof typeof EXERCISES;

export const P_FIELD = 2147483647n; // 2^31 − 1, a prime: keys fit the runner's safe integers
export const LAMBDA = 3;
export const BLOM_NODES = 8;
export const EG_POOL = 1000;
export const EG_RING = 30;
export const KEY_SPACE = 2147483647; // EG key values: uniform on [0, 2^31 − 1), the same range as a Blom key

export const CAPTURE_MESSAGE = 'capture takes no arguments: call oracle.capture().';
export const ONCE_MESSAGE = 'You already captured your nodes in this game: oracle.capture() runs once.';
export const RETURN_MESSAGE = 'Return {"key": <a whole number from 0 to 2147483646>}.';
export const FIRST_MESSAGE = 'Capture first: call oracle.capture().';
export const CLOSED_MESSAGE = 'This game is already closed.';

export interface KpdAnswer { readonly key: number }

export interface BlomView {
  readonly scheme: 'blom';
  readonly p: number;
  readonly lambda: number;
  readonly ids: number[];
  /** Captured node id (as a string) → its stored column g(s) = D·v(s). */
  readonly captured: Record<string, number[]>;
  readonly target: [number, number];
}

export interface EgView {
  readonly scheme: 'eg';
  readonly P: number;
  readonly k: number;
  /** Each captured ring: key identifier (as a string) → key value. */
  readonly captured: Record<string, number>[];
  /** The two target nodes' key identifiers (broadcast in the clear during shared-key discovery). */
  readonly targetRings: [number[], number[]];
}

/** Distinct identifiers from [1, 10^6] — public node names in F_p. */
function drawIds(n: number, random: RandomBytes): bigint[] {
  const out = new Set<number>();
  while (out.size < n) out.add(1 + randomInt(1_000_000, random));
  return [...out].map(BigInt);
}

/** One fresh network and the key to recover. */
export function deal(id: ExerciseId, random: RandomBytes): { view: BlomView | EgView; key: number } {
  const ex = EXERCISES[id];
  if (ex.scheme === 'blom') {
    const ids = drawIds(BLOM_NODES, random);
    const net = setupBlom({ p: P_FIELD, lambda: LAMBDA, ids }, random);
    // The first `captured` nodes are captured; the target is the last two.
    const captured: Record<string, number[]> = {};
    for (let i = 0; i < ex.captured; i++) captured[String(ids[i])] = net.stored[i].map(Number);
    const t = BLOM_NODES - 2;
    const u = BLOM_NODES - 1;
    const key = Number(nodeKey(net.stored[t], ids[u], LAMBDA, P_FIELD));
    return { view: { scheme: 'blom', p: Number(P_FIELD), lambda: LAMBDA, ids: ids.map(Number), captured, target: [Number(ids[t]), Number(ids[u])] }, key };
  }
  const value = new Map<number, number>();
  const valueOf = (kid: number): number => {
    if (!value.has(kid)) value.set(kid, randomInt(KEY_SPACE, random));
    return value.get(kid)!;
  };
  const captured: Record<string, number>[] = [];
  for (let i = 0; i < ex.captured; i++) {
    const ring: Record<string, number> = {};
    for (const kid of drawRing(EG_POOL, EG_RING, random)) ring[String(kid)] = valueOf(kid);
    captured.push(ring);
  }
  // Two uncaptured nodes with a secure link: redraw until their rings share a key.
  let a: number[];
  let b: number[];
  let lk: number | null;
  do {
    a = drawRing(EG_POOL, EG_RING, random);
    b = drawRing(EG_POOL, EG_RING, random);
    lk = linkKey(a, b);
  } while (lk === null);
  return { view: { scheme: 'eg', P: EG_POOL, k: EG_RING, captured, targetRings: [a, b] }, key: valueOf(lk) };
}

export async function createKpdGame(id: ExerciseId, random: RandomBytes = DEFAULT_RANDOM): Promise<StudentGame<KpdAnswer>> {
  const ex = EXERCISES[id];
  if (!ex) throw new TypeError('Unknown construction.');
  const { view, key } = deal(id, buffered(random, 4096));
  const transcript: StudentQuery[] = [];
  let captures = 0;
  let closed = false;
  let failure: Error | undefined;
  const fail = (cause: unknown): never => {
    failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');
    throw failure;
  };
  const checkOpen = (): void => {
    if (failure) throw failure;
    if (closed) throw new Error(CLOSED_MESSAGE);
  };
  const parseResult = (raw: unknown): KpdAnswer => {
    checkOpen();
    if (captures === 0) return fail(new Error(FIRST_MESSAGE));
    const k = typeof raw === 'object' && raw !== null && !Array.isArray(raw) && Object.keys(raw).length === 1 ? (raw as Record<string, unknown>).key : undefined;
    if (!(typeof k === 'number' && Number.isInteger(k) && k >= 0 && k < Number(P_FIELD))) return fail(new TypeError(RETURN_MESSAGE));
    return { key: k };
  };
  return {
    oracles: Object.freeze({
      capture: async (argument: unknown) => {
        checkOpen();
        try {
          if (!(argument === undefined || (Array.isArray(argument) && argument.length === 0))) throw new TypeError(CAPTURE_MESSAGE);
          if (captures >= 1) throw new RangeError(ONCE_MESSAGE);
          captures++;
        } catch (error) {
          return fail(error);
        }
        transcript.push({
          method: 'capture',
          input: `${ex.captured} nodes`,
          output: view.scheme === 'blom' ? `target link ${view.target[0]}–${view.target[1]}` : 'two target rings',
        });
        return structuredClone(view) as unknown as WireValue;
      },
    }),
    parseResult,
    finish: async (answer: KpdAnswer) => {
      const a = parseResult(answer);
      closed = true;
      const won = a.key === key;
      return {
        won,
        title: won ? 'Recovered: the link key' : 'Not recovered',
        detail: won ? `You named the key of a link between two uncaptured nodes, ${key}.` : `You answered ${a.key}; the link key was ${key}.`,
        queries: transcript.map((q) => ({ ...q })),
        record: { construction: id, captured: ex.captured, answer: a.key },
      };
    },
    dispose: () => {
      closed = true;
    },
  };
}
