/**
 * The node-capture attack on Blom's scheme. INVARIANT 3: the attack sees only
 * public data (p, λ, the identifiers) and what the captured nodes stored —
 * never D. Its input type has no field for D.
 *
 * With m ≥ λ + 1 captured nodes s₁ … s_{λ+1}: D · V = G, where V's columns are
 * v(s_i) and G's columns the stored g(s_i). V is an invertible Vandermonde
 * matrix, so D = G · V⁻¹ and every key in the network follows.
 *
 * With m ≤ λ: for every link (t, u) between uncaptured nodes the attack builds an
 * explicit witness that the captured data does not fix K(t, u). It takes a
 * vector a with a · v(s) = 0 for every captured s (the annihilator of their
 * columns, non-trivial because m < λ + 1) and a · v(t) ≠ 0 ≠ a · v(u), and sets
 * Δ = a aᵀ. Δ is symmetric and Δ v(s) = a (a · v(s)) = 0, so D + τΔ stores
 * exactly the same columns at every captured node for every τ ∈ F_p, while
 *
 *     K_τ(t, u) = K(t, u) + τ · (a · v(t)) (a · v(u))
 *
 * runs through all p values. With D uniform, the captured data leaves K(t, u)
 * uniform: nothing is learned. (Such an a exists because v(t) and v(u) are
 * outside the span of the captured columns — Vandermonde again — and a vector
 * space is never the union of two proper subspaces.)
 */
import { dot, matInv, matMul, mod, nullSpace, transpose, type Mat, type Vec } from '../field';
import { nodeKey, vandermonde } from './blom';

export interface CapturedNode {
  readonly id: bigint;
  /** g(s) = D · v(s), read out of the captured node. */
  readonly stored: Vec;
}

export interface AttackInput {
  readonly p: bigint;
  readonly lambda: number;
  /** Public: every node identifier in the network. */
  readonly ids: readonly bigint[];
  readonly captured: readonly CapturedNode[];
}

export interface Witness {
  readonly t: string;
  readonly u: string;
  /** a, with Δ = a aᵀ. */
  readonly a: string[];
  /** c = (a · v(t)) (a · v(u)) ≠ 0: K(t, u) moves by τc under D + τΔ. */
  readonly c: string;
}

export type AttackResult =
  | { readonly kind: 'solved'; readonly used: string[]; readonly D: string[][]; readonly keys: { t: string; u: string; key: string }[] }
  | { readonly kind: 'undetermined'; readonly witnesses: Witness[]; readonly unresolved: { t: string; u: string }[] };

/** Links between two uncaptured nodes, in identifier-list order. */
export function uncapturedPairs(ids: readonly bigint[], captured: ReadonlySet<string>): [bigint, bigint][] {
  const free = ids.filter((s) => !captured.has(String(s)));
  const out: [bigint, bigint][] = [];
  for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) out.push([free[i], free[j]]);
  return out;
}

/** D = G · V⁻¹ from λ + 1 captured nodes; null if V is singular (repeated identifiers). */
export function solveD(p: bigint, lambda: number, nodes: readonly CapturedNode[]): Mat | null {
  const use = nodes.slice(0, lambda + 1);
  const V = transpose(use.map((c) => vandermonde(c.id, lambda, p)));
  const G = transpose(use.map((c) => c.stored.map((x) => mod(x, p))));
  const Vi = matInv(V, p);
  return Vi ? matMul(G, Vi, p) : null;
}

export function attack(input: AttackInput): AttackResult {
  const { p, lambda, ids, captured } = input;
  const caught = new Set(captured.map((c) => String(c.id)));
  const pairs = uncapturedPairs(ids, caught);
  if (captured.length >= lambda + 1) {
    const D = solveD(p, lambda, captured);
    if (!D) throw new Error('the captured identifiers are not distinct');
    const keys = pairs.map(([t, u]) => ({ t: String(t), u: String(u), key: String(nodeKey(D.map((row) => dot(row, vandermonde(t, lambda, p), p)), u, lambda, p)) }));
    return { kind: 'solved', used: captured.slice(0, lambda + 1).map((c) => String(c.id)), D: D.map((r) => r.map(String)), keys };
  }
  // The annihilator of the captured columns: every a with a · v(s) = 0.
  const rows = captured.map((c) => vandermonde(c.id, lambda, p));
  const basis = nullSpace(rows, lambda + 1, p);
  // Candidates: each basis vector, then sums of two — enough to escape two proper subspaces.
  const candidates: Vec[] = [...basis];
  for (let i = 0; i < basis.length; i++) for (let j = i + 1; j < basis.length; j++) candidates.push(basis[i].map((x, k) => mod(x + basis[j][k], p)));
  const vCache = new Map<string, Vec>();
  const vOf = (s: bigint): Vec => {
    const key = String(s);
    if (!vCache.has(key)) vCache.set(key, vandermonde(s, lambda, p));
    return vCache.get(key)!;
  };
  const witnesses: Witness[] = [];
  const unresolved: { t: string; u: string }[] = [];
  for (const [t, u] of pairs) {
    let found: Witness | null = null;
    for (const a of candidates) {
      const at = dot(a, vOf(t), p);
      const au = dot(a, vOf(u), p);
      if (at !== 0n && au !== 0n) {
        found = { t: String(t), u: String(u), a: a.map(String), c: String(mod(at * au, p)) };
        break;
      }
    }
    if (found) witnesses.push(found);
    else unresolved.push({ t: String(t), u: String(u) });
  }
  return { kind: 'undetermined', witnesses, unresolved };
}

/**
 * The checker's side of a witness, with D in hand: Δ = a aᵀ is symmetric, leaves
 * every captured column unchanged, and moves K(t, u). Used by the page to mark a
 * witness verified, and by the unit tests.
 */
export function verifyWitness(w: Witness, p: bigint, lambda: number, capturedIds: readonly bigint[]): boolean {
  const a = w.a.map(BigInt);
  if (a.every((x) => x === 0n)) return false;
  for (const s of capturedIds) if (dot(a, vandermonde(s, lambda, p), p) !== 0n) return false;
  const c = mod(dot(a, vandermonde(BigInt(w.t), lambda, p), p) * dot(a, vandermonde(BigInt(w.u), lambda, p), p), p);
  return c !== 0n && String(c) === w.c;
}
