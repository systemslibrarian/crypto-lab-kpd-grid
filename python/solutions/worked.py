def lagrange(xs, x, p):
    # Coefficients c with v(x) = sum of c[i] * v(xs[i]) for v(s) = (1, s, ..., s^lambda).
    out = []
    for i, xi in enumerate(xs):
        num, den = 1, 1
        for j, xj in enumerate(xs):
            if j != i:
                num = num * (x - xj) % p
                den = den * (xi - xj) % p
        out.append(num * pow(den, p - 2, p) % p)
    return out


def recover(oracle) -> dict:
    v = oracle.capture()
    if v["scheme"] == "eg":
        # The link key is the smallest key identifier the two target rings share.
        a, b = v["targetRings"]
        link = min(set(a) & set(b))
        for ring in v["captured"]:
            if str(link) in ring:
                return {"key": ring[str(link)]}
        return {"key": 0}
    p, lam = v["p"], v["lambda"]
    ids = list(v["captured"])
    if len(ids) <= lam:
        return {"key": 0}  # lambda columns leave the key uniform: nothing beats a guess
    use = ids[: lam + 1]
    t, u = v["target"]
    # D v(u) is the same combination of the captured columns g(s) = D v(s).
    c = lagrange([int(s) for s in use], u, p)
    gu = [sum(c[i] * v["captured"][s][j] for i, s in enumerate(use)) % p for j in range(lam + 1)]
    return {"key": sum(g * pow(t, j, p) for j, g in enumerate(gu)) % p}
