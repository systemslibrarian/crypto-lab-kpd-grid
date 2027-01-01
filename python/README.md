# Key Predistribution Grid — Python kit

Capture sensor nodes and recover the key of a link you were never part of, in plain Python.

```bash
python run_game.py starters/server.py --exercise blom-over
python run_game.py solutions/worked.py --exercise eg-ring --trials 64
python -m unittest discover -s tests -v
```

Your program defines `def recover(oracle) -> dict:`. It calls `oracle.capture()`
once, with no arguments, and returns `{"key": int}`. You win when the answer is
the key of the target link between two nodes you did not capture.

As on the page, your program runs in a separate Python process. It receives an
oracle with the method `capture` and nothing else. A second capture, an
argument, a malformed answer, an exception or more than 4 seconds ends the
whole run.

## Exercises

- `blom-over`: Blom over F_p, p = 2^31 − 1, λ = 3, four nodes captured.
- `blom-at`: the same, three nodes captured.
- `eg-ring`: Eschenauer–Gligor rings of 30 keys from a pool of 1,000, ten rings captured.

## Files

- `labkit/game.py` — the game, implemented independently of the page from the
  same definitions (Blom columns g(s) = D·v(s); rings without replacement; the
  link key is the smallest shared identifier).
- `fixtures/cases.json` — the page's Blom worked example (p = 257) and nine games
  the page dealt, with the views each program saw; the tests check the kit's Blom
  code against the example and replay the games through the programs here.
- `starters/server.py` — one capture, then a guess.
- `solutions/worked.py` — interpolate the captured columns; look up the link key:
  success 1, 1/p and about 0.26.
- `solutions/control.py` — a captured node's own key: never a win.
