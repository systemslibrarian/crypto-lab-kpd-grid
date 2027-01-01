/**
 * Randomness (batch requirement 3). Everything random on the page — key rings,
 * node positions, Blom's matrix D, which nodes a "capture random" button takes —
 * is drawn from `DEFAULT_RANDOM`, which is crypto.getRandomValues. Tests inject a
 * deterministic byte source through the same `RandomBytes` interface
 * (src/testing/seeded.ts); a unit test pins the default to the cryptographic one.
 */
export type RandomBytes = (n: number) => Uint8Array;

/** crypto.getRandomValues, in chunks of at most 65,536 bytes (the Web Crypto limit). */
export const cryptoBytes: RandomBytes = (n) => {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  return out;
};

/** The only source the UI uses. */
export const DEFAULT_RANDOM: RandomBytes = cryptoBytes;

/** A uniform integer in [0, n), 1 ≤ n ≤ 2^32, by rejection on 32-bit words (no modulo bias). */
export function randomInt(n: number, random: RandomBytes): number {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError('randomInt needs 1 ≤ n ≤ 2^32');
  const limit = 2 ** 32 - (2 ** 32 % n);
  for (;;) {
    const b = random(4);
    const x = ((b[0] << 24) >>> 0) + (b[1] << 16) + (b[2] << 8) + b[3];
    if (x < limit) return x % n;
  }
}

/** A uniform element of F_p (p < 2^64), by rejection on 8 random bytes masked to p's bit length. */
export function randomField(p: bigint, random: RandomBytes): bigint {
  const bits = p.toString(2).length;
  const mask = (1n << BigInt(bits)) - 1n;
  for (;;) {
    const b = random(8);
    let x = 0n;
    for (const byte of b) x = (x << 8n) | BigInt(byte);
    x &= mask;
    if (x < p) return x;
  }
}

/** Wilson score interval for k successes in n independent trials, 95% (z = 1.96). */
export function wilson(k: number, n: number, z = 1.96): { lo: number; hi: number } {
  if (n === 0) return { lo: 0, hi: 1 };
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const r = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { lo: Math.max(0, (c - r) / d), hi: Math.min(1, (c + r) / d) };
}

/** 95% interval for a mean from independent batch means (Student t, df = batches − 1; 20 batches → 2.093). */
export function batchInterval(means: number[]): { mean: number; lo: number; hi: number } {
  const b = means.length;
  const mean = means.reduce((x, y) => x + y, 0) / b;
  const sd = b > 1 ? Math.sqrt(means.reduce((s, m) => s + (m - mean) ** 2, 0) / (b - 1)) : 0;
  const t = b === 20 ? 2.093 : 1.96;
  const half = (t * sd) / Math.sqrt(b);
  return { mean, lo: mean - half, hi: mean + half };
}

/**
 * The same source, served from a 64 KiB buffer so that drawing millions of small
 * integers in a long run does not call crypto.getRandomValues once per draw.
 * The bytes are still the source's bytes, in order.
 */
export function buffered(source: RandomBytes, size = 65536): RandomBytes {
  let buf = source(size);
  let pos = 0;
  return (n) => {
    if (n > size) return source(n);
    if (pos + n > size) {
      buf = source(size);
      pos = 0;
    }
    const out = buf.slice(pos, pos + n);
    pos += n;
    return out;
  };
}
