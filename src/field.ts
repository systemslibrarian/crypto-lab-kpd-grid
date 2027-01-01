/**
 * Exact arithmetic in F_p, p prime, on BigInt. Every Blom computation on the
 * page goes through here; nothing is floating point.
 *
 * Encoding: a field element is a BigInt in [0, p). On the page and in the raw
 * JSON it is written in decimal.
 */
export const mod = (a: bigint, p: bigint): bigint => {
  const r = a % p;
  return r < 0n ? r + p : r;
};
export const addm = (a: bigint, b: bigint, p: bigint): bigint => mod(a + b, p);
export const subm = (a: bigint, b: bigint, p: bigint): bigint => mod(a - b, p);
export const mulm = (a: bigint, b: bigint, p: bigint): bigint => mod(a * b, p);

export function powm(base: bigint, e: bigint, p: bigint): bigint {
  let r = 1n;
  let b = mod(base, p);
  let x = e;
  while (x > 0n) {
    if (x & 1n) r = (r * b) % p;
    b = (b * b) % p;
    x >>= 1n;
  }
  return r;
}

/** Inverse by Fermat's little theorem (p prime). Refuses 0. */
export function invm(a: bigint, p: bigint): bigint {
  const x = mod(a, p);
  if (x === 0n) throw new RangeError('0 has no inverse');
  return powm(x, p - 2n, p);
}

/** Deterministic Miller–Rabin for n < 3.3 × 10^24 (these bases suffice). */
export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  for (const q of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n]) {
    if (n === q) return true;
    if (n % q === 0n) return false;
  }
  let d = n - 1n;
  let s = 0;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s++;
  }
  for (const a of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n]) {
    let x = powm(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let composite = true;
    for (let r = 1; r < s; r++) {
      x = (x * x) % n;
      if (x === n - 1n) {
        composite = false;
        break;
      }
    }
    if (composite) return false;
  }
  return true;
}

export type Mat = bigint[][];
export type Vec = bigint[];

export const dot = (a: Vec, b: Vec, p: bigint): bigint => {
  let s = 0n;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return mod(s, p);
};

export const matVec = (m: Mat, v: Vec, p: bigint): Vec => m.map((row) => dot(row, v, p));

export const transpose = (m: Mat): Mat => m[0].map((_, j) => m.map((row) => row[j]));

export function matMul(a: Mat, b: Mat, p: bigint): Mat {
  const bt = transpose(b);
  return a.map((row) => bt.map((col) => dot(row, col, p)));
}

/** Inverse of a square matrix mod p by Gauss–Jordan; null when singular. */
export function matInv(m: Mat, p: bigint): Mat | null {
  const n = m.length;
  const a = m.map((row, i) => [...row.map((x) => mod(x, p)), ...Array.from({ length: n }, (_, j) => (i === j ? 1n : 0n))]);
  for (let c = 0; c < n; c++) {
    let piv = -1;
    for (let r = c; r < n; r++) if (a[r][c] !== 0n) { piv = r; break; }
    if (piv < 0) return null;
    [a[c], a[piv]] = [a[piv], a[c]];
    const inv = invm(a[c][c], p);
    for (let j = 0; j < 2 * n; j++) a[c][j] = (a[c][j] * inv) % p;
    for (let r = 0; r < n; r++) {
      if (r === c || a[r][c] === 0n) continue;
      const f = a[r][c];
      for (let j = 0; j < 2 * n; j++) a[r][j] = mod(a[r][j] - f * a[c][j], p);
    }
  }
  return a.map((row) => row.slice(n));
}

/**
 * A basis of the null space { x : M x = 0 } of an r × c matrix mod p, by
 * reduction to row echelon form. Returns c − rank vectors.
 */
export function nullSpace(m: Mat, cols: number, p: bigint): Vec[] {
  const a = m.map((row) => row.map((x) => mod(x, p)));
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < a.length; c++) {
    let piv = -1;
    for (let i = r; i < a.length; i++) if (a[i][c] !== 0n) { piv = i; break; }
    if (piv < 0) continue;
    [a[r], a[piv]] = [a[piv], a[r]];
    const inv = invm(a[r][c], p);
    for (let j = 0; j < cols; j++) a[r][j] = (a[r][j] * inv) % p;
    for (let i = 0; i < a.length; i++) {
      if (i === r || a[i][c] === 0n) continue;
      const f = a[i][c];
      for (let j = 0; j < cols; j++) a[i][j] = mod(a[i][j] - f * a[r][j], p);
    }
    pivots.push(c);
    r++;
  }
  const free = Array.from({ length: cols }, (_, c) => c).filter((c) => !pivots.includes(c));
  return free.map((f) => {
    const x: Vec = new Array<bigint>(cols).fill(0n);
    x[f] = 1n;
    pivots.forEach((pc, i) => (x[pc] = mod(-a[i][f], p)));
    return x;
  });
}
