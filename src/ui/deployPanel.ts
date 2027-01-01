import { componentSizes, deploy, type Network } from '../eg/network';
import { shareProbability } from '../eg/pool';
import { DEFAULT_RANDOM, wilson } from '../rng';
import type { SharingResult } from '../stats/experiments';
import { control, evidenceRetired, h, note, numberInput, panelIntro, pct, rawData, readNumber, select, selectWrap, threatModel, verdict } from './dom';
import { graphLegend, graphSvg } from './graph';
import { runInWorker, type RunHandle } from './runner';
import { DEFAULT_DEPLOY, network, setNetwork } from './store';

const TRIALS = 2000;
const BUDGET_MS = 30_000;

export function renderDeployPanel(root: HTMLElement): void {
  const n = select('dp-n', [20, 40, 60].map((x) => [String(x), `${x} nodes`]), String(DEFAULT_DEPLOY.n));
  const range = select('dp-range', [0.2, 0.25, 0.3, 0.35].map((x) => [String(x), `${x} of the field’s width`]), String(DEFAULT_DEPLOY.range));
  const P = numberInput('dp-P', String(DEFAULT_DEPLOY.P), 8);
  const k = numberInput('dp-k', String(DEFAULT_DEPLOY.k), 6);
  const run = h('button', { type: 'button', class: 'btn btn-primary', id: 'dp-run' }, 'Deploy a new network');
  const formula = h('div', { id: 'dp-formula', 'aria-live': 'polite' });
  const out = h('div', { id: 'dp-out', 'aria-live': 'polite' });
  const measure = h('button', { type: 'button', class: 'btn', id: 'dp-measure' }, `Measure: ${TRIALS.toLocaleString('en-US')} independent pairs of fresh rings`);
  const stop = h('button', { type: 'button', class: 'btn btn-ghost', id: 'dp-stop', disabled: true }, 'Stop');
  const mOut = h('div', { id: 'dp-measure-out', role: 'status', 'aria-live': 'polite' });
  let handle: RunHandle | null = null;
  let shown = '';

  function params(): { P: number; k: number } | null {
    const pv = readNumber(P, 1, 1_000_000, true);
    const kv = readNumber(k, 1, 1_000_000, true);
    if (pv === null || kv === null) {
      formula.replaceChildren(verdict('fail', 'REFUSED — P and k must be whole numbers from 1 to 1,000,000.'));
      formula.querySelector('.verdict')?.setAttribute('data-verdict', 'refused-input');
      return null;
    }
    try {
      const sp = shareProbability(pv, kv);
      formula.replaceChildren(
        h('p', { class: 'formula-line', id: 'dp-p', 'data-p': String(sp.p), 'data-reason': sp.reason },
          'Formula: p = 1 − C(P − k, k) / C(P, k) = ',
          h('strong', {}, sp.reason === 'pigeonhole' ? '1 exactly' : sp.p.toFixed(6)),
          sp.reason === 'pigeonhole' ? ` — pigeonhole: 2k = ${2 * kv} is more than P = ${pv}, so any two rings of ${kv} keys must overlap.` : ` (${pct(sp.p)}) for P = ${pv.toLocaleString('en-US')}, k = ${kv}.`,
        ),
      );
      return { P: pv, k: kv };
    } catch (error) {
      formula.replaceChildren(verdict('fail', `REFUSED — ${(error as Error).message}`));
      formula.querySelector('.verdict')?.setAttribute('data-verdict', 'refused-ring');
      return null;
    }
  }

  function show(net: Network): void {
    const secure = net.pairs.filter((pr) => pr.linkKey !== null);
    const comps = componentSizes(net.n, secure);
    const sp = shareProbability(net.P, net.k);
    const frac = net.pairs.length ? secure.length / net.pairs.length : 0;
    shown = `${net.P}/${net.k}`;
    out.replaceChildren(
      h('figure', { class: 'graph-figure' },
        graphSvg(net, { id: 'dp-graph', label: `A deployed network of ${net.n} nodes: ${net.pairs.length} neighbour pairs in radio range, ${secure.length} of them share a key.` }),
        h('figcaption', {}, graphLegend(false)),
      ),
      h('dl', { class: 'msg-fields', id: 'dp-stats' },
        h('dt', {}, 'Neighbour pairs (in range)'), h('dd', { 'data-field': 'pairs' }, String(net.pairs.length)),
        h('dt', {}, 'Secure-link fraction of radio neighbours, observed here'), h('dd', { 'data-field': 'secure' }, `${secure.length} (${pct(frac)} of neighbour pairs)`),
        h('dt', {}, 'Probability two rings share any key (formula)'), h('dd', { 'data-field': 'formula' }, sp.reason === 'pigeonhole' ? '1 (pigeonhole)' : pct(sp.p)),
        h('dt', {}, 'Connectivity: largest group joined by secure links'), h('dd', { 'data-field': 'component' }, `${comps[0]} of ${net.n} nodes`),
      ),
      verdict('pass', `DEPLOYED — ${secure.length} of ${net.pairs.length} neighbour pairs found a shared key in their rings (${pct(frac)} here; ${pct(sp.p)} by the formula).`),
      note('info', 'These pairs are not independent — one node’s ring takes part in several of them — so this one deployment is an observation, not a measurement. The button below measures the rate on independent pairs, with an interval.'),
      Object.assign(note('info', h('strong', {}, 'Three different quantities. '), 'The probability that two rings share any key is a property of two freshly drawn rings: the formula, and the independent-pair measurement below. The secure-link fraction is what this one deployment’s radio neighbours got. Connectivity asks whether those secure links join the nodes into one network. A high sharing probability does not guarantee a connected network, and a connected network can still leave many neighbour pairs without a direct key.'), { id: 'dp-quantities' }),
      h('details', { class: 'disclosure' }, h('summary', {}, 'The neighbour pairs as a table'),
        h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Every neighbour pair and its link key', tabindex: '0' },
          h('table', { class: 'compare-table', id: 'dp-table' },
            h('caption', { class: 'sr-caption' }, 'Every neighbour pair, the keys its rings share and its link key'),
            h('thead', {}, h('tr', {}, ...['Pair', 'Shared keys', 'Link key (smallest shared)'].map((c) => h('th', { scope: 'col' }, c)))),
            h('tbody', {}, ...net.pairs.map((pr) => h('tr', { 'data-pair': `${pr.a}-${pr.b}` }, h('th', { scope: 'row' }, `${pr.a} – ${pr.b}`), h('td', { class: 'num' }, pr.shared.length ? pr.shared.join(', ') : 'none'), h('td', { class: 'num' }, pr.linkKey === null ? '— (no link)' : String(pr.linkKey))))),
          ),
        ),
      ),
      rawData('dp-raw', 'The deployment as data: positions, rings and pairs', { n: net.n, P: net.P, k: net.k, range: net.range, nodes: net.nodes, pairs: net.pairs }),
    );
    out.querySelector('.verdict')?.setAttribute('data-verdict', 'deployed');
  }

  function redeploy(): void {
    const pk = params();
    if (!pk) {
      out.replaceChildren();
      return;
    }
    const net = deploy({ n: Number(n.value), P: pk.P, k: pk.k, range: Number(range.value) }, DEFAULT_RANDOM);
    setNetwork(net);
    show(net);
    retireMeasure();
  }

  function retireMeasure(): void {
    handle?.stop();
    handle = null;
    stop.setAttribute('disabled', '');
    measure.removeAttribute('disabled');
    if (mOut.childElementCount) mOut.replaceChildren(evidenceRetired('The measurement below belonged to other values of P or k and was retired. Press Measure to run it again.'));
  }

  function startMeasure(): void {
    const pk = params();
    if (!pk) return;
    handle?.stop();
    measure.setAttribute('disabled', '');
    stop.removeAttribute('disabled');
    mOut.replaceChildren(h('p', { class: 'help' }, `Drawing ${TRIALS.toLocaleString('en-US')} pairs of fresh rings in a background worker…`));
    mOut.setAttribute('aria-busy', 'true');
    handle = runInWorker<SharingResult>(
      { type: 'sharing', P: pk.P, k: pk.k, trials: TRIALS, budgetMs: BUDGET_MS },
      (r) => {
        handle = null;
        mOut.removeAttribute('aria-busy');
        stop.setAttribute('disabled', '');
        measure.removeAttribute('disabled');
        if (!r.completed) {
          mOut.replaceChildren(verdict('fail', `NOT FINISHED WITHIN THE BUDGET — ${r.trials} of ${TRIALS} pairs drawn in ${BUDGET_MS / 1000} s. No rate is reported for an unfinished run.`));
          mOut.querySelector('.verdict')?.setAttribute('data-verdict', 'budget');
          return;
        }
        const ci = wilson(r.shared, r.trials);
        const sp = shareProbability(r.P, r.k);
        mOut.replaceChildren(
          h('dl', { class: 'msg-fields', id: 'dp-measured' },
            h('dt', {}, 'Pairs of rings drawn (N)'), h('dd', { 'data-field': 'trials' }, String(r.trials)),
            h('dt', {}, 'Pairs that shared a key'), h('dd', { 'data-field': 'shared' }, String(r.shared)),
            h('dt', {}, 'Measured rate'), h('dd', { 'data-field': 'rate' }, `${pct(r.shared / r.trials)}, 95% Wilson interval ${pct(ci.lo)} to ${pct(ci.hi)}`),
            h('dt', {}, 'Formula'), h('dd', { 'data-field': 'formula' }, `${pct(sp.p)} (P = ${r.P}, k = ${r.k})`),
          ),
          h('p', { class: 'help', 'data-verdict': 'measured' }, sp.p >= ci.lo && sp.p <= ci.hi ? 'The formula lies inside the interval of this run.' : 'The formula lies outside the interval of this run — which a correct experiment does about one time in twenty.'),
          rawData('dp-measure-raw', 'The measurement as data', r),
        );
      },
      (message) => {
        handle = null;
        mOut.removeAttribute('aria-busy');
        stop.setAttribute('disabled', '');
        measure.removeAttribute('disabled');
        mOut.replaceChildren(verdict('fail', `THE RUN FAILED — ${message}`));
      },
    );
  }

  run.addEventListener('click', redeploy);
  for (const input of [P, k]) input.addEventListener('change', () => {
    if (params() && shown !== `${P.value.trim()}/${k.value.trim()}`) retireMeasure();
  });
  measure.addEventListener('click', startMeasure);
  stop.addEventListener('click', () => {
    handle?.stop();
    handle = null;
    stop.setAttribute('disabled', '');
    measure.removeAttribute('disabled');
    mOut.removeAttribute('aria-busy');
    mOut.replaceChildren(verdict('fail', 'STOPPED — the run was stopped before it finished. No rate is reported.'));
  });

  root.replaceChildren(
    panelIntro(
      'Random key rings, and neighbours who find a shared key',
      'Eschenauer and Gligor (2002) load every node with a ring of k keys drawn at random from a large pool of P keys. After deployment each node broadcasts the identifiers — not the keys — of its ring; two neighbours whose rings share a key use it to protect their link. The lab uses the shared key with the smallest identifier.',
      'Nobody is guaranteed a partner. Two rings share a key with the probability below, and the network is usable when enough neighbours do. Change P and k and deploy again: every ring here is drawn without replacement with crypto.getRandomValues.',
    ),
    h('div', { class: 'controls' },
      control('dp-P', 'Pool size P (keys)', P), control('dp-k', 'Ring size k (keys in each node)', k),
      control('dp-n', 'Nodes', selectWrap(n)), control('dp-range', 'Radio range', selectWrap(range)),
      h('div', { class: 'action-row' }, run),
    ),
    formula,
    out,
    h('h3', {}, 'Measured against the formula'),
    h('div', { class: 'action-row' }, measure, stop),
    mOut,
    note('caveat', 'Not built here: path-key establishment (two neighbours without a shared key agreeing one through a chain of secure links), routing, revocation and q-composite keys. [Extension point: q-composite would require q shared keys and hash all of them.]'),
    threatModel({
      attacker: 'None yet: this exhibit is the honest deployment. Capture comes in exhibit 03.',
      access: 'Key identifiers are broadcast in the clear during shared-key discovery.',
      trusted: 'The authority that draws rings; the key pool, which never leaves it.',
      success: 'Two neighbours find a shared key.',
      notShown: 'Whether the whole network is connected (random-graph theory in the paper), and paths longer than one hop.',
    }),
  );
  params();
  show(network());
}
