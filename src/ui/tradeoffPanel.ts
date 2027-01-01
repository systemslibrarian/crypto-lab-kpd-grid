import { shareProbability } from '../eg/pool';
import type { TradeoffPoint, TradeoffResult } from '../stats/experiments';
import { control, h, note, panelIntro, pct, rawData, select, selectWrap, threatModel, verdict } from './dom';
import { runInWorker, type RunHandle } from './runner';
import { bitsAndBytes, storageCompare, type StorageCompare } from '../stats/storage';

const KEY_BITS = 128;

/** Review K1: the slots compared in bits and bytes, public data kept separate. */
function storageTable(s: StorageCompare): HTMLElement {
  const rows: [string, string, string, string][] = [
    ['secret', 'Secret values stored', `${s.m} pool keys`, `${s.m} field elements (λ + 1)`],
    ['secret-bits', 'Secret storage', `${s.m} × ${s.keyBits} bits = ${bitsAndBytes(s.egSecretBits)}`, `${s.m} × ${s.blomElementBits} bits = ${bitsAndBytes(s.blomSecretBits)}`],
    ['public', 'Public and key-discovery data', `${s.m} key identifiers × ${s.egIdBits} bits = ${bitsAndBytes(s.egDiscoveryBits)}, stored and broadcast in the clear`, `its own identifier, ${bitsAndBytes(s.blomPublicBits)}; a neighbour sends its identifier`],
    ['link-key', 'Length of a link key', `${s.egLinkKeyBits} bits`, `${s.blomLinkKeyBits} bits — an element of F_p`],
    ['at-key-length', `Secret storage with ${s.keyBits}-bit link keys`, bitsAndBytes(s.egSecretBits), `${bitsAndBytes(s.blomSecretBitsAtKeyLength)}, over a field of at least ${s.keyBits} bits`],
    ['work', 'Work to get a link key', `merge two sorted identifier lists: at most ${s.egComparisons} comparisons`, `Horner’s rule: ${s.blomMultiplications} multiplications and ${s.blomMultiplications} additions mod p`],
  ];
  return h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'What equal memory means in bits and bytes', tabindex: '0' },
    h('table', { class: 'compare-table', id: 'to-storage', 'data-m': String(s.m), 'data-P': String(s.P), 'data-key-bits': String(s.keyBits), 'data-eg-secret-bits': String(s.egSecretBits), 'data-eg-discovery-bits': String(s.egDiscoveryBits), 'data-blom-secret-bits': String(s.blomSecretBits), 'data-blom-at-key-bits': String(s.blomSecretBitsAtKeyLength) },
      h('caption', {}, `Equal slots, in bits and bytes: ${s.m} slots, pool of ${s.P.toLocaleString('en-US')} keys, F_p with p = 2^31 − 1, pool keys assumed ${s.keyBits} bits`),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, ''), h('th', { scope: 'col' }, 'Random rings'), h('th', { scope: 'col' }, 'Blom'))),
      h('tbody', {}, ...rows.map(([key, label, eg, blom]) => h('tr', { 'data-row': key }, h('th', { scope: 'row' }, label), h('td', {}, eg), h('td', {}, blom)))),
    ),
  );
}

const N = 100;
const DEPLOYMENTS = 20;
const P_FIELD = '2147483647';
const BUDGET_MS = 90_000;
const NS = 'http://www.w3.org/2000/svg';

/** Capture counts: every 5 up to n − 2, plus λ and λ + 1 themselves. */
export function xsFor(m: number): number[] {
  const xs = new Set<number>([m - 1, m]);
  for (let x = 0; x <= N - 2; x += 5) xs.add(x);
  return [...xs].filter((x) => x <= N - 2).sort((a, b) => a - b);
}

function svgEl(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

function chart(r: TradeoffResult): SVGSVGElement {
  const W = 640;
  const H = 320;
  const L = 52;
  const R = 24;
  const T = 16;
  const B = 44;
  const sx = (x: number) => L + (x / N) * (W - L - R);
  const sy = (y: number) => T + (1 - y) * (H - T - B);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', id: 'to-chart', role: 'img', 'aria-label': `Fraction of links between uncaptured nodes exposed, against nodes captured, for an Eschenauer–Gligor ring and a Blom column of ${r.m} slots each. The table below gives every value.` }) as SVGSVGElement;
  const axis = svgEl('g', { class: 'axis' });
  for (const y of [0, 0.25, 0.5, 0.75, 1]) {
    axis.append(svgEl('line', { x1: L, x2: W - R, y1: sy(y), y2: sy(y), class: 'grid' }));
    axis.append(svgEl('text', { x: L - 6, y: sy(y) + 4, 'text-anchor': 'end' }, `${y * 100}%`));
  }
  for (let x = 0; x <= N; x += 20) axis.append(svgEl('text', { x: sx(x), y: H - B + 18, 'text-anchor': 'middle' }, String(x)));
  axis.append(svgEl('line', { x1: L, x2: W - R, y1: sy(0), y2: sy(0), class: 'baseline' }));
  axis.append(svgEl('text', { x: (L + W - R) / 2, y: H - 6, 'text-anchor': 'middle' }, 'nodes captured'));
  svg.append(axis);
  const pts = r.points;
  // EG formula (thin dashed), EG measured (solid with interval whiskers and round markers), Blom (solid, square markers).
  const line = (f: (q: TradeoffPoint) => number, cls: string) => svgEl('polyline', { points: pts.map((q) => `${sx(q.x)},${sy(f(q))}`).join(' '), class: cls, fill: 'none' });
  svg.append(line((q) => q.egFormula, 'series-eg-formula'));
  svg.append(line((q) => q.egMean, 'series-eg'));
  svg.append(line((q) => (q.blomLinks ? q.blomExposed / q.blomLinks : 0), 'series-blom'));
  const marks = svgEl('g', {});
  for (const q of pts) {
    const g = svgEl('g', { class: 'mark-eg' });
    g.append(svgEl('line', { x1: sx(q.x), x2: sx(q.x), y1: sy(q.egLo), y2: sy(q.egHi), class: 'whisker' }));
    g.append(svgEl('circle', { cx: sx(q.x), cy: sy(q.egMean), r: 4 }));
    g.append(svgEl('title', {}, `${q.x} captured — random rings: ${pct(q.egMean)} (95% interval ${pct(q.egLo)} to ${pct(q.egHi)}); formula ${pct(q.egFormula)}`));
    marks.append(g);
    const b = q.blomLinks ? q.blomExposed / q.blomLinks : 0;
    const s = svgEl('g', { class: 'mark-blom' });
    s.append(svgEl('rect', { x: sx(q.x) - 4, y: sy(b) - 4, width: 8, height: 8 }));
    s.append(svgEl('title', {}, `${q.x} captured — Blom: ${q.blomExposed} of ${q.blomLinks} links exposed`));
    marks.append(s);
  }
  svg.append(marks);
  // Direct labels where the two curves are furthest apart, so they never collide.
  const blomOf = (q: TradeoffPoint) => (q.blomLinks ? q.blomExposed / q.blomLinks : 0);
  const at = pts.reduce((best, q) => (Math.abs(q.egMean - blomOf(q)) > Math.abs(best.egMean - blomOf(best)) ? q : best), pts[0]);
  if (at) {
    svg.append(svgEl('text', { x: sx(at.x) + 6, y: sy(at.egMean) - 10, class: 'direct-label' }, 'random rings'));
    svg.append(svgEl('text', { x: sx(at.x) + 6, y: Math.max(12, sy(blomOf(at)) - 10), class: 'direct-label' }, 'Blom'));
  }
  return svg;
}

export function renderTradeoffPanel(root: HTMLElement): void {
  const m = select('to-m', [20, 50, 75].map((x) => [String(x), `${x} slots per node`]), '50');
  const P = select('to-P', [1000, 10_000].map((x) => [String(x), `pool of ${x.toLocaleString('en-US')} keys`]), '10000');
  const run = h('button', { type: 'button', class: 'btn btn-primary', id: 'to-run' }, 'Run both schemes');
  const stop = h('button', { type: 'button', class: 'btn btn-ghost', id: 'to-stop', disabled: true }, 'Stop');
  const out = h('div', { id: 'to-out', role: 'status', 'aria-live': 'polite' });
  const info = h('p', { class: 'help', id: 'to-info' });
  const storage = h('div', { id: 'to-storage-box' });
  let handle: RunHandle | null = null;

  function describe(): void {
    const mm = Number(m.value);
    const sp = shareProbability(Number(P.value), mm);
    storage.replaceChildren(storageTable(storageCompare(mm, Number(P.value), BigInt(P_FIELD), KEY_BITS)));
    info.textContent = `Random rings of ${mm} keys from ${Number(P.value).toLocaleString('en-US')} (two rings share a key with probability ${sp.reason === 'pigeonhole' ? '1' : pct(sp.p)}) against Blom with λ = ${mm - 1} over F_p, p = 2^31 − 1 (${mm} numbers per node). ${N} nodes; every pair is a potential link.`;
    if (out.childElementCount) out.replaceChildren(h('p', { class: 'callout callout-caveat evidence-retired' }, 'The settings changed, so the run shown before was retired. Press Run both schemes.'));
  }

  function finish(): void {
    handle = null;
    stop.setAttribute('disabled', '');
    run.removeAttribute('disabled');
    out.removeAttribute('aria-busy');
  }

  run.addEventListener('click', () => {
    const mm = Number(m.value);
    handle?.stop();
    run.setAttribute('disabled', '');
    stop.removeAttribute('disabled');
    out.setAttribute('aria-busy', 'true');
    out.replaceChildren(h('p', { class: 'help' }, `Deploying ${DEPLOYMENTS} random-ring networks and one Blom network of ${N} nodes, then capturing nodes, in a background worker…`));
    handle = runInWorker<TradeoffResult>(
      { type: 'tradeoff', n: N, m: mm, P: Number(P.value), p: P_FIELD, deployments: DEPLOYMENTS, xs: xsFor(mm), budgetMs: BUDGET_MS },
      (r, ms) => {
        finish();
        if (!r.completed) {
          out.replaceChildren(verdict('fail', `NOT FINISHED WITHIN THE BUDGET — the run stopped after ${Math.round(ms / 1000)} s. No curve is drawn for an unfinished run.`));
          out.querySelector('.verdict')?.setAttribute('data-verdict', 'budget');
          return;
        }
        const firstBlom = r.points.find((q) => q.blomExposed > 0);
        const lam = mm - 1;
        const cliff = r.points.every((q) => (q.x <= lam ? q.blomExposed === 0 : q.blomExposed === q.blomLinks));
        out.replaceChildren(
          verdict(cliff ? 'pass' : 'fail', cliff
            ? `RUN COMPLETE — Blom exposed no link up to ${lam} captures and every link from ${firstBlom?.x ?? lam + 1} on; random rings exposed a growing fraction from the first capture.`
            : 'RUN COMPLETE — but Blom did not show its threshold here: check the table.'),
          h('figure', { class: 'chart-box' },
            chart(r),
            h('figcaption', {},
              h('ul', { class: 'graph-legend', role: 'list', 'aria-label': 'Legend' },
                h('li', {}, h('span', { class: 'swatch swatch-eg', 'aria-hidden': 'true' }), 'Random rings (Eschenauer–Gligor): mean over 20 deployments, round markers, 95% interval as whiskers'),
                h('li', {}, h('span', { class: 'swatch swatch-eg-formula', 'aria-hidden': 'true' }), 'Random rings: the approximation 1 − (1 − m/P)^x, dashed'),
                h('li', {}, h('span', { class: 'swatch swatch-blom', 'aria-hidden': 'true' }), 'Blom: one network, square markers'),
              ),
            ),
          ),
          h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Every point of the chart', tabindex: '0' },
            h('table', { class: 'compare-table', id: 'to-table' },
              h('caption', { class: 'sr-caption' }, 'For each number of captured nodes: the random-ring exposure with its interval and formula, and Blom’s exposed links'),
              h('thead', {}, h('tr', {}, ...['Captured x', 'Random rings, measured (95% interval)', 'Formula', 'Blom: links exposed'].map((c) => h('th', { scope: 'col' }, c)))),
              h('tbody', {}, ...r.points.map((q) => h('tr', { 'data-x': String(q.x), 'data-blom-exposed': String(q.blomExposed), 'data-blom-links': String(q.blomLinks) },
                h('th', { scope: 'row', class: 'num' }, String(q.x)),
                h('td', { class: 'num' }, `${pct(q.egMean)} (${pct(q.egLo)} to ${pct(q.egHi)})`),
                h('td', { class: 'num' }, pct(q.egFormula)),
                h('td', { class: 'num' }, `${q.blomExposed} of ${q.blomLinks}${q.blomExposed === q.blomLinks && q.blomLinks ? ' — all' : ''}`),
              ))),
            ),
          ),
          rawData('to-raw', 'The trade-off run as data', r),
        );
        out.querySelector('.verdict')?.setAttribute('data-verdict', cliff ? 'tradeoff-cliff' : 'tradeoff-no-cliff');
      },
      (message) => {
        finish();
        out.replaceChildren(verdict('fail', `THE RUN FAILED — ${message}`));
      },
    );
  });
  stop.addEventListener('click', () => {
    handle?.stop();
    finish();
    out.replaceChildren(verdict('fail', 'STOPPED — the run was stopped before it finished. No curve is drawn.'));
  });
  m.addEventListener('change', describe);
  P.addEventListener('change', describe);

  root.replaceChildren(
    panelIntro(
      'The trade-off, at equal memory',
      'Give each node the same number of memory slots and compare. Random rings start leaking with the first captured node, a little at a time. Blom’s scheme leaks nothing at all — until the capture after its threshold, when it leaks everything.',
      'Which is better depends on the attacker. Against someone who captures a handful of nodes, Blom is perfect; against someone who can gather more than λ, random rings lose less. Every point below is a real run: rings drawn, nodes captured, links checked key by key, and Blom’s matrix solved or proved hidden.',
    ),
    h('div', { class: 'controls' }, control('to-m', 'Memory per node', selectWrap(m)), control('to-P', 'Random-ring pool', selectWrap(P))),
    info,
    storage,
    Object.assign(note('caveat', h('strong', {}, 'Equal slots are not equal memory. '), `The comparison gives both schemes the same number of secret values. In bytes they differ: here a Blom slot is a 31-bit field element and a ring slot a ${KEY_BITS}-bit key (an assumed length; Eschenauer and Gligor size their own memory example with 64-bit keys). Blom’s link keys are then 31 bits, which is a teaching size, not a secure one; matching ${KEY_BITS}-bit keys needs a field of at least ${KEY_BITS} bits and the same bytes per slot. Rings also store and broadcast key identifiers. Equal counts do not mean equal energy, computation or assurance either.`), { id: 'to-storage-note' }),
    h('div', { class: 'action-row' }, run, stop),
    out,
    note('info', `Memory is counted in slots: a ring key or a Blom field element each take one (the table above gives bytes). Random-ring points are means over ${DEPLOYMENTS} independent deployments with a Student-t interval across them; Blom is one network, because its outcome is fixed by the count of captured nodes.`),
    Object.assign(note('info', h('strong', {}, 'Assumptions behind the ring curve. '), `Link key: the shared key with the smallest identifier — another rule (hashing all shared keys, say) gives a different curve. Capture: nodes are picked up uniformly at random, independently of which links exist; an attacker who chooses nodes is not modelled. Measured points are observed links in ${DEPLOYMENTS} deployments of ${N} nodes where every pair is a potential link; links in one deployment share rings and are not independent, so the interval is taken across deployments. The dashed formula is the chance that one fixed pool key lies in some captured ring; it treats links as independent and is an estimate, not the measurement.`), { id: 'to-assumptions' }),
    threatModel({
      attacker: 'Captures x nodes chosen at random and reads their memory.',
      access: 'Captured memory and public identifiers.',
      trusted: 'Uncaptured nodes.',
      success: 'Reading links between uncaptured nodes.',
      notShown: 'Nodes chosen by the attacker rather than at random, q-composite and multiple-space variants, and costs other than memory.',
    }),
  );
  describe();
}
