def recover(oracle) -> dict:
    # Control: a captured node's own key with u. A real key, of the wrong link.
    v = oracle.capture()
    if v["scheme"] == "eg":
        return {"key": list(v["captured"][0].values())[0]}
    p = v["p"]
    s = list(v["captured"])[0]
    u = v["target"][1]
    return {"key": sum(g * pow(u, j, p) for j, g in enumerate(v["captured"][s])) % p}
