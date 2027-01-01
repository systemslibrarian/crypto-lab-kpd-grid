# Key Predistribution Grid — Challenge worksheet

You captured sensor nodes and read their memory. Recover the key of a link
between two nodes you did **not** capture. This worksheet goes with the
Challenge tab of the lab (and the Python kit you can download from it).

## The game

- Your program defines `def recover(oracle) -> dict:` and returns
  `{"key": int}`, a whole number from 0 to 2147483646.
- It calls `oracle.capture()` **once**, with no arguments. Every game is a fresh
  network.
- Blom exercises return `{"scheme": "blom", "p", "lambda", "ids", "captured",
  "target"}`: the field (p = 2^31 − 1), the threshold λ = 3, the eight public
  node identifiers, the column g(s) = D·v(s) stored by each captured node
  (keyed by identifier as a string), and the two target nodes `[t, u]`.
- The Eschenauer–Gligor exercise returns `{"scheme": "eg", "P", "k",
  "captured", "targetRings"}`: ten captured rings (key identifier → key value)
  and the identifiers in the two target rings, which nodes broadcast in the
  clear. The link key is the shared key with the **smallest** identifier.
- A second capture, an argument, a malformed answer, an exception or more than
  4 seconds ends the whole batch, and no success rate is reported.

## Predict before you run

Write down a success rate for each exercise, and why.

| Exercise | Captured | Your prediction | Measured (N, 95% interval) |
|---|---|---|---|
| `blom-over` | 4 columns, λ = 3 | | |
| `blom-at` | 3 columns, λ = 3 | | |
| `eg-ring` | 10 rings of 30 from 1,000 | | |

## Expected outcomes (derived before the code was written)

- `blom-over`: v(u) is a combination of the four captured v(s) (Lagrange
  coefficients, because the columns are Vandermonde), so D·v(u) is the same
  combination of the captured columns, and K(t, u) = (D·v(u))·v(t). Success 1.
- `blom-at`: three columns with λ = 3. For any vector a orthogonal to the three
  captured v(s), D + τ·a·aᵀ stores the same three columns for every τ and moves
  K(t, u) through all of F_p. The key is uniform: success 1/p, one chance in
  2147483647.
- `eg-ring`: the key was captured exactly when some captured ring holds the link
  key. Each ring holds a given pool key with probability 30/1000, independently
  of the target rings, so success is 1 − (1 − 30/1000)^10 ≈ 0.2626, plus a
  guess of 1/(2^31 − 1) otherwise.
- **Worked program** (interpolate the columns; look up the link key) reaches
  1, 0 and about 0.26. **Control** (a captured node's own key with u) reaches 0.

The unit suite plays both programs against games the page dealt; the Python
suite replays the same games through its own implementation.

## Negative controls and interpretation

- A broken rule ends the run and is never counted as a loss.
- The control's answer is a real key from captured memory — of a link that
  involves a captured node. Those links are lost with the node; the question is
  only ever about links between uncaptured nodes.
- `eg-ring` is a measurement: compare the interval with 0.2626, and expect about
  one run in twenty to miss it.
- These results concern this toy: eight Blom nodes at λ = 3, and rings of 30
  from a pool of 1,000. They say nothing about any deployed product.

## Questions

1. Why do three columns give nothing at all and four give everything, when λ = 3?
2. In `eg-ring`, how many captured rings would you need for an even chance?
3. Exhibit 05 draws both schemes at equal memory. Where would you deploy each?

## Further reading

- **Random key rings.** Eschenauer and Gligor, “A Key-Management Scheme for Distributed Sensor Networks,” ACM CCS 2002. [doi:10.1145/586110.586117](https://doi.org/10.1145/586110.586117)
- **Resilience to capture.** Chan, Perrig and Song, “Random Key Predistribution Schemes for Sensor Networks,” IEEE S&P 2003. [doi:10.1109/SECPRI.2003.1199337](https://doi.org/10.1109/SECPRI.2003.1199337)
- **Blom for sensor networks.** Du, Deng, Han and Varshney, “A Pairwise Key Pre-distribution Scheme for Wireless Sensor Networks,” ACM CCS 2003. [doi:10.1145/948109.948118](https://doi.org/10.1145/948109.948118)
- **Elliptic curves on 8-bit processors.** Gura, Patel, Wander, Eberle and Shantz, “Comparing Elliptic Curve Cryptography and RSA on 8-bit CPUs,” CHES 2004, LNCS 3156. [doi:10.1007/978-3-540-28632-5_9](https://doi.org/10.1007/978-3-540-28632-5_9)
- **Blom’s threshold scheme.** Blom, “An Optimal Class of Symmetric Key Generation Systems,” EUROCRYPT ’84, LNCS 209, 1985. [doi:10.1007/3-540-39757-4_22](https://doi.org/10.1007/3-540-39757-4_22)
