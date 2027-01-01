import { exposure } from '../eg/network';
import { captureApprox, largestPoolFor, shareProbability } from '../eg/pool';
import { DEFAULT_RANDOM, randomInt, wilson } from '../rng';
import type { CpsResult } from '../stats/experiments';
import { evidenceRetired, h, note, panelIntro, pct, rawData, threatModel, verdict } from './dom';
import { graphLegend, graphSvg } from './graph';
import { runInWorker, type RunHandle } from './runner';
import { network, networkVersion, onNetworkChange } from './store';

const CPS_M = 200;
const CPS_P = 0.33;
const CPS_X = 50;
const CPS_TRIALS = 10_000;
const BUDGET_MS = 30_000;

export function renderCapturePanel(root: HTMLElement): void {
  const captured = new Set<number>();
  const buttons = h('div', { class: 'node-buttons', id: 'cp-nodes', role: 'group', 'aria-label': 'Capture nodes' });
  const more = h('button', { type: 'button', class: 'btn', id: 'cp-random' }, 'Capture 3 more at random');
  const release = h('button', { type: 'button', class: 'btn btn-ghost', id: 'cp-release' }, 'Release all');
  const out = h('div', { id: 'cp-out', 'aria-live': 'polite' });
  const retired = h('div', { id: 'cp-retired' });
  let seen = networkVersion();

  function buildButtons(): void {
    const net = network();
    buttons.replaceChildren(
      ...net.nodes.map((nd) => {
        const b = h('button', { type: 'button', class: 'node-btn', id: `cp-node-${nd.id}`, 'data-node': String(nd.id), 'aria-pressed': String(captured.has(nd.id)), 'aria-label': `Capture node ${nd.id}` }, String(nd.id));
        b.addEventListener('click', () => {
          if (captured.has(nd.id)) captured.delete(nd.id);
          else captured.add(nd.id);
          render();
        });
        return b;
      }),
    );
  }

  function render(): void {
    const net = network();
    for (const b of buttons.querySelectorAll<HTMLButtonElement>('.node-btn')) {
      const id = Number(b.dataset.node);
      b.setAttribute('aria-pressed', String(captured.has(id)));
      b.textContent = String(id);
      if (captured.has(id)) b.append(h('span', { class: 'node-btn-mark', 'aria-hidden': 'true' }, ' ✕'));
    }
    const e = exposure(net, captured);
    const x = captured.size;
    const approx = captureApprox(net.P, net.k, x);
    const frac = e.links ? e.exposed / e.links : 0;
    const exposedSet = new Set(e.exposedPairs.map(([a, b]) => `${a}-${b}`));
    out.replaceChildren(
      h('figure', { class: 'graph-figure' },
        graphSvg(net, { id: 'cp-graph', captured, exposed: exposedSet, label: `The network with ${x} nodes captured: ${e.exposed} of ${e.links} links between uncaptured nodes exposed.` }),
        h('figcaption', {}, graphLegend(true)),
      ),
      h('dl', { class: 'msg-fields', id: 'cp-stats' },
        h('dt', {}, 'Nodes captured (x)'), h('dd', { 'data-field': 'x' }, String(x)),
        h('dt', {}, 'Distinct pool keys they held'), h('dd', { 'data-field': 'keys' }, `${e.capturedKeys} of ${net.P}`),
        h('dt', {}, 'Links between two uncaptured nodes'), h('dd', { 'data-field': 'links' }, String(e.links)),
        h('dt', {}, 'Of those, exposed — observed in this network, checked key by key'), h('dd', { 'data-field': 'exposed' }, `${e.exposed} (${pct(frac)})`),
        h('dt', {}, 'Approximation 1 − (1 − k/P)^x'), h('dd', { 'data-field': 'approx' }, `${pct(approx)} — the chance that one given pool key is in some captured ring`),
      ),
      x === 0
        ? h('p', { class: 'help' }, 'Press a node above — or capture three at random — to pick it up and read its ring.')
        : e.exposed > 0
          ? verdict('alarm', `EXPOSED — ${e.exposed} of ${e.links} links between nodes you did not capture use a key from a captured ring. Every other node is intact, but its links are not.`)
          : verdict('pass', `NONE EXPOSED — no link between two uncaptured nodes uses a key held by the ${x} captured node${x === 1 ? '' : 's'}.`),
      e.exposed > 0
        ? h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'The exposed links', tabindex: '0' },
            h('table', { class: 'compare-table', id: 'cp-exposed' },
              h('caption', { class: 'sr-caption' }, 'Each exposed link, its link key and a captured node that held it'),
              h('thead', {}, h('tr', {}, ...['Link', 'Link key', 'Held by captured node'].map((c) => h('th', { scope: 'col' }, c)))),
              h('tbody', {}, ...e.exposedPairs.map(([a, b]) => {
                const lk = net.pairs.find((pr) => pr.a === a && pr.b === b)!.linkKey!;
                const holder = [...captured].find((id) => net.nodes[id].ring.includes(lk));
                return h('tr', { 'data-pair': `${a}-${b}` }, h('th', { scope: 'row' }, `${a} – ${b}`), h('td', { class: 'num' }, String(lk)), h('td', { class: 'num' }, String(holder)));
              })),
            ),
          )
        : '',
      rawData('cp-raw', 'The capture as data: rings, link keys, captured nodes, exposed links', { P: net.P, k: net.k, captured: [...captured].sort((a, b) => a - b), rings: net.nodes.map((nd) => nd.ring), pairs: net.pairs.map((pr) => ({ a: pr.a, b: pr.b, linkKey: pr.linkKey })), links: e.links, exposed: e.exposed, exposedPairs: e.exposedPairs }),
    );
    const v = out.querySelector('.verdict');
    if (v) v.setAttribute('data-verdict', e.exposed > 0 ? 'exposed' : 'none-exposed');
  }

  function sync(): void {
    if (seen === networkVersion()) return;
    seen = networkVersion();
    captured.clear();
    retired.replaceChildren(evidenceRetired('Exhibit 02 deployed a new network, so the captures made here on the old one were retired. This is the new network, with nothing captured.'));
    buildButtons();
    render();
  }
  onNetworkChange(sync);

  more.addEventListener('click', () => {
    const net = network();
    const free = net.nodes.map((nd) => nd.id).filter((id) => !captured.has(id));
    for (let i = 0; i < 3 && free.length; i++) captured.add(free.splice(randomInt(free.length, DEFAULT_RANDOM), 1)[0]);
    retired.replaceChildren();
    render();
  });
  release.addEventListener('click', () => {
    captured.clear();
    retired.replaceChildren();
    render();
  });

  // Chan–Perrig–Song Figure 2a: their caption gives m = 200 and p = 0.33; |S| follows.
  const S = largestPoolFor(CPS_M, CPS_P);
  const cpsFormula = captureApprox(S, CPS_M, CPS_X);
  const cpsRun = h('button', { type: 'button', class: 'btn', id: 'cps-run' }, `Run it: ${CPS_X} captured rings, ${CPS_TRIALS.toLocaleString('en-US')} fresh pairs`);
  const cpsOut = h('div', { id: 'cps-out', role: 'status', 'aria-live': 'polite' });
  let handle: RunHandle | null = null;
  cpsRun.addEventListener('click', () => {
    handle?.stop();
    cpsRun.setAttribute('disabled', '');
    cpsOut.setAttribute('aria-busy', 'true');
    cpsOut.replaceChildren(h('p', { class: 'help' }, 'Drawing the captured rings and fresh pairs in a background worker…'));
    handle = runInWorker<CpsResult>(
      { type: 'cps', m: CPS_M, S, x: CPS_X, trials: CPS_TRIALS, budgetMs: BUDGET_MS },
      (r) => {
        handle = null;
        cpsRun.removeAttribute('disabled');
        cpsOut.removeAttribute('aria-busy');
        if (!r.completed) {
          cpsOut.replaceChildren(verdict('fail', `NOT FINISHED WITHIN THE BUDGET — ${r.trials} of ${CPS_TRIALS} pairs drawn. No rate is reported for an unfinished run.`));
          return;
        }
        const ci = wilson(r.exposed, r.links);
        cpsOut.replaceChildren(
          h('dl', { class: 'msg-fields', id: 'cps-measured' },
            h('dt', {}, 'Fresh pairs drawn'), h('dd', {}, String(r.trials)),
            h('dt', {}, 'Pairs with a link (N)'), h('dd', { 'data-field': 'links' }, String(r.links)),
            h('dt', {}, 'Links exposed'), h('dd', { 'data-field': 'exposed' }, String(r.exposed)),
            h('dt', {}, 'Measured'), h('dd', { 'data-field': 'rate' }, `${pct(r.exposed / r.links, 2)}, 95% Wilson interval ${pct(ci.lo, 2)} to ${pct(ci.hi, 2)}`),
          ),
          rawData('cps-raw', 'The run as data', r),
        );
      },
      (message) => {
        handle = null;
        cpsRun.removeAttribute('disabled');
        cpsOut.removeAttribute('aria-busy');
        cpsOut.replaceChildren(verdict('fail', `THE RUN FAILED — ${message}`));
      },
    );
  });

  root.replaceChildren(
    panelIntro(
      'Node capture: one ring, many links',
      'Pick up a node and read its memory: you now hold its whole ring. Every link elsewhere in the network whose key happens to be in that ring is yours too — even though you never touched either end. Press nodes to capture them; the page checks every remaining link against the captured keys.',
      'Links that touch a captured node are not counted: the attacker holds that node anyway. What matters, as Chan, Perrig and Song (2003) put it, is the fraction of links between UNCAPTURED nodes that the captured keys decrypt.',
    ),
    retired,
    buttons,
    h('div', { class: 'action-row' }, more, release),
    out,
    h('h3', {}, 'Chan, Perrig and Song’s Figure 2a, re-derived: an independent-pair estimate'),
    h('p', {}, `Their figure plots this fraction for rings of m = ${CPS_M} keys with connection probability p = ${CPS_P}; the text reads 9.52% for the basic scheme after 50 captures. The caption does not give the pool size, so the page finds the largest pool with p ≥ ${CPS_P}: `,
      h('strong', { id: 'cps-S' }, `|S| = ${S.toLocaleString('en-US')}`), ` (p = ${shareProbability(S, CPS_M).p.toFixed(6)}). Then 1 − (1 − ${CPS_M}/|S|)^${CPS_X} = `,
      h('strong', { id: 'cps-formula', 'data-verdict': 'cps-formula' }, `${(cpsFormula * 100).toFixed(2)}%`), '.'),
    h('div', { class: 'action-row' }, cpsRun),
    cpsOut,
    Object.assign(note('info', 'Two kinds of number here. Above: links observed in the one deployed network, where pairs share rings and are not independent. This run: fresh, independent pairs of uncaptured rings against one set of captured rings, the setting of the formula. The formula is exact for one given key: each captured ring holds it with probability exactly k/P. It approximates the fraction of links because links are not independent and the link key is the smallest shared one (the lab’s convention); captured rings are drawn independently of the links, as random capture implies.'), { id: 'cp-kinds' }),
    threatModel({
      attacker: 'Picks up x nodes and reads every key in their rings.',
      access: 'The captured rings; the key identifiers every node broadcast in the clear, so it knows which key protects which link.',
      trusted: 'Nodes that were not captured.',
      success: 'Reading a link between two nodes it did not capture.',
      notShown: 'Revocation of captured keys, path keys and q-composite keys (which change this curve), and attacks on routing.',
    }),
  );
  buildButtons();
  render();
}
