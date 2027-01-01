/**
 * The network picture: the real deployment, drawn from its own coordinates.
 * State is carried by shape, line pattern AND a label, never colour alone:
 *   uncaptured node  circle with its number
 *   captured node    square with its number and a cross
 *   secure link      solid line
 *   no shared key    short dashes (in range, but the rings are disjoint)
 *   exposed link     long dashes, thicker, marked ✕ at its midpoint
 */
import type { Network } from '../eg/network';

const NS = 'http://www.w3.org/2000/svg';
const SIZE = 420;
const PAD = 16;

function el(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

export function graphSvg(net: Network, opts: { id: string; captured?: ReadonlySet<number>; exposed?: ReadonlySet<string>; label: string }): SVGSVGElement {
  const captured = opts.captured ?? new Set<number>();
  const exposed = opts.exposed ?? new Set<string>();
  const sx = (x: number) => PAD + x * (SIZE - 2 * PAD);
  const svg = el('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'net-graph', id: opts.id, role: 'img', 'aria-label': opts.label }) as SVGSVGElement;
  svg.append(el('title', {}, opts.label));
  const edges = el('g', { class: 'edges' });
  for (const pr of net.pairs) {
    const a = net.nodes[pr.a];
    const b = net.nodes[pr.b];
    const key = `${pr.a}-${pr.b}`;
    const kind = pr.linkKey === null ? 'none' : exposed.has(key) ? 'exposed' : 'secure';
    edges.append(el('line', { x1: sx(a.x), y1: sx(a.y), x2: sx(b.x), y2: sx(b.y), class: `edge edge-${kind}`, 'data-pair': key, 'data-kind': kind }));
    if (kind === 'exposed') edges.append(el('text', { x: (sx(a.x) + sx(b.x)) / 2, y: (sx(a.y) + sx(b.y)) / 2 + 4, class: 'edge-mark', 'text-anchor': 'middle' }, '✕'));
  }
  svg.append(edges);
  const nodes = el('g', { class: 'nodes' });
  for (const nd of net.nodes) {
    const x = sx(nd.x);
    const y = sx(nd.y);
    const isCap = captured.has(nd.id);
    const g = el('g', { class: isCap ? 'node node-captured' : 'node', 'data-node': nd.id });
    g.append(isCap ? el('rect', { x: x - 9, y: y - 9, width: 18, height: 18, rx: 2 }) : el('circle', { cx: x, cy: y, r: 9 }));
    g.append(el('text', { x, y: y + 3.5, 'text-anchor': 'middle' }, String(nd.id)));
    if (isCap) g.append(el('text', { x: x + 12, y: y - 8, class: 'cap-mark' }, '✕'));
    nodes.append(g);
  }
  svg.append(nodes);
  return svg;
}

/** The legend, as a real list with the same marks drawn small. */
export function graphLegend(withCapture: boolean): HTMLElement {
  const item = (svg: string, text: string): HTMLElement => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.className = 'legend-mark';
    span.setAttribute('aria-hidden', 'true');
    span.append(new DOMParser().parseFromString(`<svg xmlns="${NS}" viewBox="0 0 36 16" width="36" height="16">${svg}</svg>`, 'image/svg+xml').documentElement);
    li.append(span, document.createTextNode(text));
    return li;
  };
  const ul = document.createElement('ul');
  ul.className = 'graph-legend';
  ul.setAttribute('role', 'list');
  ul.setAttribute('aria-label', 'Legend');
  ul.append(
    item('<circle cx="18" cy="8" r="6" class="legend-node"/>', 'node (number = its name)'),
    item('<line x1="2" y1="8" x2="34" y2="8" class="edge edge-secure"/>', 'secure link: the two rings share a key'),
    item('<line x1="2" y1="8" x2="34" y2="8" class="edge edge-none"/>', 'in radio range, no shared key'),
  );
  if (withCapture) {
    ul.append(
      item('<rect x="12" y="2" width="12" height="12" rx="2" class="legend-captured"/>', 'captured node (square, ✕)'),
      item('<line x1="2" y1="8" x2="34" y2="8" class="edge edge-exposed"/>', 'exposed link (long dashes, ✕): its key was in a captured ring'),
    );
  }
  return ul;
}
