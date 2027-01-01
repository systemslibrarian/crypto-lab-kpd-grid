import { captureApprox, shareProbability } from '../eg/pool';
import { control, h, note, panelIntro, pct, select, selectWrap, threatModel } from './dom';

const NS_ = [100, 1000, 10_000];
const P = 10_000;
const K = 75;
const fmt = (x: number) => x.toLocaleString('en-US');

export function renderWhyPanel(root: HTMLElement): void {
  const n = select('why-n', NS_.map((x) => [String(x), `${fmt(x)} nodes`]), '1000');
  const out = h('div', { id: 'why-out', 'aria-live': 'polite' });
  function render(): void {
    const nn = Number(n.value);
    const share = shareProbability(P, K).p;
    const one = captureApprox(P, K, 1);
    const rows: [string, string, string, string][] = [
      ['One key for the whole network', '1 key', 'Every node can talk to every neighbour.', 'Every link in the network.'],
      ['A different key for every pair', `${fmt(nn - 1)} keys`, 'Every pair shares exactly one key.', 'Only the captured node’s own links.'],
      [`Random key ring (Eschenauer–Gligor), ${K} keys from a pool of ${fmt(P)}`, `${K} keys`, `Two nodes share a key with probability ${pct(share)} (exhibit 02).`, `About ${pct(one, 2)} of the other links, by the approximation k/P; measured in exhibit 03.`],
      [`Blom’s scheme with threshold λ = ${K - 1}`, `${K} numbers`, 'Every pair can compute a key.', `None, until ${K} nodes are captured; then every link at once (exhibit 04).`],
    ];
    out.replaceChildren(
      h(
        'div',
        { class: 'table-wrap', role: 'region', 'aria-label': 'Four ways to load keys before deployment', tabindex: '0' },
        h(
          'table',
          { class: 'compare-table', id: 'why-table' },
          h('caption', { class: 'sr-caption' }, `Four ways to load keys into ${fmt(nn)} sensor nodes before deployment`),
          h('thead', {}, h('tr', {}, ...['Approach', 'Memory in each node', 'Who can talk', 'What one captured node gives away'].map((c) => h('th', { scope: 'col' }, c)))),
          h('tbody', {}, ...rows.map((r, i) => h('tr', { 'data-row': String(i) }, h('th', { scope: 'row' }, r[0]), h('td', { class: 'num' }, r[1]), h('td', {}, r[2]), h('td', {}, r[3])))),
        ),
      ),
      h('p', { class: 'help' }, `The memory and probability columns are computed for ${fmt(nn)} nodes; the last column is what the next exhibits measure on real key material.`),
    );
  }
  n.addEventListener('change', render);
  root.replaceChildren(
    panelIntro(
      'Why predistribute?',
      'A sensor network is hundreds or thousands of small battery-powered radios scattered over a field, a building or a battlefield. They need to talk to their neighbours privately. Eschenauer and Gligor (2002) judged typical public-key cryptosystems impractical for the nodes of their day, citing the energy a single 1024-bit RSA operation cost on a mid-range processor — and nobody knows before the nodes land which will end up next to which.',
      'So the keys are loaded before deployment. That is the whole problem this lab is about: what to load into each node, so that neighbours can find a shared key and an attacker who picks one up off the ground — capture, it is called — learns as little as possible about everyone else.',
    ),
    Object.assign(note('info', h('strong', {}, 'Then and now. '), 'Those papers are historical, resource-constrained designs. Two years after Eschenauer and Gligor, Gura and colleagues (CHES 2004) timed one 160-bit elliptic-curve point multiplication, the operation elliptic-curve key exchange is built from, at 0.81 s on an 8-bit Atmel ATmega128 running at 8 MHz, a processor used on sensor-network motes, with no cryptographic hardware. They concluded: “Public-key cryptography is viable on small devices without hardware acceleration.” Where a node can afford that computation, the messages and a way to authenticate public keys, an authenticated key exchange gives each link its own fresh key, so capturing one node no longer exposes links between other nodes, the effect this lab measures. Predistribution still fits where it cannot: the smallest devices, tight energy per message, or no certificate infrastructure in the field.'), { id: 'why-then-now' }),
    h('div', { class: 'controls' }, control('why-n', 'Network size', selectWrap(n))),
    out,
    threatModel({
      attacker: 'Someone who can pick up nodes and read their memory (no tamper resistance is assumed).',
      access: 'Everything a captured node stores, and everything sent in the clear, such as key identifiers.',
      trusted: 'The authority that loads keys before deployment, and nodes until they are captured.',
      success: 'Reading a link between two nodes the attacker did not capture.',
      notShown: 'Routing, path-key establishment beyond one hop, q-composite keys, and revocation: none are built here.',
    }),
  );
  render();
}
