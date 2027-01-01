/**
 * The Eschenauer–Gligor network shared by exhibits 02 and 03: the one deployed in
 * exhibit 02 is the one captured in exhibit 03. A new deployment retires exhibit
 * 03's evidence.
 */
import { deploy, type Network } from '../eg/network';
import { DEFAULT_RANDOM } from '../rng';

export const DEFAULT_DEPLOY = { n: 40, P: 1000, k: 30, range: 0.3 } as const;

let current: Network | null = null;
let version = 0;
const listeners = new Set<() => void>();

export function network(): Network {
  current ??= deploy(DEFAULT_DEPLOY, DEFAULT_RANDOM);
  return current;
}
export function networkVersion(): number {
  return version;
}
export function setNetwork(net: Network): void {
  current = net;
  version++;
  for (const f of listeners) f();
}
export function onNetworkChange(f: () => void): void {
  listeners.add(f);
}
