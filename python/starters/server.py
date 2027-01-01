def recover(oracle) -> dict:
    # One capture per game.
    v = oracle.capture()
    # Blom exercises (v["scheme"] == "blom"):
    #   v["p"], v["lambda"]: the field F_p and the threshold.
    #   v["ids"]: every node identifier (public).
    #   v["captured"][s]: what node s stored, g(s) = D v(s), as a list of lambda + 1 numbers
    #     (s is the identifier as a string).
    #   v["target"]: [t, u], two nodes you did not capture. Their key is g(t) . v(u).
    # Eschenauer-Gligor exercise (v["scheme"] == "eg"):
    #   v["captured"]: one dict per captured ring, key identifier (as a string) -> key value.
    #   v["targetRings"]: the key identifiers of the two target nodes.
    #   Their link key is the shared key with the smallest identifier.
    # TODO: recover the key. This guesses.
    return {"key": 0}
