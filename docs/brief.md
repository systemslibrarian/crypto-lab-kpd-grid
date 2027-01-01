# Build brief — crypto-lab-kpd-grid

Written 23 November 2026; revised the same day after an external review (corrections are built into the text). Paste this whole file to the coding agent, or save it as `brief.md` in the new
repo. It is self-contained apart from `_MASTER-TEMPLATE.md`, which must be in the repo root (or
readable at `audits/_MASTER-TEMPLATE.md` in the crypto-lab catalog repo).

> **STATUS: READY — build after the PRE-FLIGHT checks and the items marked "confirm".**

**Where this lab came from.** The owner's Master Catalog (Google Sheet "00 - Master Catalog - All
Crypto Papers") was matched against all 264 Crypto Lab labs on 23 November 2026. 39 papers in the
owner's library matched no existing lab well and were grouped automatically under
"Proposed: Key Predistribution Grid" (see the catalog's **Proposed New Labs** tab and the packet file
"CL packets - Proposed new labs"). That grouping is loose. Build from the canonical sources below,
not from the whole group.

**Using the owner's papers.** The sources below are in the Master Catalog with Paper IDs, DOIs and
Google Drive links; your session has Drive access — read them there to fill gaps and to confirm
every fact this brief tells you to confirm. Some copies are paywalled or institution-licensed:
use what you learn from them, cite them by title and DOI, quote at most a sentence where exact
wording matters, and never copy text, figures, tables or the PDFs themselves into the repo or the
README. Figures and tables from the papers may be recreated from the underlying concepts and the
lab's own computed data, in the lab's own design. Do not trace or replicate a paper's figure
layout, labels, or styling. Sources marked "not in the library" must be obtained from the
publisher; if you cannot reach one, say so in your report and do not reconstruct its content from
memory.

---

## KICKOFF (read this first)

Build a new Crypto Lab browser demo (Vite + TypeScript, static site, no backend) in the
repository **`crypto-lab-kpd-grid`**.

Read `_MASTER-TEMPLATE.md` in full and treat it as the BINDING spec for build, teaching, look,
accessibility, README and deploy. If `audits/kickoff.md` has been given to you, it governs how you
work inside this repo. This brief supplies only the demo-specific facts and the acceptance checks.
Where the template and this brief disagree on build/teach/look/a11y, the template wins. Where this
brief states cryptographic facts, check them against the cited primary source and by computation;
if you find one wrong, do not silently deviate: write "Brief said X; that is wrong because Y
(source or computation)" in your report and build the correct thing.

Build to every standard in the template, in its order: §1 Build, §3 Look, §2 Teach,
§4 Accessibility (including §4.1a setup rules, §4.1b claims suite, §4.1c mutation discipline run
from a script, §4.1d negative claim, §4.1e zero-test guard), §5 README, §6 Deploy with §6.1 and §6.2.

Hard rules (from the template; repeated because they are the ones that get broken): real
computation only, never a canned or simulated verdict; honest scoping in the page and the README;
do NOT weaken a gate to get a green run; if something cannot pass honestly, leave it failing and
say so. Do not touch the shared catalog files. Copy the top bar from an existing lab. Copy the
accessibility gate and `claims.spec.ts` shape from `crypto-lab-schnorr-forge` and rewrite every
lab-specific passage. Tests are written from the expected outcomes in this brief and the cited
sources, never from your own implementation's output; a mutation must break the mechanism behind a
verdict, not the flag that displays it.

When done, report: one-line summary with the test count; the mutation ledger (each mutation,
killed or not); every "confirm" item below with what the source actually says; confirmation that
grouping / auto-merge / PR gate / workflow_dispatch are all present; and the card metadata listed
at the end of this brief.

---

## BATCH-WIDE REQUIREMENTS (apply to every lab in this batch)

1. **Claim-to-evidence table** in the README and in a `claims.md`: claim | execution mode (computed / simulated model / text only) | evidence (test name) | source (section/page) | interpretation limit.
2. **Split the tests:** deterministic correctness; source KATs; property tests; statistical demonstrations. Only the first three gate CI. Statistical results are displayed with N and a 95% confidence interval and never used as flaky pass/fail cut-offs.
3. **Randomness:** the UI uses `crypto.getRandomValues`; tests inject a deterministic seeded RNG through an interface. Test seeding must never leak into the shipped default (a test asserts the default RNG is the cryptographic one).
4. **Exact encodings:** state the byte encoding of every hash/HMAC input, transcript, group element, integer and domain-separation label, in the code comments and the README.
5. **Independent oracle:** every "brief author's computation" is reproduced by a concrete independent route — a published vector, a second algorithm, an algebraic invariant, or a separately written reference in the test — and is never the only oracle.
6. **Boundaries:** subgroup/on-curve checks, canonical encodings, strict parsing and domain-separated transcript hashes wherever group elements, signatures or ciphertexts cross a module boundary.
7. **Threat-model line on every attack exhibit:** attacker inputs, oracle access, trusted components, success event, and what the exhibit does not establish.
8. **Units:** report trials, queries, samples and operations as separate, named quantities.
9. **No stochastic ordering assertions** ("A must be lower than B") unless a theorem guarantees them; use fixed fixtures or estimates with uncertainty.
10. **Wording:** never "secure" from a browser trial. Use "passed this check", "observed in this experiment", or "no distinguisher found within this budget". A timeout is "not completed within the budget".
11. **Figures:** may be recreated from the papers' concepts and the lab's own computed data, in the lab's own design; never trace a paper's layout, labels or styling.

---

## NEW DEMO BRIEF

- Repo name:         crypto-lab-kpd-grid
- Short name (H1):   Key Predistribution Grid
- Subtitle:          Eschenauer–Gligor · Blom · node capture
- One-liner:         Browser-based key predistribution for sensor networks — Eschenauer–Gligor random key rings and Blom's λ-secure scheme side by side, with a network deployed live, shared keys found by neighbours, connectivity compared to the formula, and node capture compromising links until Blom's threshold breaks all at once
- Concept to teach:  Tiny sensors cannot do public-key handshakes, so keys are loaded before deployment. Random key rings trade memory for connectivity and degrade gracefully under capture; Blom's algebraic scheme is perfect up to λ captured nodes and then collapses completely.
- Primitives/spec:   L. Eschenauer, V. Gligor, "A Key-Management Scheme for Distributed Sensor Networks", ACM CCS 2002 (library CL10240). R. Blom, "An Optimal Class of Symmetric Key Generation Systems", EUROCRYPT 1984 (CL10245). Du et al., pairwise key predistribution (CL10314).
- Accent (--accent): #f77864   (assigned centrally for this batch of 25 to differ from every accent recorded in the crypto-lab corpus on 23 November 2026; confirm against the live catalog and neighbouring cards)
- Favicon emoji:     🕸️
- In scope:          see SCOPE below
- Non-goals:         see SCOPE below

GitHub "About" line: use the one-liner above.

---

## PRE-FLIGHT (verify, do not assume)

1. Confirm the repository name is free under `systemslibrarian` and no catalog card is titled
   "Key Predistribution Grid".
2. In the catalog repo, search `CATALOG.md`, `corpus/labs.jsonl` and the lab READMEs for
   `key predistribution`, `sensor network`, `Blom`, `Eschenauer`. If an existing lab already teaches this lab's core
   mechanism, STOP and report which lab and which panel — do not build a duplicate.
3. Labs the brief author expects to be neighbours (link the ones that exist under Related Demos,
   and do not re-teach what they already teach):
   - Key Exchange (`crypto-lab-key-exchange`)
   - Shamir Gate (`crypto-lab-shamir-gate`)
   - Key Lifecycle (`crypto-lab-key-lifecycle`)
   - Agreeing in Public (`crypto-lab-agreeing-in-public`)
4. Playwright port: ask the catalog tool (`node tools/port-sync.js` in the catalog repo). If you
   cannot reach the catalog repo, stop and ask the owner for a port. Never 4173.

---

## SOURCES AND WHAT EACH IS FOR

In the owner's Master Catalog (rows marked "intake (new)" were supplied on 23 November 2026 and sit in the Drive folder "04 - Upload New Papers Here" until catalogued):

| Paper ID | Title | Year | Venue | DOI | Copy |
|---|---|---|---|---|---|
| CL10240 | A Key-Management Scheme for Distributed Sensor Networks | 2002 | Proceedings of the 9th ACM conference on Computer and communications security | 10.1145/586110.586117 | [Drive](https://drive.google.com/file/d/1aqiH-HsQX0pi2vMLdVQyJH8WAva6g5pQ/view) |
| CL10245 | An Optimal Class of Symmetric Key Generation Systems | 1985 | Advances in Cryptology | 10.1007/3-540-39757-4_22 | [Drive](https://drive.google.com/file/d/1PAMYrcfg_1Oc8lNSuEVfpYFI3ECqHPDR/view) |
| CL10314 | A pairwise key pre-distribution scheme for wireless sensor networks | 2003 | Proceedings of the 10th ACM conference on Computer and communications security | 10.1145/948109.948118 | [Drive](https://drive.google.com/file/d/1UP7nJ3hZh8rP5jTPM1DFvUWomiprMnCL/view) |
| EP2008-0412 | Key Predistribution for Homogeneous Wireless Sensor Networks with Group Deployment of Nodes | 2008 | ACM Transactions on Sensor Networks | 10.1145/1824766.1824767 | [Drive](https://drive.google.com/file/d/1TIo5mQSRUXeu9CxLI2fUSEX7Phnca7Jg/view?usp=drivesdk) |
| intake (new) | Random Key Predistribution Schemes for Sensor Networks (Chan, Perrig, Song) | 2003 | IEEE S&P 2003 | 10.1109/SECPRI.2003.1199337 | [Drive](https://drive.google.com/file/d/1RpBSFgeeMZLy8tSwfSLNe2MvSHsE2_MZ/view?usp=drivesdk) |

Not in the library (obtain from the publisher; cite by title, authors, venue, year):
- none named

---

## FACTS (write tests from these, not from your code)

1. **EG:** pool of P keys; each node gets a random ring of k distinct keys; two nodes share a key with probability p = 1 − C(P − k, k)/C(P, k) (equivalently 1 − ((P − k)!)^2 / ((P − 2k)!·P!)). When 2k > P, any two rings must intersect (pigeonhole) and p = 1. Compute with log-combinations, piecewise.
2. **Capture:** a captured ring exposes its keys. 1 − (1 − k/P)^x approximates the probability that a fixed pool key appears in at least one of x captured rings. Define "link exposed" for the lab: the link key is the first shared key in a stated order (or a hash of all shared keys — choose and state), and a link is exposed when that key (or all shared keys) is among the captured keys. Measured exposure follows that definition. Checked by the brief author against Chan–Perrig–Song (§ on resilience to node capture): their expected fraction of additional links compromised after x captures is Σ_{i=q}^{m} (1 − (1 − m/|S|)^x)^i · p(i)/p, which for the basic scheme (q = 1, one shared key) reduces to 1 − (1 − m/|S|)^x with ring size m and pool size |S|. As a further fixture, reproduce their Figure 2a value for the basic scheme at 50 captured nodes (9.52%) from the parameters in that figure's caption.
3. **Blom:** symmetric (λ+1)×(λ+1) secret matrix D over F_p, public Vandermonde columns v(s) = (1, s, …, s^λ); node s stores D·v(s); key K(s, t) = (D·v(s))·v(t) = K(t, s). Any λ captured nodes learn nothing about other keys; λ + 1 reveal D. This assumes one global symmetric D and distinct node identifiers (at most p of them).

---

## SCOPE

In scope, as exhibits in this order:

1. **Why predistribute.** Plain intro.
2. **EG deployment:** random network; neighbours find shared keys; connectivity measured vs formula.
3. **Capture:** click nodes; exposed links counted.
4. **Blom:** keys computed; capture λ nodes — nothing else exposed; capture λ + 1 — D solved by linear algebra, every key exposed.
5. **Trade-off chart** for both.

Non-goals (say so on the page and in the README): routing, path-key establishment beyond one hop, q-composite (named).

---

## SECURITY / CORRECTNESS INVARIANTS

1. Rings and D drawn with `crypto.getRandomValues`; F_p arithmetic exact.
2. Exposure computed by checking keys, not by formula (formula shown beside).
3. Blom recovery uses only captured nodes' stored data.

If an invariant conflicts with a feature, the invariant wins.

---

## ARCHITECTURE

`eg/pool.ts`, `eg/network.ts`, `blom/blom.ts`, `blom/attack.ts`, `stats/`. Pure modules with no DOM under `src/`, UI under `src/ui/`, long runs in a cancellable
worker with a time budget ("not finished within the budget" is never reported as a result).

---

## UI AND VISUAL SEMANTICS

Follow §3. Network graph with captured nodes marked by shape + label; tables equivalent. State is never carried by colour alone (icon + text + colour); layout stacks
below 640px; plain-language "what is this / why it matters" intro before any number or hex.

---

## EDGE CASES (each fails closed and teaches via its message)

- k > P/2: shared-key probability 1 (pigeonhole), shown with the reason; k > P: refused.
- Duplicate node IDs in Blom: refused.
- λ ≥ p: refused.

---

## EXTENSION SEAMS (shape now, do not build)

q-composite. Mark each with `// [extension] point` and name it on the page as "not built here".

---

## ACCEPTANCE CHECKS — expected outcomes, derived independently of any implementation

Values marked "brief author's computation" were computed in Python from the definitions stated
here; reproduce them with your own code. Any value labelled "confirm" must be checked against the
named source before it becomes a test.

Brief author's computation:
**A. EG formula:** p(P = 10,000, k = 75) = 0.432621; p(10,000, 100) = 0.635805; p(1,000, 30) = 0.604461. Capture approximation 1 − (1 − 75/10,000)^50 = 0.313681.
**B. Blom KAT:** p = 257, λ = 2, D = [[60,163,52],[163,114,215],[52,215,251]], v(s) = (1, s, s^2): K(5, 9) = K(9, 5) = 74; K(17, 33) = 255.
**C. Blom threshold:** with λ = 2, after capturing nodes {5, 9}, the test constructs a nonzero symmetric perturbation Δ with Δ·v(5) = Δ·v(9) = 0 (nullspace by linear algebra) and shows that D + t·Δ for t ∈ F_257 is consistent with both captures while K(17, 33) takes every value in F_257; capturing {5, 9, 17} recovers D exactly.
**D. Measured connectivity** over seeded deployments displayed with N and a 95% interval beside the formula; not a CI gate. **D2.** p(P = 100, k = 60) = 1 exactly.
**E. Mutations:** (1) D not symmetric; (2) Vandermonde starts at s^1; (3) ring sampled with replacement; (4) exposure counted from formula instead of keys.
**F. Fail-closed named tests:** each EDGE CASE; invariant 3.

---

## NEGATIVE CLAIM (§4.1d)

Claim, scoped to the construction on the page: **"With two nodes captured, no other key is exposed — the scheme is perfect up to its threshold. One more capture and every key in the network is exposed at once."**

Evidence fixture: Exhibit 4 at λ captures: exposure 0 (green), then λ + 1: `SECURE AT λ — AND TOTALLY BROKEN AT λ + 1`.

The three §4.1d assertions go in `e2e/claims.spec.ts`. Bite tests: delete the negative-claim text
and assertion 3 must fail; break a check inside the fixture and assertion 2 must fail.

---

## README NOTES

Follow §5. "What It Is" names the exact primitives, the security model, what is real vs modelled,
and "not production software — a teaching demo". "When to Use It" includes at least one "do NOT".
"What Can Go Wrong" is the concept line. "Real-World Usage": only what a cited primary source
states, with dates. "Build & Verify": test count, the KATs above, the mutation ledger summary, and
the a11y gate. Credit papers by title, authors and DOI, linking publisher pages, never PDF copies.
Credit EG and Blom.

---

## CARD METADATA TO REPORT BACK (for the catalog session; do not edit the catalog yourself)

Title: Key Predistribution Grid. Subtitle as above. Suggested category: KEY EXCHANGE. Suggested level:
intermediate. Chips: only what the source actually implements. Accent #f77864. After the
lab is live, the catalog session should rerun the Master Catalog lab match so the "Proposed:
Key Predistribution Grid" papers move to this lab.

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*


*Amended 2027-01-01 (outside review K3): the page no longer says sensors cannot do public-key handshakes. It frames the 2002–2003 papers as historical resource-constrained designs (Eschenauer–Gligor §1 judged typical public-key cryptosystems impractical for the nodes of their day), and notes when a modern authenticated key exchange may be feasible. See docs/review-2027-01-01.md.*

*Amended again 2027-01-01 (follow-up of K3): the modern-feasibility sentence now cites Gura, Patel, Wander, Eberle and Shantz, CHES 2004 (doi:10.1007/978-3-540-28632-5_9, Master Catalog CL13838) and says only what it measured.*
