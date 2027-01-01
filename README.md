# Key Predistribution Grid

**Eschenauer–Gligor · Blom · node capture**

Browser-based key predistribution for sensor networks — Eschenauer–Gligor random key rings and Blom's λ-secure scheme side by side, with a network deployed live, shared keys found by neighbours, connectivity compared to the formula, and node capture compromising links until Blom's threshold breaks all at once

## What It Is

The sensor nodes these papers targeted were judged too constrained for public-key handshakes (Eschenauer and Gligor cite the energy of one 1024-bit RSA operation), and nobody knows before deployment which nodes will land next to which, so their keys are loaded at the factory. Then nodes left in the field get picked up and read. This lab compares two answers and how each fails under capture.

- **Eschenauer–Gligor random key rings** (ACM CCS 2002): every node holds k keys drawn without replacement from a pool of P; neighbours broadcast key identifiers and use a shared key. Two rings share a key with probability p = 1 − C(P − k, k)/C(P, k) — exactly 1 when 2k > P (pigeonhole). In this lab the link key is **the shared key with the smallest identifier**, and a link is exposed when that key is in a captured ring.
- **Blom's scheme** (EUROCRYPT ’84), in the Vandermonde form of Du et al. (ACM CCS 2003): a secret symmetric (λ + 1) × (λ + 1) matrix D over F_p, public columns v(s) = (1, s, …, s^λ), node s stores g(s) = D·v(s), and K(s, t) = g(s)·v(t) = K(t, s). Up to λ captured nodes learn nothing about other keys; λ + 1 solve D.

What is real: rings and positions drawn with `crypto.getRandomValues`, exact F_p arithmetic on BigInt, shared-key discovery by intersecting real rings, exposure counted key by key, D solved by Gauss–Jordan elimination from captured columns only, and a verified witness for every key the threshold keeps hidden. What is modelled: the radios (a unit-square field with a fixed radio range), and keys as identifiers and numbers rather than cipher keys. **Not production software — a teaching demo.**

Encodings: key identifiers are integers 0 … P − 1; EG key values (Challenge) are integers below 2^31 − 1; Blom field elements, columns and keys are decimal integers in [0, p); node positions are multiples of 1/10,000. No hash, MAC or transcript is involved.

## Exhibits

1. **Why predistribute** — one network key, a key per pair, random rings and Blom: memory per node and what one capture gives away, computed for 100 to 10,000 nodes. A "then and now" note frames the papers as historical and gives one sourced modern figure: Gura et al. (CHES 2004) timed a 160-bit elliptic-curve point multiplication at 0.81 s on an 8-bit ATmega128 at 8 MHz, with no cryptographic hardware.
2. **Rings and neighbours** — deploy 20–60 nodes; neighbours in radio range find shared keys; the formula (with the pigeonhole case and refusals) beside an observed deployment and a measured rate over 2,000 independent ring pairs with a Wilson interval.
3. **Node capture** — press nodes to capture them (squares with ✕); exposed links between uncaptured nodes (long dashes with ✕) counted key by key beside 1 − (1 − k/P)^x; Chan, Perrig and Song's Figure 2a value (9.52% at 50 captures) re-derived and measured.
4. **Blom's threshold** — keys computed at both ends; capture λ nodes and every other key is proved hidden by an explicit change to D; capture one more and D is solved, every key exposed: **SECURE AT λ — AND TOTALLY BROKEN AT λ + 1**.
5. **The trade-off** — at equal memory per node, random rings leak a growing fraction from the first capture while Blom leaks nothing and then everything; chart and table from real runs. The slots are also compared in bits and bytes (public identifiers and key-discovery data apart; link-key length and work per link), and the link-key rule and capture assumptions sit beside the curve.
6. **Challenge** — `def recover(oracle) -> dict:` in Python: capture nodes and recover the key of a link you were never part of.

## When to Use It

- To see why sensor networks load keys before deployment, and what a random ring buys in memory.
- To compare the shared-key formula with measured rates, with honest intervals.
- To see graceful degradation (random rings) against a threshold cliff (Blom), at equal memory.
- **Do NOT** read Blom's "nothing exposed up to λ" as a safety margin: the (λ + 1)th capture exposes every key at once.
- **Do NOT** use this code to key a real network: no authentication, revocation, path keys, or tamper resistance.

## Live Demo

https://systemslibrarian.github.io/crypto-lab-kpd-grid/

Deploy a network, capture nodes and watch links fall; tick Blom's nodes one by one across its threshold; run both schemes at equal memory; write a Python attack in the Challenge.

## What Can Go Wrong

Where nodes cannot afford a public-key handshake — the premise of these 2002–2003 designs, and still true of the smallest devices — keys are loaded before deployment. Random key rings trade memory for connectivity and degrade gracefully under capture; Blom's algebraic scheme is perfect up to λ captured nodes and then collapses completely.

## Real-World Usage

- Eschenauer and Gligor (2002) proposed random key predistribution for distributed sensor networks; their example sizes a 10,000-node network with rings of 250 keys from a pool of 100,000.
- Chan, Perrig and Song (2003) measured how many links a given number of captured nodes compromise and proposed q-composite keys, multipath reinforcement and random pairwise keys.
- Du et al. (2003) adapted Blom's 1984 scheme to sensor networks and combined several Blom spaces to raise its threshold.

## How to Run Locally

```bash
npm ci
npm run dev          # http://localhost:5173/crypto-lab-kpd-grid/
npm test             # unit tests (Vitest)
npm run test:e2e:all # accessibility gate + claims suite (Playwright, builds first, port 4780)
npm run test:python  # native Python kit and shared fixtures
npm run test:mutations
npm run test:student-mutations
```

## Build & Verify

- **Unit tests (Vitest): 40 tests in 5 files** — source KATs (brief A: p(10,000, 75) = 0.432621, p(10,000, 100) = 0.635805, p(1,000, 30) = 0.604461, the capture approximation 0.313681; brief B: K(5, 9) = K(9, 5) = 74 and K(17, 33) = 255 over F_257; Chan–Perrig–Song Figure 2a, |S| = 100,080 and 9.52%), the formula against exact integer binomials, the pigeonhole case and every refusal, rings drawn without replacement, a seeded deployment re-derived by separate code, brief C (D + τΔ fits two captures while K(17, 33) takes all 257 values; three captures recover D), invariant 3, the equal-memory trade-off, the randomness pin, the Challenge game and its fail-closed paths, the shared fixtures, the reading list, and the storage comparison in bits and bytes (review K1, hand-computed).
- **Native Python kit: 14 tests**, on Python 3 and Python 3.14 — an independent implementation of the game; the page's Blom worked example and nine of the page's games replayed through the kit's programs; the worked program and control; an oracle that offers `capture` and nothing else in a separate process; caught misuse; answers sent as on the page; async programs; the 4-second limit; the `run_game.py` command.
- **Claims suite (Playwright): 28 tests** — thirteen displayed-claim tests that re-derive the page from the evidence it publishes (the formula from exact binomials, neighbours and link keys from raw positions and rings, capture exposure key by key, the Figure 2a pool size, every Blom column and key with BigInt, every threshold witness, D solved by the test's own Gaussian elimination in the negative-claim fixture, the refusals and retirement, the trade-off, and the three review checks of 2027-01-01: the storage table recomputed in bits and bytes for three settings, the three quantities and the curve's assumptions named, and the historical motivation and the witness's assumptions; then the sourced "then and now" sentence: Gura et al.'s figure, one short quotation and the DOI in Further reading), the reading section, and the Challenge's identity, exact runs, fail-closed paths, lifecycle, sharing and accessibility states.
- **Maintenance controls: 12 tests** on the workflow, pinning and provenance, run before every build; publish request 2 tests; runner pin 6 tests.
- **Mutation ledgers: 33 of 33 killed** — 23 in `scripts/mutate.mjs` (the brief's four: D not symmetric, a Vandermonde column from s^1, rings with replacement, exposure from the formula; plus the largest shared key as link key, an off-by-one formula, a dropped pigeonhole case, D solved as V⁻¹·G, a "solve" from λ captures, a witness that ignores a captured column, a reversed key column, a wrong link count shown, both §4.1d bites, the trade-off counting witnesses, the capture approximation off by one, the sharing count inverted, an accessibility bite, and four from the review: a Blom column counted as λ elements, identifiers one bit too wide, the curve's assumptions dropped, the witness's assumptions dropped; and the follow-up's: the "then and now" sentence's citation dropped) and 10 in `mutations/check-student-challenge.mjs` (inverted scorer, a second capture, an argument accepted, an extra captured node, a captured target, the wrong link key, sticky failure, any answer, an answer before a capture, a non-crypto random source). Evidence in `mutations/observed.json` and `docs/evidence/student-challenge-mutations.json`.
- **Accessibility gate: 4 full-drive tests** — axe-core WCAG 2.1 A/AA, arithmetic and non-text contrast, reflow at 380px, scroll-region and focus oracles over every driven state in dark and light.
- **Size budget** — initial JS 17.9 kB and CSS 5.9 kB gzip; the Challenge, its kit, the Python loader and the experiment worker are deferred chunks with their own caps.

## Claim-to-evidence table

The full table is in [claims.md](claims.md).

## Negative claim

> With two nodes captured, no other key is exposed — the scheme is perfect up to its threshold. One more capture and every key in the network is exposed at once.

Evidence fixture (exhibit 04, the worked example p = 257, λ = 2, nodes 5, 9, 17, 33, 40, 77): capture 5 and 9 — every key between uncaptured nodes has a verified witness, 0 exposed (green); capture 17 — D is symmetric ✓, every pair agrees at both ends ✓, identifiers distinct in F_p ✓, the λ + 1 columns independent ✓, the threshold held at λ ✓ — **SECURE AT λ — AND TOTALLY BROKEN AT λ + 1**, with D solved from the three captured columns and all three remaining keys exposed.

The review of 2027-01-01 and what changed: [docs/review-2027-01-01.md](docs/review-2027-01-01.md).

## Notes on the brief

The brief is in [docs/brief.md](docs/brief.md); decisions made while building are in [docs/decisions.md](docs/decisions.md), accuracy findings in [docs/accuracy-findings.md](docs/accuracy-findings.md), and DOI checks in [docs/doi-verification.json](docs/doi-verification.json). One finding: Eschenauer and Gligor's text says 75 keys from a pool of 10,000 give a shared-key probability of 0.5; the exact formula (and the brief) give 0.432621, and 83 keys are needed for 0.5.

## Performance

Deployments and captures run on the main thread in milliseconds. The measurements (2,000 ring pairs; 10,000 pairs at |S| = 100,080; the trade-off's 20 deployments of 100 nodes and a Blom attack at every capture count) run in a Web Worker with a time budget and a Stop button, and take a few seconds.

## Non-goals

Routing, path-key establishment beyond one hop, q-composite keys, Du et al.'s multiple-space scheme, revocation and re-keying, deployment knowledge and group deployment, and real radios.

## Further Reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Random key rings.** Laurent Eschenauer and Virgil D. Gligor, “A Key-Management Scheme for Distributed Sensor Networks,” Proceedings of the 9th ACM Conference on Computer and Communications Security (CCS 2002), pp. 41–47. [doi:10.1145/586110.586117](https://doi.org/10.1145/586110.586117). Why predistribute: The case for loading keys before deployment: one network-wide key is lost with any captured node, and a distinct key for every pair needs memory for n − 1 keys in each node. A random ring of k keys from a large pool sits between the two. Rings and neighbours: The scheme as the exhibit runs it: rings drawn without replacement from a pool of P keys, shared-key discovery between neighbours, and the probability that two rings share a key, derived exactly in the paper’s appendix. The paper’s worked sentence says 75 keys from 10,000 give a probability of one half; the exact formula gives less than that, and the exhibit prints both. Node capture: Capture of an unshielded node reveals its whole ring, and with it every link elsewhere whose key is in that ring; the paper observes this in simulation rather than proving a bound. Challenge: Key identifiers are exchanged in the clear during shared-key discovery, so an attacker always knows which key protects a link and needs only to hold it.
- **Blom’s threshold scheme.** Rolf Blom, “An Optimal Class of Symmetric Key Generation Systems,” Advances in Cryptology — EUROCRYPT ’84, LNCS 209, Springer, 1985, pp. 335–338. [doi:10.1007/3-540-39757-4_22](https://doi.org/10.1007/3-540-39757-4_22). Why predistribute: The other answer: each node stores a short column of a secret symmetric matrix and computes a key for any partner, with memory that the paper states is the least possible for its threshold. Blom’s threshold: The construction: a public generator matrix whose every set of threshold-many columns is independent, a secret symmetric matrix, and a key for users i and j in row i, column j of a symmetric product. Fewer than the threshold of cooperating users learn nothing about other keys; that many learn all of them. Challenge: Threshold-many captured users determine every key, and one fewer determine none: the two Blom exercises are exactly that statement.
- **Resilience to capture.** Haowen Chan, A. Perrig and D. Song, “Random Key Predistribution Schemes for Sensor Networks,” 2003 IEEE Symposium on Security and Privacy, pp. 197–213. [doi:10.1109/SECPRI.2003.1199337](https://doi.org/10.1109/SECPRI.2003.1199337). Node capture: The measure the exhibit uses: the fraction of links between uncaptured nodes that the captured keys decrypt, for the basic scheme one minus the chance that a given key escaped every captured ring. The exhibit re-derives their Figure 2a value for 50 captures from the caption’s ring size and connection probability. The trade-off: Random key schemes reveal a fixed fraction of the network for a fixed number of captured nodes, whatever the network’s size, which is why the curve here depends on the number captured and not on n.
- **Blom for sensor networks.** Wenliang Du, Jing Deng, Yunghsiang S. Han and Pramod K. Varshney, “A Pairwise Key Pre-distribution Scheme for Wireless Sensor Networks,” Proceedings of the 10th ACM Conference on Computer and Communications Security (CCS 2003), pp. 42–51. [doi:10.1145/948109.948118](https://doi.org/10.1145/948109.948118). Blom’s threshold: Blom’s scheme in the form used here: Vandermonde columns (1, s, s², …) generated from a node’s identifier, each node storing one row of the product with the secret matrix, and the name for the threshold behaviour — secure up to λ captured nodes, all keys exposed beyond. The trade-off: The comparison the exhibit draws: Blom’s scheme is perfect until its threshold and then fails completely, while random key rings degrade gradually; the paper’s multiple-space scheme is built to combine the two.
- **Elliptic curves on 8-bit processors.** Nils Gura, Arun Patel, Arvinderpal Wander, Hans Eberle and Sheueling Chang Shantz, “Comparing Elliptic Curve Cryptography and RSA on 8-bit CPUs,” CHES 2004, LNCS 3156, pp. 119–132. [doi:10.1007/978-3-540-28632-5_9](https://doi.org/10.1007/978-3-540-28632-5_9). Why predistribute: The “then and now” note’s figure: on an 8-bit Atmel ATmega128 at 8 MHz, a processor used on the Crossbow sensor motes, one secp160r1 point multiplication took 0.81 s, with 282 bytes of data memory and no cryptographic coprocessor; an RSA-1024 private-key operation took 10.99 s. Two 8-bit processors were measured, in 2004; the paper times the arithmetic, not a whole authenticated key exchange.

<!-- END GENERATED FURTHER READING -->

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Key Exchange](https://systemslibrarian.github.io/crypto-lab-key-exchange/)
- [Shamir Gate](https://systemslibrarian.github.io/crypto-lab-shamir-gate/)
- [Key Lifecycle](https://systemslibrarian.github.io/crypto-lab-key-lifecycle/)
- [Agreeing in Public](https://systemslibrarian.github.io/crypto-lab-agreeing-in-public/)

<!-- END GENERATED RELATED DEMOS -->

## Challenge and Python kit

Kind **Recover**, level Intermediate. Your program calls `oracle.capture()` once and returns `{"key": int}`:

- **Blom, λ = 3, four nodes captured:** interpolate the captured columns — success 1.
- **Blom, λ = 3, three nodes captured:** the key is uniform on F_p — success 1/p, p = 2^31 − 1.
- **Eschenauer–Gligor, ten rings captured:** the link key was captured with probability 1 − (1 − 30/1000)^10 ≈ 0.26.

Download `kpd-grid-python-kit.zip` from the panel for `oracle.py`, `run_game.py`, the starter, worked solutions, shared fixtures and native tests. The contract and derivations are in [docs/attack-challenge.md](docs/attack-challenge.md).

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
