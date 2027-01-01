#!/usr/bin/env node
/*
 * Mutation runner (§4.1c). Every mutation is a CONCRETE PATCH — file, an anchor
 * that must occur exactly once, its replacement — never a sentence. A KILL is
 * defined by four rules, all enforced here:
 *   1. the owning test PASSED unmutated, in this same run;
 *   2. the patch actually CHANGED the file (anchor found exactly once);
 *   3. the run served the MUTATED code — the built bundle's hash moved;
 *   4. a patch that does not compile is DOES NOT BUILD, never a kill.
 * A red run whose output is a build error, a server that never started or a
 * refused connection is classified, not counted. Playwright runs with CI=1 so
 * `reuseExistingServer` is off and no stale server can answer.
 *
 * The records in mutations/observed.json are written by this script from what
 * it ran. Nothing in that file is typed by hand.
 *
 * Usage: node scripts/mutate.mjs            all mutations
 *        node scripts/mutate.mjs M03 M07    selected ids
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

// Both runners treat the name as a REGULAR EXPRESSION. An unescaped "[00]" in a
// test name once matched nothing, ran zero tests and passed — the §4.1e hazard —
// so names are escaped here AND every owner run must report a nonzero count.
const re = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const UNIT = (name) => `npx vitest run -t ${JSON.stringify(re(name))}`;
// --retries=0: a retry that passes on a lucky draw would read as a survivor.
const CLAIM = (name) => `npx playwright test --project=claims --retries=0 -g ${JSON.stringify(re(name))}`;
const A11Y = `npx playwright test --project=a11y --retries=0 -g "dark theme$"`;

export const MUTATIONS = [
  {
    id: 'M01', what: 'brief E1: D not symmetric (the authority mirrors the upper triangle wrongly)',
    file: 'src/blom/blom.ts',
    anchor: '      D[j][i] = x;',
    replace: '      D[j][i] = i === j ? x : mod(x + 1n, p);',
    owner: UNIT('every pair computes the same key at both ends, for random symmetric D'),
  },
  {
    id: 'M02', what: 'brief E2: the Vandermonde column starts at s^1',
    file: 'src/blom/blom.ts',
    anchor: '  return Array.from({ length: lambda + 1 }, (_, i) => powm(s, BigInt(i), p));',
    replace: '  return Array.from({ length: lambda + 1 }, (_, i) => powm(s, BigInt(i + 1), p));',
    owner: UNIT('p = 257, λ = 2, the brief’s D: K(5, 9) = K(9, 5) = 74'),
  },
  {
    id: 'M03', what: 'brief E3: rings sampled with replacement',
    file: 'src/eg/pool.ts',
    anchor: '    const pick = at(j);',
    replace: '    const pick = randomInt(P, random);',
    owner: UNIT('a ring is k DISTINCT keys from [0, P)'),
  },
  {
    id: 'M04', what: 'brief E4: exposure counted from the formula instead of keys (shown on the page)',
    file: 'src/eg/network.ts',
    anchor: '    if (keys.has(pr.linkKey)) exposedPairs.push([pr.a, pr.b]);',
    replace: '    if (((links * 7919) % 100) < 100 * (1 - (1 - net.k / net.P) ** captured.size)) exposedPairs.push([pr.a, pr.b]);',
    owner: CLAIM('node capture: exposure recounted key by key'),
  },
  {
    id: 'M05', what: 'the link key is the largest shared key, not the smallest the page states',
    file: 'src/eg/pool.ts',
    anchor: '  return s.length ? s[0] : null;',
    replace: '  return s.length ? s[s.length - 1] : null;',
    owner: CLAIM('a deployment: neighbours, shared keys and link keys re-derived'),
  },
  {
    id: 'M06', what: 'the shared-key formula off by one in the combination ratio (shown on the page)',
    file: 'src/eg/pool.ts',
    anchor: '  for (let i = 0; i < k; i++) logMiss += Math.log1p(-k / (P - i));',
    replace: '  for (let i = 0; i < k; i++) logMiss += Math.log1p(-k / (P - i + 1));',
    owner: CLAIM('the shared-key formula: re-derived from exact binomials'),
  },
  {
    id: 'M07', what: 'the pigeonhole case dropped: 2k > P goes to the product formula',
    file: 'src/eg/pool.ts',
    anchor: "  if (2 * k > P) return { p: 1, reason: 'pigeonhole' };",
    replace: "  if (2 * k > 2 * P) return { p: 1, reason: 'pigeonhole' };",
    owner: UNIT('brief D2: 2k > P is certain by pigeonhole'),
  },
  {
    id: 'M08', what: 'D solved as V⁻¹·G instead of G·V⁻¹ (the λ + 1 attack, shown on the page)',
    file: 'src/blom/attack.ts',
    anchor: '  return Vi ? matMul(G, Vi, p) : null;',
    replace: '  return Vi ? matMul(Vi, G, p) : null;',
    owner: CLAIM('the negative claim: λ + 1 captures pass every check'),
  },
  {
    id: 'M09', what: 'the attack claims to solve D from only λ captures',
    file: 'src/blom/attack.ts',
    anchor: '  if (captured.length >= lambda + 1) {',
    replace: '  if (captured.length >= lambda) {',
    owner: CLAIM('Blom at λ: every witness checked outside the page'),
  },
  {
    id: 'M10', what: 'the witness ignores one captured column (Δ would change what a captured node stores)',
    file: 'src/blom/attack.ts',
    anchor: '  const rows = captured.map((c) => vandermonde(c.id, lambda, p));',
    replace: '  const rows = captured.slice(1).map((c) => vandermonde(c.id, lambda, p));',
    owner: CLAIM('Blom at λ: every witness checked outside the page'),
  },
  {
    id: 'M11', what: 'a node computes its key with the public column reversed',
    file: 'src/blom/blom.ts',
    anchor: '  return dot(stored, vandermonde(t, lambda, p), p);',
    replace: '  return dot(stored, vandermonde(t, lambda, p).reverse(), p);',
    owner: UNIT('p = 257, λ = 2, the brief’s D: K(5, 9) = K(9, 5) = 74'),
  },
  {
    id: 'M12', what: 'the capture table shows one link too many (display)',
    file: 'src/ui/capturePanel.ts',
    anchor: "'data-field': 'links' }, String(e.links))",
    replace: "'data-field': 'links' }, String(e.links + 1))",
    owner: CLAIM('node capture: exposure recounted key by key'),
  },
  {
    id: 'M13', what: 'negative-claim statement removed from the fixture (§4.1d bite, assertion 3)',
    file: 'src/ui/blomPanel.ts',
    anchor: "      all && broken ? h('div', { class: 'negative-claim', 'data-claim': 'negative' }, h('p', { class: 'negative-claim-title' }, 'What Blom\u2019s scheme does NOT give you: graceful degradation'), h('p', {}, NEGATIVE_CLAIM(n.lambda)), h('p', {}, 'Every check above passed. Nothing failed, nothing was forged: the threshold is the whole of the security, and it is a cliff.')) : '',\n",
    replace: "      '',\n",
    owner: CLAIM('the negative claim: λ + 1 captures pass every check'),
  },
  {
    id: 'M14', what: 'a check inside the fixture not enforced: the threshold at λ (§4.1d bite, assertion 2)',
    file: 'src/ui/blomPanel.ts',
    anchor: "{ key: 'threshold', ok: heldAtLambda, enforced: true,",
    replace: "{ key: 'threshold', ok: heldAtLambda, enforced: false,",
    owner: CLAIM('the negative claim: λ + 1 captures pass every check'),
  },
  {
    id: 'M15', what: 'the trade-off counts Blom witnesses as exposed links (shown on the page)',
    file: 'src/stats/experiments.ts',
    anchor: ": r.unresolved.length;",
    replace: ": r.witnesses.length;",
    owner: CLAIM('the trade-off: Blom exposes nothing up to λ'),
  },
  {
    id: 'M16', what: 'the capture approximation uses x + 1 captures',
    file: 'src/eg/pool.ts',
    anchor: '  return 1 - (1 - k / P) ** x;',
    replace: '  return 1 - (1 - k / P) ** (x + 1);',
    owner: UNIT('brief A: the capture approximation'),
  },
  {
    id: 'M17', what: 'measured sharing counts disjoint pairs',
    file: 'src/stats/experiments.ts',
    anchor: '    if (linkKey(drawRing(req.P, req.k, random), drawRing(req.P, req.k, random)) !== null) shared++;',
    replace: '    if (linkKey(drawRing(req.P, req.k, random), drawRing(req.P, req.k, random)) === null) shared++;',
    owner: UNIT('property: with 2k > P every pair of fresh rings shares a key'),
  },
  {
    id: 'M19', what: 'review K1: the Blom column counted as λ elements, not λ + 1 (shown on the page)',
    file: 'src/stats/storage.ts',
    anchor: '    blomSecretBits: (lambda + 1) * blomElementBits,',
    replace: '    blomSecretBits: lambda * blomElementBits,',
    owner: CLAIM('review K1: equal slots reported in bits and bytes'),
  },
  {
    id: 'M20', what: 'review K1: key identifiers counted one bit too wide',
    file: 'src/stats/storage.ts',
    anchor: '  const egIdBits = bitLength(BigInt(P - 1));',
    replace: '  const egIdBits = bitLength(BigInt(P - 1)) + 1;',
    owner: UNIT('review K1: 50 slots, pool 10,000'),
  },
  {
    id: 'M21', what: 'review K2: the link-key and capture assumptions dropped from the trade-off curve',
    file: 'src/ui/tradeoffPanel.ts',
    anchor: "{ id: 'to-assumptions' })",
    replace: "{ id: 'to-assumptions-gone' })",
    owner: CLAIM('review K2: sharing probability, secure-link fraction and connectivity'),
  },
  {
    id: 'M22', what: 'review K3: the Blom witness loses its stated assumptions',
    file: 'src/ui/blomPanel.ts',
    anchor: ' The proof rests on three assumptions: distinct public identifiers',
    replace: ' The proof rests on: public identifiers',
    owner: CLAIM('review K3: the motivation is historical'),
  },
  {
    id: 'M23', what: 'review K3 follow-up: the then-and-now sentence loses its citation',
    file: 'src/ui/whyPanel.ts',
    anchor: 'Two years after Eschenauer and Gligor, Gura and colleagues (CHES 2004) timed',
    replace: 'Two years after Eschenauer and Gligor, researchers timed',
    owner: CLAIM('review K3 follow-up: the modern-feasibility sentence'),
  },
  {
    id: 'M18', what: 'gate bite: muted text token darkened below 4.5:1',
    file: 'src/style.css',
    anchor: '--text-dim: #b3bdc8;',
    replace: '--text-dim: #4a525c;',
    owner: A11Y,
  },
];

// Vitest colours its summary even through a pipe, and the colour codes sit between
// "Tests" and the count. Strip them here, before anything parses the output.
const sh = (cmd) => {
  try {
    return { ok: true, out: stripVTControlCharacters(execSync(cmd, { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, CI: '1' }, maxBuffer: 64 << 20 })) };
  } catch (e) {
    return { ok: false, out: stripVTControlCharacters(`${e.stdout ?? ''}${e.stderr ?? ''}`) };
  }
};
const bundleHash = () => {
  const dir = join('dist', 'assets');
  const h = createHash('md5');
  for (const f of readdirSync(dir).sort()) h.update(f).update(readFileSync(join(dir, f)));
  return h.digest('hex');
};
/** Tests actually executed, from the runner's own summary line; 0 means the run proved nothing. */
const testsRan = (out) => {
  const v = /Tests\s+(?:\d+ failed \| )?(\d+) passed/.exec(out) ?? /Tests\s+(\d+) failed/.exec(out);
  const p = /(\d+) passed \(/.exec(out) ?? /(\d+) failed/.exec(out);
  return Number((v ?? p)?.[1] ?? 0);
};
const INFRA = /webServer|ECONNREFUSED|was not able to start|Error: Cannot find module|error TS\d+/;

const wanted = process.argv.slice(2);
const list = wanted.length ? MUTATIONS.filter((m) => wanted.includes(m.id)) : MUTATIONS;

const build0 = sh('npm run build');
if (!build0.ok) throw new Error('baseline build fails; refusing to mutate');
const baseHash = bundleHash();
const ownerBaseline = new Map();
for (const owner of new Set(list.map((m) => m.owner))) {
  const r = sh(owner);
  const n = testsRan(r.out);
  ownerBaseline.set(owner, r.ok && n > 0);
  console.log(`baseline ${r.ok ? 'PASS' : 'FAIL'} (${n} test${n === 1 ? '' : 's'})  ${owner}`);
}

const records = [];
for (const m of list) {
  const src = readFileSync(m.file, 'utf8');
  const count = src.split(m.anchor).length - 1;
  const rec = { id: m.id, what: m.what, file: m.file, owner: m.owner, ownerPassedUnmutated: ownerBaseline.get(m.owner) };
  if (count !== 1) {
    records.push({ ...rec, result: `ANCHOR FOUND ${count} TIMES` });
    console.log(`${m.id} ANCHOR FOUND ${count} TIMES`);
    continue;
  }
  let mutated = src.replace(m.anchor, m.replace);
  if (m.prelude) mutated = mutated.replace(m.prelude.anchor, m.prelude.replace);
  writeFileSync(m.file, mutated);
  try {
    const b = sh('npm run build');
    if (!b.ok) {
      records.push({ ...rec, result: 'DOES NOT BUILD' });
      console.log(`${m.id} DOES NOT BUILD`);
      continue;
    }
    const h = bundleHash();
    const t = sh(m.owner);
    const infra = !t.ok && INFRA.test(t.out);
    const killed = rec.ownerPassedUnmutated && h !== baseHash && !t.ok && !infra;
    const result = killed ? 'KILLED' : infra ? 'INCONCLUSIVE (infrastructure failure)' : h === baseHash ? 'INCONCLUSIVE (bundle unchanged)' : 'SURVIVED';
    const failLine = t.out.split('\n').find((l) => /✘|FAIL|AssertionError|Expected|expect\(/.test(l)) ?? '';
    records.push({ ...rec, bundleHashChanged: h !== baseHash, ownerFailedMutated: !t.ok, result, evidence: failLine.trim().slice(0, 240) });
    console.log(`${m.id} ${result}  ${m.what}`);
  } finally {
    writeFileSync(m.file, src);
  }
}
const restored = sh('npm run build');
const restoredHash = restored.ok ? bundleHash() : 'BUILD FAILED';
const summary = {
  ranAt: new Date().toISOString(),
  baselineBundle: baseHash,
  restoredBundleMatches: restoredHash === baseHash,
  killed: records.filter((r) => r.result === 'KILLED').length,
  total: records.length,
  records,
};
mkdirSync('mutations', { recursive: true });
if (!wanted.length) writeFileSync('mutations/observed.json', JSON.stringify(summary, null, 2) + '\n');
console.log(`\n${summary.killed}/${summary.total} killed; restored bundle matches baseline: ${summary.restoredBundleMatches}`);
if (summary.killed !== summary.total || !summary.restoredBundleMatches) process.exit(1);
