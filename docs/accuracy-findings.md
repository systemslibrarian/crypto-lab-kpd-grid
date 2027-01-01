# Accuracy findings

Claims checked against the papers read for this lab (owner's Master Catalog copies), 2026-12-31.

| # | Source and section | Claim checked | Finding | Disposition |
|---|---|---|---|---|
| 1 | Eschenauer–Gligor 2002, §3.1 and Appendix A | p = 1 − ((P − k)!)² / ((P − 2k)! · P!) | Matches the brief's FACT 1 and the code; a unit test checks it against exact integer binomials. | No change. |
| 2 | Eschenauer–Gligor 2002, §3.1 | "for a pool size P = 10,000 keys, only 75 keys need to be distributed … to have the probability p = 0.5" | The exact formula gives p(10,000, 75) = 0.432621 (the brief's value A); p first reaches 0.5 at k = 83. The paper's own Stirling approximation also gives 0.4326, so the sentence reads the value off its Figure 2. Similarly "P = 100,000, … 250" gives 0.4656. | Stated in the Further reading note for exhibit 02 ("the exact formula gives less than that"). No code change. |
| 3 | Eschenauer–Gligor 2002, §2.1 | Rings are drawn without replacement | Implemented (sparse Fisher–Yates); mutation M03 (with replacement) is killed. | No change. |
| 4 | Chan–Perrig–Song 2003, §5.2.1 | Basic-scheme fraction compromised after x captures = 1 − (1 − m/|S|)^x; 9.52% at 50 captures for Figure 2a | Reproduced with |S| = 100,080, the largest pool with p ≥ 0.33 for m = 200 (the caption's parameters). |S| = 100,000 would give 9.53%. | Confirmed; decision 6. |
| 5 | Blom 1985, p. 336–337 | Fewer than k cooperating users get no information about an unknown key; k or more know all of K | With k = λ + 1 this is the brief's FACT 3. Confirmed by computation on every page state (witnesses at ≤ λ, D solved at λ + 1). | No change. |
| 6 | Blom 1985, p. 337 | The per-user storage k · lb(q) is "the least possible" | The paper states this and refers to its report (1) for the proof; the lab's note says "the paper states". | Wording scoped. |
| 7 | Brief header | Blom, "EUROCRYPT 1984" | The conference was EUROCRYPT ’84; LNCS 209 was published in 1985 (the Master Catalog row says 1985; OpenAlex records the Springer eBook date 2007). The citation gives both. | No change to logic. |
| 8 | Du et al. 2003, §2 | Vandermonde G with columns (1, s, s², …, s^λ); λ-secure property | Matches the lab's v(s). Du et al. use seeds s^k of a primitive element; the lab uses the node identifier itself, which needs only distinctness (Vandermonde). | Stated in `src/blom/blom.ts`. |
