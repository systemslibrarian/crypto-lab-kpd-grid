import { attack, verifyWitness, type AttackResult, type CapturedNode } from '../blom/attack';
import { allKeys, fromMatrix, isSymmetric, setupBlom, vandermonde, vandermondeDet, type BlomNetwork } from '../blom/blom';
import type { Mat } from '../field';
import { DEFAULT_RANDOM } from '../rng';
import { checkList, type CheckRow } from './checks';
import { control, evidenceRetired, h, note, numberInput, panelIntro, rawData, select, selectWrap, threatModel, verdict } from './dom';

const PRIMES = ['7', '257', '65537', '2147483647'];
const KAT_D: Mat = [[60n, 163n, 52n], [163n, 114n, 215n], [52n, 215n, 251n]];
const KAT_IDS = '5, 9, 17, 33, 40, 77';
const vec = (v: readonly bigint[]): string => `(${v.join(', ')})`;

export const NEGATIVE_CLAIM = (lambda: number): string =>
  `With ${lambda} node${lambda === 1 ? '' : 's'} captured, no other key is exposed — the scheme is perfect up to its threshold. One more capture and every key in the network is exposed at once.`;

function parseIds(text: string): bigint[] | null {
  const parts = text.split(',').map((t) => t.trim());
  if (!parts.every((t) => /^\d{1,12}$/.test(t))) return null;
  return parts.map(BigInt);
}

export function renderBlomPanel(root: HTMLElement): void {
  const p = select('bl-p', PRIMES.map((x) => [x, x === '2147483647' ? '2^31 − 1 = 2147483647' : x]), '257');
  const lam = numberInput('bl-lambda', '2', 4);
  const ids = numberInput('bl-ids', KAT_IDS, 28);
  ids.setAttribute('inputmode', 'text');
  const fresh = h('button', { type: 'button', class: 'btn btn-primary', id: 'bl-new' }, 'Draw a new secret matrix D');
  const kat = h('button', { type: 'button', class: 'btn', id: 'bl-kat' }, 'Use the worked example (p = 257, λ = 2)');
  const setup = h('div', { id: 'bl-setup', 'aria-live': 'polite' });
  const capBox = h('fieldset', { class: 'controls', id: 'bl-capture' });
  const out = h('div', { id: 'bl-out', 'aria-live': 'polite' });
  let net: BlomNetwork | null = null;
  let order: string[] = [];

  function refuse(message: string, key: string): void {
    net = null;
    order = [];
    setup.replaceChildren(verdict('fail', `REFUSED — ${message}`));
    setup.querySelector('.verdict')?.setAttribute('data-verdict', key);
    capBox.replaceChildren();
    out.replaceChildren();
  }

  function build(D?: Mat): void {
    const idList = parseIds(ids.value);
    const lambda = Number(lam.value.trim());
    if (!idList) return refuse('node identifiers must be whole numbers separated by commas.', 'refused-input');
    if (!/^\d{1,3}$/.test(lam.value.trim())) return refuse('λ must be a whole number.', 'refused-input');
    try {
      const params = { p: BigInt(p.value), lambda, ids: idList };
      net = D ? fromMatrix(params, D) : setupBlom(params, DEFAULT_RANDOM);
    } catch (error) {
      return refuse((error as Error).message, 'refused-params');
    }
    order = [];
    showSetup();
    showCapture();
    showAttack();
  }

  function showSetup(): void {
    if (!net) return;
    const n = net;
    const keys = allKeys(n);
    setup.replaceChildren(
      h('h3', {}, 'What each node stores'),
      h('p', { class: 'help' }, `The authority draws a secret symmetric ${n.lambda + 1} × ${n.lambda + 1} matrix D over F_${n.p} and loads node s with g(s) = D · v(s), where v(s) = (1, s, …, s^${n.lambda}) is public. That is ${n.lambda + 1} numbers per node, whatever the size of the network.`),
      h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'What each node stores', tabindex: '0' },
        h('table', { class: 'compare-table', id: 'bl-stored' },
          h('caption', { class: 'sr-caption' }, 'Each node’s identifier, its public column v(s) and the column g(s) it stores'),
          h('thead', {}, h('tr', {}, ...['Node s', 'Public v(s)', 'Stored g(s) = D·v(s)'].map((c) => h('th', { scope: 'col' }, c)))),
          h('tbody', {}, ...n.ids.map((s, i) => h('tr', { 'data-node': String(s) }, h('th', { scope: 'row' }, String(s)), h('td', {}, h('code', {}, vec(vandermonde(s, n.lambda, n.p)))), h('td', {}, h('code', {}, vec(n.stored[i])))))),
        ),
      ),
      h('h3', {}, 'Every pair computes its key — at both ends'),
      h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Each pair’s key computed at both ends', tabindex: '0' },
        h('table', { class: 'compare-table', id: 'bl-keys' },
          h('caption', { class: 'sr-caption' }, 'Each pair: the key the first node computes, the key the second computes, and whether they agree'),
          h('thead', {}, h('tr', {}, ...['Pair s – t', 'g(s) · v(t), computed by s', 'g(t) · v(s), computed by t', 'Same?'].map((c) => h('th', { scope: 'col' }, c)))),
          h('tbody', {}, ...keys.map((k) => h('tr', { 'data-pair': `${k.s}-${k.t}`, 'data-agree': String(k.bySource === k.byTarget) }, h('th', { scope: 'row' }, `${k.s} – ${k.t}`), h('td', { class: 'num' }, k.bySource), h('td', { class: 'num' }, k.byTarget), h('td', {}, k.bySource === k.byTarget ? '✓ same' : '✕ differ')))),
        ),
      ),
    );
  }

  function showCapture(): void {
    if (!net) return;
    capBox.replaceChildren(
      h('legend', {}, 'Capture nodes (in the order you tick them)'),
      h('div', { class: 'check-row' },
        ...net.ids.map((s) => {
          const box = h('input', { type: 'checkbox', id: `bl-cap-${s}`, 'data-node': String(s) }) as HTMLInputElement;
          box.addEventListener('change', () => {
            const id = String(s);
            order = box.checked ? [...order.filter((x) => x !== id), id] : order.filter((x) => x !== id);
            showAttack();
          });
          return h('label', { class: 'check-control', for: `bl-cap-${s}` }, box, ` node ${s}`);
        }),
      ),
    );
  }

  function witnessTable(r: Extract<AttackResult, { kind: 'undetermined' }>, n: BlomNetwork, capIds: bigint[], id: string): HTMLElement {
    return h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'A witness for every link between uncaptured nodes', tabindex: '0' },
      h('table', { class: 'compare-table', id },
        h('caption', { class: 'sr-caption' }, 'For each link between uncaptured nodes: the vector a with Δ = a aᵀ, the shift c, and whether the page verified it'),
        h('thead', {}, h('tr', {}, ...['Link t – u', 'a (Δ = a·aᵀ)', 'c = (a·v(t))(a·v(u))', 'Verified'].map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, ...r.witnesses.map((w) => {
          const ok = verifyWitness(w, n.p, n.lambda, capIds);
          return h('tr', { 'data-pair': `${w.t}-${w.u}`, 'data-verified': String(ok) }, h('th', { scope: 'row' }, `${w.t} – ${w.u}`), h('td', {}, h('code', {}, `(${w.a.join(', ')})`)), h('td', { class: 'num' }, w.c), h('td', {}, ok ? '✓ Δ·v(s) = 0 for every captured s, c ≠ 0' : '✕ not a witness'));
        })),
      ),
    );
  }

  function showAttack(): void {
    if (!net) return;
    const n = net;
    const capIds = order.map(BigInt);
    const captured: CapturedNode[] = capIds.map((s) => ({ id: s, stored: n.stored[n.ids.findIndex((x) => x === s)] }));
    const x = captured.length;
    const truth = new Map(allKeys(n).map((k) => [`${k.s}-${k.t}`, k]));
    if (x === 0) {
      out.replaceChildren(h('p', { class: 'help' }, `Tick nodes to capture them. With λ = ${n.lambda}, the attack reads at most what ${n.lambda} nodes stored and learns nothing; the ${n.lambda + 1}th node changes that.`));
      return;
    }
    // The attack sees only p, λ, the public identifiers and the captured columns (invariant 3).
    const r = attack({ p: n.p, lambda: n.lambda, ids: n.ids, captured });
    if (r.kind === 'undetermined') {
      const verified = r.witnesses.every((w) => verifyWitness(w, n.p, n.lambda, capIds));
      const ok = r.unresolved.length === 0 && verified;
      out.replaceChildren(
        ok
          ? verdict('pass', `THRESHOLD HOLDS — ${x} of λ = ${n.lambda} captured: 0 of ${r.witnesses.length} keys between uncaptured nodes exposed. For each one the page built a change to D that every captured node would store identically and that moves the key through all ${n.p} values.`)
          : verdict('fail', `A LINK WAS NOT SHOWN TO BE HIDDEN — ${r.unresolved.length} link${r.unresolved.length === 1 ? '' : 's'} without a witness.`),
        h('p', { class: 'help' }, 'Each row is a proof, not an estimate: D + τ·Δ stores exactly the same column at every captured node for every τ in F_p, and shifts the key by τ·c. Since D was drawn uniformly, the captured memory leaves the key uniform. The proof rests on three assumptions: distinct public identifiers (the page refuses duplicates), a secret D drawn uniformly from the symmetric matrices over F_p, and this capture model — the attacker learns the captured nodes’ stored columns and the public identifiers, and nothing else about D.'),
        witnessTable(r, n, capIds, 'bl-witness'),
        rawData('bl-raw', 'Blom: parameters, stored columns, the secret D, the captures and the attack as data', dataOf(n, r, null)),
      );
      out.querySelector('.verdict')?.setAttribute('data-verdict', ok ? 'threshold-holds' : 'witness-failed');
      return;
    }
    // λ + 1 or more captured: the fixture of the negative claim.
    const keys = allKeys(n);
    const atLambda = attack({ p: n.p, lambda: n.lambda, ids: n.ids, captured: captured.slice(0, n.lambda) });
    const heldAtLambda = atLambda.kind === 'undetermined' && atLambda.unresolved.length === 0 && atLambda.witnesses.every((w) => verifyWitness(w, n.p, n.lambda, capIds.slice(0, n.lambda)));
    const checks: CheckRow[] = [
      { key: 'symmetric', ok: isSymmetric(n.D), enforced: true, text: 'D is symmetric, so K(s, t) = K(t, s)' },
      { key: 'agree', ok: keys.every((k) => k.bySource === k.byTarget), enforced: true, text: `every one of the ${keys.length} pairs computes the same key at both ends` },
      { key: 'distinct-ids', ok: new Set(n.ids.map(String)).size === n.ids.length && n.ids.every((s) => s >= 0n && s < n.p), enforced: true, text: 'node identifiers are distinct elements of F_p' },
      { key: 'independent', ok: vandermondeDet(capIds.slice(0, n.lambda + 1), n.p) !== 0n, enforced: true, text: 'any λ + 1 columns v(s) are independent (the Vandermonde determinant is non-zero)' },
      { key: 'threshold', ok: heldAtLambda, enforced: true, text: `with the first λ = ${n.lambda} captures, every key between uncaptured nodes had a verified witness: 0 exposed` },
    ];
    const recovered = r.D.map((row) => row.map(BigInt));
    const matches = recovered.every((row, i) => row.every((v, j) => v === n.D[i][j]));
    const right = r.keys.filter((k) => truth.get(`${k.t}-${k.u}`)?.bySource === k.key).length;
    const all = checks.every((c) => c.ok && c.enforced);
    const broken = matches && right === r.keys.length;
    out.replaceChildren(
      all && broken
        ? verdict('alarm', `SECURE AT λ — AND TOTALLY BROKEN AT λ + 1. With ${n.lambda} captured nodes no other key was exposed; with ${x}, the captured columns gave D and all ${r.keys.length} keys between uncaptured nodes.`)
        : verdict('fail', 'A CHECK FAILED — this is not the fixture: the page’s own checks did not all pass.'),
      checkList('bl-checks', checks, 'The page’s checks on this network'),
      all && broken ? h('div', { class: 'negative-claim', 'data-claim': 'negative' }, h('p', { class: 'negative-claim-title' }, 'What Blom’s scheme does NOT give you: graceful degradation'), h('p', {}, NEGATIVE_CLAIM(n.lambda)), h('p', {}, 'Every check above passed. Nothing failed, nothing was forged: the threshold is the whole of the security, and it is a cliff.')) : '',
      h('h3', {}, `D solved from nodes ${r.used.join(', ')}`),
      h('p', { class: 'help' }, 'D · V = G, with V the public columns v(s) and G the stored columns g(s) of λ + 1 captured nodes. V is a Vandermonde matrix with distinct identifiers, so it is invertible, and D = G · V⁻¹.'),
      h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'The recovered D beside the secret D', tabindex: '0' },
        h('table', { class: 'compare-table', id: 'bl-recovered' },
          h('caption', { class: 'sr-caption' }, 'Each row of D as the attack recovered it, and as the authority drew it'),
          h('thead', {}, h('tr', {}, ...['Row', 'Recovered from captured memory', 'The authority’s secret', 'Same?'].map((c) => h('th', { scope: 'col' }, c)))),
          h('tbody', {}, ...recovered.map((row, i) => h('tr', { 'data-row': String(i) }, h('th', { scope: 'row' }, String(i)), h('td', {}, h('code', {}, vec(row))), h('td', {}, h('code', {}, vec(n.D[i]))), h('td', {}, row.every((v, j) => v === n.D[i][j]) ? '✓ same' : '✕ differ')))),
        ),
      ),
      h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Every key between uncaptured nodes, as the attack computed it', tabindex: '0' },
        h('table', { class: 'compare-table', id: 'bl-exposed' },
          h('caption', { class: 'sr-caption' }, 'Each link between uncaptured nodes: the key the attack computed, and the key the nodes use'),
          h('thead', {}, h('tr', {}, ...['Link t – u', 'Attack’s key', 'The nodes’ key', 'Exposed?'].map((c) => h('th', { scope: 'col' }, c)))),
          h('tbody', {}, ...r.keys.map((k) => {
            const real = truth.get(`${k.t}-${k.u}`)?.bySource;
            return h('tr', { 'data-pair': `${k.t}-${k.u}`, 'data-exposed': String(real === k.key) }, h('th', { scope: 'row' }, `${k.t} – ${k.u}`), h('td', { class: 'num' }, k.key), h('td', { class: 'num' }, real ?? ''), h('td', {}, real === k.key ? '⚠ exposed' : '✕ wrong'));
          })),
        ),
      ),
      rawData('bl-raw', 'Blom: parameters, stored columns, the secret D, the captures and the attack as data', dataOf(n, r, atLambda)),
    );
    out.querySelector('.verdict')?.setAttribute('data-verdict', all && broken ? 'secure-at-lambda-broken-at-lambda-plus-one' : 'check-failed');
  }

  function dataOf(n: BlomNetwork, r: AttackResult, atLambda: AttackResult | null): unknown {
    return {
      p: String(n.p),
      lambda: n.lambda,
      ids: n.ids.map(String),
      stored: n.stored.map((v) => v.map(String)),
      D: n.D.map((row) => row.map(String)),
      captureOrder: order,
      attack: r,
      attackAtLambda: atLambda,
    };
  }

  function retire(): void {
    out.replaceChildren(evidenceRetired('The parameters changed, so a new network was drawn and the captures on the old one were retired.'));
  }
  for (const c of [p, lam, ids]) c.addEventListener('change', () => {
    const had = order.length > 0;
    build();
    if (had && net) retire();
  });
  fresh.addEventListener('click', () => build());
  kat.addEventListener('click', () => {
    p.value = '257';
    lam.value = '2';
    ids.value = KAT_IDS;
    build(KAT_D);
  });

  root.replaceChildren(
    panelIntro(
      'Blom’s scheme: perfect up to a threshold',
      'Rolf Blom (1984) found a way for every pair of nodes to have its own key while each node stores only a few numbers. The authority keeps a secret symmetric matrix D; each node stores one column of it, mixed with its own public identifier. Two nodes combine what they stored with each other’s identifier and arrive at the same number.',
      'The price is a threshold λ. Capture up to λ nodes and you learn nothing about any other pair’s key — the page proves it link by link. Capture one more and the captured columns are enough to solve for D by linear algebra, and then every key in the network is yours.',
    ),
    h('div', { class: 'controls' },
      control('bl-p', 'Field F_p', selectWrap(p)),
      control('bl-lambda', 'Threshold λ', lam, 'A whole number from 1 to p − 1.'),
      control('bl-ids', 'Node identifiers (distinct, in F_p)', ids, 'Separated by commas; at least λ + 2 of them.'),
      h('div', { class: 'action-row' }, fresh, kat),
    ),
    setup,
    capBox,
    out,
    note('info', 'The secret D is printed on this page only so that you can check the attack against it. The attack itself never sees it: its input is the field, λ, the identifiers and the captured columns.'),
    note('caveat', 'Not built here: Du et al.’s multiple-space scheme, which gives each node several Blom columns from a random subset of spaces to raise the threshold for the same memory. [Extension point.]'),
    threatModel({
      attacker: 'Captures nodes one at a time and reads what each stored.',
      access: 'The captured columns g(s), the field, λ, and every node’s identifier (public).',
      trusted: 'The authority that draws D and then forgets it; nodes that were not captured.',
      success: 'Computing the key of a link between two nodes it did not capture.',
      notShown: 'Side channels, key refresh, and identifiers chosen by the attacker (nodes it manufactures).',
    }),
  );
  build();
}
