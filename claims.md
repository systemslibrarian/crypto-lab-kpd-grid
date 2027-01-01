# Claims and their evidence — Key Predistribution Grid

Every claim the page makes, how it is produced, the test that pins it, the source, and how far it can be read. Tests are split as the brief asks: deterministic correctness, source KATs and property tests gate CI; statistical demonstrations are displayed with N and a 95% interval and never gate.

| Claim | Execution mode | Evidence (test name) | Source | Interpretation limit |
|---|---|---|---|---|
| p = 1 − C(P − k, k)/C(P, k): p(10,000, 75) = 0.432621, p(10,000, 100) = 0.635805, p(1,000, 30) = 0.604461 | computed (source KAT) | unit `brief A: p(10,000, 75) = 0.432621…`, `agrees with exact integer binomials…`; claims `the shared-key formula: re-derived from exact binomials…` | Eschenauer–Gligor 2002, §3.1, App. A; brief A | A probability for one pair, not network connectivity |
| 2k > P gives p = 1 exactly (pigeonhole), with the reason; k > P is refused | computed (fail-closed) | unit `brief D2…`, `fails closed: a ring larger than the pool…`; claims (same test) | brief D2 | — |
| Rings are k distinct keys (without replacement); neighbours, shared keys and the smallest-identifier link key | computed | unit `a ring is k DISTINCT keys…`, `a seeded deployment…`; claims `a deployment: neighbours, shared keys and link keys re-derived…` | Eschenauer–Gligor 2002, §2.1 | Unit-square field, fixed radio range |
| Measured sharing rate over 2,000 independent ring pairs beside the formula | statistical demonstration | displayed with N and a Wilson interval; unit `property: with 2k > P every pair of fresh rings shares a key` gates only the deterministic case | Eschenauer–Gligor 2002 | One run; about one in twenty intervals misses the formula |
| Node capture: links between uncaptured nodes exposed, counted key by key, beside 1 − (1 − k/P)^x | computed | unit `a seeded deployment…` (exposure re-derived); claims `node capture: exposure recounted key by key…` | Chan–Perrig–Song 2003, §5.2.1 | The formula approximates; the count is exact for this network |
| Chan–Perrig–Song Figure 2a: m = 200, p = 0.33 → |S| = 100,080 → 9.52% after 50 captures | computed (source KAT) | unit `Chan–Perrig–Song Figure 2a…`; claims `Chan–Perrig–Song Figure 2a: the pool size and 9.52%…` | Chan–Perrig–Song 2003, §5.2.1 | The caption omits |S|; the largest pool with p ≥ 0.33 is assumed (|S| = 100,000 gives 9.53%) |
| Blom: K(5, 9) = K(9, 5) = 74 and K(17, 33) = 255 for the brief's D over F_257; every pair agrees at both ends | computed (source KAT) | unit `p = 257, λ = 2, the brief’s D…`, `every pair computes the same key at both ends…`; claims `Blom keys: the worked example and every stored column and key recomputed…`; Python `test_shared_browser_python_fixtures` | Blom 1985; Du et al. 2003, §2; brief B | — |
| Up to λ captures, every key between uncaptured nodes is undetermined: D + τ·a·aᵀ keeps every captured column and moves the key through all of F_p | computed (proof witness per link) | unit `brief C: with {5, 9} captured, D + τΔ fits both captures while K(17, 33) takes all 257 values`; claims `Blom at λ: every witness checked outside the page…` | Blom 1985, p. 337; brief C | Links between two uncaptured nodes only |
| λ + 1 captures solve D = G·V⁻¹ and expose every key; the attack reads only captured columns | computed | unit `brief C: capturing {5, 9, 17} recovers D exactly…`, `invariant 3…`; claims `the negative claim…` (D solved by a separate Gaussian elimination) | Blom 1985; brief C, invariant 3 | — |
| Blom refusals: λ ≥ p, duplicate identifiers, identifiers outside F_p, composite p, too few nodes | computed (fail-closed) | unit `fails closed: λ ≥ p, duplicate identifiers…`; claims `Blom refusals name their cause…` | brief EDGE CASES | — |
| At equal memory, Blom exposes 0 links up to λ captures and all from λ + 1; random rings expose a growing fraction | computed (Blom) and statistical (rings, 20 deployments, t-interval) | unit `Blom exposes no link up to λ captures…`; claims `the trade-off…` | Du et al. 2003; Chan–Perrig–Song 2003 | n = 100, random captures |
| The shipped randomness is crypto.getRandomValues; tests inject a seeded source | computed | unit `the shipped default source is crypto.getRandomValues`, `no UI module… imports the seeded test generator` | batch requirement 3 | — |
| Challenge: the worked program wins blom-over always, blom-at never, eg-ring exactly when the link key was captured; the control never wins | computed | unit `the worked program wins exactly as predicted…`, fixtures; Python `test_worked_program_wins_exactly_as_predicted`, `test_shared_browser_python_fixtures`; claims `the worked Python program wins exactly as predicted…` | Blom 1985; Eschenauer–Gligor 2002 | Eight Blom nodes, λ = 3; rings of 30 from 1,000 |
| Negative claim | computed | claims `the negative claim: λ + 1 captures pass every check and expose every key — D solved here by separate code` | Blom 1985; Du et al. 2003 | See below |

## Negative claim

> With two nodes captured, no other key is exposed — the scheme is perfect up to its threshold. One more capture and every key in the network is exposed at once.

Fixture: exhibit 04, the worked example (p = 257, λ = 2, nodes 5, 9, 17, 33, 40, 77). Capture 5 and 9: **THRESHOLD HOLDS**, 0 of 6 keys between uncaptured nodes exposed, each with a verified witness. Capture 17: D is symmetric ✓, every pair computes the same key at both ends ✓, identifiers are distinct elements of F_p ✓, the λ + 1 captured columns are independent ✓, with the first λ captures every key had a verified witness ✓ — **SECURE AT λ — AND TOTALLY BROKEN AT λ + 1**. The claims suite solves D from the three captured columns with its own code and recomputes every exposed key.

Nothing in the scheme raises an alarm at the (λ + 1)th capture: every check passes, because the threshold is the whole of the security. The property it does not give is graceful degradation.

## Mutations

`scripts/mutate.mjs`: 18 of 18 killed (`mutations/observed.json`). `mutations/check-student-challenge.mjs`: 10 of 10 killed (`docs/evidence/student-challenge-mutations.json`).
