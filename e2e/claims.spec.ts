import { expect, test, type Page } from '@playwright/test';
import { boot } from './gate';

/**
 * The claims suite (§4.1b): what the page SAYS, re-derived here by separate code.
 * Every exhibit publishes its evidence as JSON. This file recomputes the
 * shared-key probability from exact integer binomials, re-finds neighbours from
 * the raw positions, re-intersects every pair of rings, recounts captured links
 * key by key, recomputes every Blom column and key with BigInt, checks every
 * witness of the threshold, and solves D from the captured columns by its own
 * Gaussian elimination.
 */
async function raw<T>(page: Page, id: string): Promise<T> {
  return JSON.parse((await page.locator(`#${id} pre`).textContent()) ?? 'null') as T;
}
async function openTab(page: Page, name: RegExp): Promise<void> {
  await page.getByRole('tab', { name }).click();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}

function binom(n: number, r: number): bigint {
  let x = 1n;
  for (let i = 0; i < r; i++) x = (x * BigInt(n - i)) / BigInt(i + 1);
  return x;
}
const exactShare = (P: number, k: number): number => (2 * k > P ? 1 : 1 - Number((binom(P - k, k) * 10n ** 18n) / binom(P, k)) / 1e18);

const md = (a: bigint, p: bigint): bigint => ((a % p) + p) % p;
const pw = (b: bigint, e: number, p: bigint): bigint => {
  let r = 1n;
  for (let i = 0; i < e; i++) r = md(r * b, p);
  return r;
};
const vOf = (s: bigint, lam: number, p: bigint): bigint[] => Array.from({ length: lam + 1 }, (_, i) => pw(s, i, p));
const dotp = (a: bigint[], b: bigint[], p: bigint): bigint => md(a.reduce((acc, x, i) => acc + x * b[i], 0n), p);
const inv = (a: bigint, p: bigint): bigint => {
  // Extended Euclid — a different route from the page's Fermat inverse.
  let [r0, r1, s0, s1] = [md(a, p), p, 1n, 0n];
  while (r1 !== 0n) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  return md(s0, p);
};
/** Solve D (symmetric, unknown) from λ + 1 captured columns: for each row i of D, V^T d_i = (g(s)_i)_s. */
function solveD(p: bigint, lam: number, cap: { id: bigint; g: bigint[] }[]): bigint[][] {
  const n = lam + 1;
  const use = cap.slice(0, n);
  return Array.from({ length: n }, (_, row) => {
    // Augmented system: Σ_j D[row][j] s^j = g(s)[row] for each captured s.
    const A = use.map((c) => [...vOf(c.id, lam, p), c.g[row]]);
    for (let col = 0; col < n; col++) {
      const piv = A.findIndex((r, i) => i >= col && r[col] !== 0n);
      [A[col], A[piv]] = [A[piv], A[col]];
      const f = inv(A[col][col], p);
      A[col] = A[col].map((x) => md(x * f, p));
      for (let i = 0; i < n; i++) if (i !== col && A[i][col] !== 0n) { const g = A[i][col]; A[i] = A[i].map((x, j) => md(x - g * A[col][j], p)); }
    }
    return A.map((r) => r[n]);
  });
}

type BlomRaw = { p: string; lambda: number; ids: string[]; stored: string[][]; D: string[][]; captureOrder: string[]; attack: { kind: string; witnesses?: { t: string; u: string; a: string[]; c: string }[]; unresolved?: unknown[]; D?: string[][]; keys?: { t: string; u: string; key: string }[] } };

test.describe('displayed claims', () => {
  test('the shared-key formula: re-derived from exact binomials; pigeonhole and a refused ring named; a measurement retired by a real change only', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Rings and neighbours/);
    const shown = Number(await page.locator('#dp-p').getAttribute('data-p'));
    expect(Math.abs(shown - exactShare(1000, 30))).toBeLessThan(1e-12);
    await expect(page.locator('#dp-p')).toContainText('0.604461');
    await page.locator('#dp-measure').click();
    await expect(page.locator('#dp-measured [data-field="trials"]')).toHaveText('2000', { timeout: 60_000 });
    const m = await raw<{ trials: number; shared: number; completed: boolean }>(page, 'dp-measure-raw');
    expect(m.completed).toBe(true);
    await expect(page.locator('#dp-measured [data-field="shared"]')).toHaveText(String(m.shared));
    // No-op guard: the same value again keeps the fresh measurement.
    await page.locator('#dp-k').fill('30');
    await page.locator('#dp-k').dispatchEvent('change');
    await expect(page.locator('#dp-measured')).toHaveCount(1);
    // A real change retires it, and says so.
    await page.locator('#dp-k').fill('40');
    await page.locator('#dp-k').dispatchEvent('change');
    await expect(page.locator('#dp-measured')).toHaveCount(0);
    await expect(page.locator('#dp-measure-out .evidence-retired')).toContainText('retired');
    await page.locator('#dp-P').fill('100');
    await page.locator('#dp-k').fill('60');
    await page.locator('#dp-k').dispatchEvent('change');
    await expect(page.locator('#dp-p')).toHaveAttribute('data-reason', 'pigeonhole');
    await expect(page.locator('#dp-p')).toContainText('1 exactly');
    await expect(page.locator('#dp-p')).toContainText('pigeonhole: 2k = 120 is more than P = 100');
    await page.locator('#dp-k').fill('101');
    await page.locator('#dp-k').dispatchEvent('change');
    await expect(page.locator('#dp-formula .verdict[data-verdict="refused-ring"]')).toContainText('k must be at most P');
  });

  test('a deployment: neighbours, shared keys and link keys re-derived from the raw positions and rings', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Rings and neighbours/);
    await page.locator('#dp-run').click();
    type Raw = { n: number; P: number; k: number; range: number; nodes: { id: number; x: number; y: number; ring: number[] }[]; pairs: { a: number; b: number; shared: number[]; linkKey: number | null }[] };
    const d = await raw<Raw>(page, 'dp-raw');
    expect(d.nodes).toHaveLength(d.n);
    for (const nd of d.nodes) {
      expect(new Set(nd.ring).size).toBe(d.k);
      expect(nd.ring.every((x) => Number.isInteger(x) && x >= 0 && x < d.P)).toBe(true);
    }
    const expected: string[] = [];
    for (let a = 0; a < d.n; a++) for (let b = a + 1; b < d.n; b++) {
      if (Math.hypot(d.nodes[a].x - d.nodes[b].x, d.nodes[a].y - d.nodes[b].y) <= d.range + 1e-12) expected.push(`${a}-${b}`);
    }
    expect(d.pairs.map((pr) => `${pr.a}-${pr.b}`)).toEqual(expected);
    let secure = 0;
    for (const pr of d.pairs) {
      const inB = new Set(d.nodes[pr.b].ring);
      const common = d.nodes[pr.a].ring.filter((x) => inB.has(x)).sort((x, y) => x - y);
      expect(pr.shared).toEqual(common);
      expect(pr.linkKey).toBe(common.length ? common[0] : null);
      secure += Number(common.length > 0);
    }
    await expect(page.locator('#dp-stats [data-field="pairs"]')).toHaveText(String(d.pairs.length));
    await expect(page.locator('#dp-stats [data-field="secure"]')).toContainText(`${secure} (`);
    await expect(page.locator('#dp-graph line.edge')).toHaveCount(d.pairs.length);
  });

  test('node capture: exposure recounted key by key from the raw rings; a new deployment retires the captures', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Node capture/);
    for (const id of [0, 1, 2, 3, 4, 5, 6, 7]) await page.locator(`#cp-node-${id}`).click();
    type Raw = { P: number; k: number; captured: number[]; rings: number[][]; pairs: { a: number; b: number; linkKey: number | null }[]; links: number; exposed: number; exposedPairs: [number, number][] };
    const d = await raw<Raw>(page, 'cp-raw');
    expect(d.captured).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const keys = new Set(d.captured.flatMap((i) => d.rings[i]));
    let links = 0;
    let exposed = 0;
    const exposedPairs: string[] = [];
    for (const pr of d.pairs) {
      const inB = new Set(d.rings[pr.b]);
      const common = d.rings[pr.a].filter((x) => inB.has(x));
      if (!common.length || d.captured.includes(pr.a) || d.captured.includes(pr.b)) continue;
      links++;
      if (keys.has(Math.min(...common))) { exposed++; exposedPairs.push(`${pr.a}-${pr.b}`); }
    }
    expect(d.links).toBe(links);
    expect(d.exposed).toBe(exposed);
    // Which links, not just how many: a count can agree by chance (mutation M04 once survived that way).
    expect(d.exposedPairs.map(([a, b]) => `${a}-${b}`).sort()).toEqual(exposedPairs.sort());
    await expect(page.locator('#cp-stats [data-field="links"]')).toHaveText(String(links));
    await expect(page.locator('#cp-stats [data-field="exposed"]')).toContainText(`${exposed} (`);
    await expect(page.locator('#cp-stats [data-field="keys"]')).toHaveText(`${keys.size} of ${d.P}`);
    await expect(page.locator('#cp-stats [data-field="approx"]')).toContainText(`${((1 - (1 - d.k / d.P) ** 8) * 100).toFixed(1)}%`);
    await expect(page.locator(`#cp-out .verdict[data-verdict="${exposed > 0 ? 'exposed' : 'none-exposed'}"]`)).toHaveCount(1);
    await expect(page.locator('#cp-graph .node-captured')).toHaveCount(8);
    await expect(page.locator('#cp-graph line.edge-exposed')).toHaveCount(exposed);
    await openTab(page, /Rings and neighbours/);
    await page.locator('#dp-run').click();
    await openTab(page, /Node capture/);
    await expect(page.locator('#cp-retired .evidence-retired')).toContainText('retired');
    await expect(page.locator('#cp-stats [data-field="x"]')).toHaveText('0');
  });

  test('Chan–Perrig–Song Figure 2a: the pool size and 9.52% re-derived from the caption’s m and p', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Node capture/);
    const p = (S: number, m: number): number => {
      let miss = 1;
      for (let i = 0; i < m; i++) miss *= (S - m - i) / (S - i);
      return 1 - miss;
    };
    let S = 400;
    while (p(S + 1, 200) >= 0.33) S++;
    expect(S).toBe(100_080);
    await expect(page.locator('#cps-S')).toHaveText('|S| = 100,080');
    await expect(page.locator('#cps-formula')).toHaveText(`${((1 - (1 - 200 / S) ** 50) * 100).toFixed(2)}%`);
    await expect(page.locator('#cps-formula')).toHaveText('9.52%');
  });

  test('Blom keys: the worked example and every stored column and key recomputed with BigInt outside the page', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Blom’s threshold/);
    await page.locator('#bl-kat').click();
    await expect(page.locator('#bl-keys tr[data-pair="5-9"] td').nth(0)).toHaveText('74');
    await expect(page.locator('#bl-keys tr[data-pair="5-9"] td').nth(1)).toHaveText('74');
    await expect(page.locator('#bl-keys tr[data-pair="17-33"] td').nth(0)).toHaveText('255');
    await expect(page.locator('#bl-keys tr[data-agree="false"]')).toHaveCount(0);
    for (const kat of [true, false]) {
      if (!kat) await page.locator('#bl-new').click();
      await page.locator('#bl-cap-5').check();
      const d = await raw<BlomRaw>(page, 'bl-raw');
      const p = BigInt(d.p);
      const D = d.D.map((r) => r.map(BigInt));
      if (kat) expect(D).toEqual([[60n, 163n, 52n], [163n, 114n, 215n], [52n, 215n, 251n]]);
      d.ids.forEach((s, i) => expect(d.stored[i]).toEqual(D.map((row) => String(dotp(row, vOf(BigInt(s), d.lambda, p), p)))));
      for (const [i, s] of d.ids.entries()) for (const [j, t] of d.ids.entries()) {
        if (j <= i) continue;
        const k = dotp(vOf(BigInt(s), d.lambda, p), D.map((row) => dotp(row, vOf(BigInt(t), d.lambda, p), p)), p);
        await expect(page.locator(`#bl-keys tr[data-pair="${s}-${t}"] td`).nth(0)).toHaveText(String(k));
        await expect(page.locator(`#bl-keys tr[data-pair="${s}-${t}"] td`).nth(1)).toHaveText(String(k));
      }
      await page.locator('#bl-cap-5').uncheck();
    }
  });

  test('Blom at λ: every witness checked outside the page — D + Δ keeps each captured column and moves the key', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Blom’s threshold/);
    await page.locator('#bl-kat').click();
    for (const s of [5, 9]) await page.locator(`#bl-cap-${s}`).check();
    await expect(page.locator('#bl-out .verdict[data-verdict="threshold-holds"]')).toBeVisible();
    const d = await raw<BlomRaw>(page, 'bl-raw');
    const p = BigInt(d.p);
    const D = d.D.map((r) => r.map(BigInt));
    expect(d.attack.kind).toBe('undetermined');
    expect(d.attack.unresolved).toEqual([]);
    expect(d.attack.witnesses!.map((w) => `${w.t}-${w.u}`)).toEqual(['17-33', '17-40', '17-77', '33-40', '33-77', '40-77']);
    for (const w of d.attack.witnesses!) {
      const a = w.a.map(BigInt);
      const D2 = D.map((row, i) => row.map((x, j) => md(x + a[i] * a[j], p)));
      for (const s of [5n, 9n]) expect(D2.map((row) => dotp(row, vOf(s, 2, p), p))).toEqual(D.map((row) => dotp(row, vOf(s, 2, p), p)));
      const key = (M: bigint[][]) => dotp(vOf(BigInt(w.t), 2, p), M.map((row) => dotp(row, vOf(BigInt(w.u), 2, p), p)), p);
      expect(md(key(D2) - key(D), p)).toBe(BigInt(w.c));
      expect(BigInt(w.c)).not.toBe(0n);
    }
    await expect(page.locator('#bl-witness tr[data-verified="true"]')).toHaveCount(6);
    await expect(page.locator('#bl-out .verdict')).toContainText('0 of 6 keys between uncaptured nodes exposed');
  });

  test('the negative claim: λ + 1 captures pass every check and expose every key — D solved here by separate code', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Blom’s threshold/);
    await page.locator('#bl-kat').click();
    for (const s of [5, 9]) await page.locator(`#bl-cap-${s}`).check();
    await expect(page.locator('#bl-out .verdict[data-verdict="threshold-holds"]')).toBeVisible();
    await page.locator('#bl-cap-17').check();
    const out = page.locator('#bl-out');
    // 1. Reached.
    await expect(out.locator('.verdict[data-verdict="secure-at-lambda-broken-at-lambda-plus-one"]')).toBeVisible();
    await expect(out.locator('.verdict')).toContainText('SECURE AT λ — AND TOTALLY BROKEN AT λ + 1');
    // 2. Every check is enforced and green.
    const keys = await out.locator('#bl-checks [data-check]').evaluateAll((n) => n.map((e) => `${(e as HTMLElement).dataset.check}:${(e as HTMLElement).dataset.ok}`));
    expect(keys.length).toBe(5);
    for (const k of keys) expect(k.endsWith(':true'), k).toBe(true);
    await expect(out.locator('#bl-checks [data-enforced="false"]')).toHaveCount(0);
    const d = await raw<BlomRaw>(page, 'bl-raw');
    const p = BigInt(d.p);
    const D = d.D.map((r) => r.map(BigInt));
    const cap = d.captureOrder.map((s) => ({ id: BigInt(s), g: d.stored[d.ids.indexOf(s)].map(BigInt) }));
    expect(d.captureOrder).toEqual(['5', '9', '17']);
    const solved = solveD(p, d.lambda, cap);
    expect(solved).toEqual(D);
    expect(d.attack.D!.map((r) => r.map(BigInt))).toEqual(solved);
    const free = d.ids.filter((s) => !d.captureOrder.includes(s));
    expect(d.attack.keys!.length).toBe((free.length * (free.length - 1)) / 2);
    for (const k of d.attack.keys!) expect(BigInt(k.key)).toBe(dotp(vOf(BigInt(k.t), 2, p), D.map((row) => dotp(row, vOf(BigInt(k.u), 2, p), p)), p));
    await expect(out.locator('#bl-exposed tr[data-exposed="true"]')).toHaveCount(3);
    // 3. The limitation is stated, visibly, in this state.
    const claim = out.locator('.negative-claim[data-claim="negative"]');
    await expect(claim).toBeVisible();
    await expect(claim).toContainText('With 2 nodes captured, no other key is exposed — the scheme is perfect up to its threshold. One more capture and every key in the network is exposed at once.');
    await expect(claim).toContainText('Every check above passed');
  });

  test('Blom refusals name their cause; changing λ retires the captures', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Blom’s threshold/);
    await page.locator('#bl-cap-5').check();
    await page.locator('#bl-lambda').fill('3');
    await page.locator('#bl-lambda').dispatchEvent('change');
    await expect(page.locator('#bl-out .evidence-retired')).toContainText('retired');
    await page.locator('#bl-ids').fill('5, 9, 5, 17, 33');
    await page.locator('#bl-ids').dispatchEvent('change');
    await expect(page.locator('#bl-setup .verdict[data-verdict="refused-params"]')).toContainText('same identifier');
    await page.locator('#bl-p').selectOption('7');
    await page.locator('#bl-lambda').fill('7');
    await page.locator('#bl-ids').fill('0, 1, 2, 3, 4, 5, 6');
    await page.locator('#bl-ids').dispatchEvent('change');
    await expect(page.locator('#bl-setup .verdict[data-verdict="refused-params"]')).toContainText('λ must be a whole number from 1 to p − 1');
    await page.locator('#bl-lambda').fill('2');
    await page.locator('#bl-ids').fill('5, 9, 17, 33');
    await page.locator('#bl-ids').dispatchEvent('change');
    await expect(page.locator('#bl-setup .verdict[data-verdict="refused-params"]')).toContainText('from 0 to p − 1');
  });

  test('the trade-off: Blom exposes nothing up to λ and everything after; the ring formula and link counts re-derived', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /The trade-off/);
    await page.locator('#to-m').selectOption('20');
    await page.locator('#to-run').click();
    await expect(page.locator('#to-out .verdict[data-verdict="tradeoff-cliff"]')).toBeVisible({ timeout: 120_000 });
    type Raw = { n: number; m: number; P: number; completed: boolean; points: { x: number; egMean: number; egLo: number; egHi: number; egFormula: number; blomExposed: number; blomLinks: number }[] };
    const d = await raw<Raw>(page, 'to-raw');
    expect(d).toMatchObject({ n: 100, m: 20, P: 10_000, completed: true });
    expect(d.points.map((q) => q.x)).toContain(19);
    expect(d.points.map((q) => q.x)).toContain(20);
    for (const q of d.points) {
      const free = d.n - q.x;
      expect(q.blomLinks).toBe((free * (free - 1)) / 2);
      expect(q.blomExposed).toBe(q.x <= d.m - 1 ? 0 : q.blomLinks);
      expect(q.egFormula).toBeCloseTo(1 - (1 - d.m / d.P) ** q.x, 12);
      expect(q.egLo).toBeLessThanOrEqual(q.egMean);
      expect(q.egHi).toBeGreaterThanOrEqual(q.egMean);
    }
    expect(d.points[0]).toMatchObject({ x: 0, egMean: 0 });
    await expect(page.locator('#to-table tbody tr')).toHaveCount(d.points.length);
    await expect(page.locator('#to-table tr[data-x="20"]')).toHaveAttribute('data-blom-exposed', String(d.points.find((q) => q.x === 20)!.blomLinks));
  });

  // ── Review 2027-01-01 ──────────────────────────────────────────────────────
  test('review K1: equal slots reported in bits and bytes, recomputed here, with public identifiers apart and the limits of "equal memory" stated', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /The trade-off/);
    const bits = (x: bigint): number => x.toString(2).length;
    for (const [m, P] of [[50, 10_000], [20, 10_000], [75, 1000]] as const) {
      await page.locator('#to-m').selectOption(String(m));
      await page.locator('#to-P').selectOption(String(P));
      const t = page.locator('#to-storage');
      await expect(t).toHaveAttribute('data-m', String(m));
      await expect(t).toHaveAttribute('data-P', String(P));
      const idBits = bits(BigInt(P - 1));
      const elBits = bits(2n ** 31n - 2n);
      expect(elBits).toBe(31);
      await expect(t).toHaveAttribute('data-eg-secret-bits', String(m * 128));
      await expect(t).toHaveAttribute('data-eg-discovery-bits', String(m * idBits));
      await expect(t).toHaveAttribute('data-blom-secret-bits', String(m * elBits));
      await expect(t).toHaveAttribute('data-blom-at-key-bits', String(m * 128));
      await expect(t.locator('tr[data-row="secret-bits"]')).toContainText(`${(m * 128).toLocaleString('en-US')} bits (${(m * 16).toLocaleString('en-US')} bytes)`);
      await expect(t.locator('tr[data-row="secret-bits"]')).toContainText(`${(m * elBits).toLocaleString('en-US')} bits (${Math.ceil((m * elBits) / 8).toLocaleString('en-US')} bytes)`);
      await expect(t.locator('tr[data-row="public"]')).toContainText(`${m} key identifiers × ${idBits} bits`);
      await expect(t.locator('tr[data-row="link-key"]')).toContainText('31 bits');
    }
    const note = page.locator('#to-storage-note');
    await expect(note).toContainText('Equal slots are not equal memory.');
    await expect(note).toContainText('Equal counts do not mean equal energy, computation or assurance');
  });

  test('review K2: sharing probability, secure-link fraction and connectivity are named apart; the link-key rule and capture assumptions sit beside the curve', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Rings and neighbours/);
    await expect(page.locator('#dp-stats')).toContainText('Secure-link fraction of radio neighbours, observed here');
    await expect(page.locator('#dp-stats')).toContainText('Probability two rings share any key (formula)');
    await expect(page.locator('#dp-stats')).toContainText('Connectivity: largest group joined by secure links');
    await expect(page.locator('#dp-quantities')).toContainText('Three different quantities.');
    await openTab(page, /Node capture/);
    await expect(page.locator('#cp-kinds')).toContainText('links observed in the one deployed network');
    await expect(page.locator('#cp-kinds')).toContainText('fresh, independent pairs');
    await openTab(page, /The trade-off/);
    const a = page.locator('#to-assumptions');
    await expect(a).toContainText('the shared key with the smallest identifier');
    await expect(a).toContainText('uniformly at random, independently of which links exist');
    await expect(a).toContainText('links in one deployment share rings and are not independent');
  });

  test('review K3 follow-up: the modern-feasibility sentence states only what Gura et al. measured, and cites them in Further reading', async ({ page }) => {
    await boot(page, 'dark');
    const note = page.locator('#why-then-now');
    await expect(note).toBeVisible();
    // The old, unsourced wording is gone.
    await expect(note).not.toContainText('has since become practical on many small microcontrollers');
    await expect(note).not.toContainText('protocols designed for constrained devices exist');
    // The sentence: who, where, what was timed, the figure, the processor and clock, no hardware help.
    await expect(note).toContainText('Gura and colleagues (CHES 2004) timed one 160-bit elliptic-curve point multiplication');
    await expect(note).toContainText('at 0.81 s on an 8-bit Atmel ATmega128 running at 8 MHz');
    await expect(note).toContainText('with no cryptographic hardware');
    // One short quotation from the source (11 words).
    const quoted = (await note.textContent())!.match(/“([^”]+)”/g) ?? [];
    expect(quoted).toEqual(['“Public-key cryptography is viable on small devices without hardware acceleration.”']);
    expect(quoted[0]!.split(/\s+/).length).toBeLessThan(15);
    // The citation: the paper is in Further reading under its DOI, and its note carries the same figure.
    const link = page.locator('#further-reading a[href="https://doi.org/10.1007/978-3-540-28632-5_9"]');
    await expect(link).toHaveCount(1);
    const item = page.locator('#further-reading li', { has: page.locator('a[href="https://doi.org/10.1007/978-3-540-28632-5_9"]') });
    await expect(item).toContainText('Comparing Elliptic Curve Cryptography and RSA on 8-bit CPUs');
    await expect(item).toContainText('CHES 2004, LNCS 3156, pp. 119–132');
    await expect(item).toContainText('one secp160r1 point multiplication took 0.81 s');
  });

  test('review K3: the motivation is historical, not absolute; the Blom witness states its assumptions', async ({ page }) => {
    await boot(page, 'dark');
    await expect(page.locator('#panel-why .panel-intro')).not.toContainText('too weak for the public-key handshakes');
    await expect(page.locator('#panel-why .panel-intro')).toContainText('Eschenauer and Gligor (2002) judged typical public-key cryptosystems impractical');
    await expect(page.locator('#why-then-now')).toContainText('historical, resource-constrained designs');
    await expect(page.locator('#why-then-now')).toContainText('authenticated key exchange');
    await expect(page.locator('.cl-hero')).not.toContainText('too small for public-key handshakes');
    await openTab(page, /Blom’s threshold/);
    await page.locator('#bl-kat').click();
    for (const s of [5, 9]) await page.locator(`#bl-cap-${s}`).check();
    await expect(page.locator('#bl-out .verdict[data-verdict="threshold-holds"]')).toBeVisible();
    await expect(page.locator('#bl-out')).toContainText('distinct public identifiers');
    await expect(page.locator('#bl-out')).toContainText('drawn uniformly from the symmetric matrices over F_p');
    await expect(page.locator('#bl-out')).toContainText('and nothing else about D');
  });
});
