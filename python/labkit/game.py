"""Native mirror of the Key Predistribution Grid Challenge: capture nodes, recover a link key.

For this classroom game only. This is an independent Python implementation of
the page's game (src/challenge/kpd-game.ts), written from the same definitions:

Blom (EUROCRYPT '84, in the form of Du et al., CCS 2003): a secret symmetric
(lambda + 1) x (lambda + 1) matrix D over F_p, public columns
v(s) = (1, s, ..., s^lambda), node s stores g(s) = D v(s), and the key of
s and t is g(s) . v(t). Here p = 2^31 - 1 and lambda = 3.

Eschenauer-Gligor (CCS 2002): rings of 30 distinct key identifiers from a pool
of 1,000; a link's key is the shared key with the smallest identifier.

python/fixtures/cases.json pins the page's Blom vectors and replays games the
page played through the programs here.
"""

import secrets

P_FIELD = 2**31 - 1
LAMBDA = 3
BLOM_NODES = 8
EG_POOL = 1000
EG_RING = 30
KEY_SPACE = 2**31 - 1

EXERCISES = {
    "blom-over": {"scheme": "blom", "captured": 4},
    "blom-at": {"scheme": "blom", "captured": 3},
    "eg-ring": {"scheme": "eg", "captured": 10},
}

# The same refusal texts as the page (src/challenge/kpd-game.ts).
CAPTURE_MESSAGE = "capture takes no arguments: call oracle.capture()."
ONCE_MESSAGE = "You already captured your nodes in this game: oracle.capture() runs once."
RETURN_MESSAGE = 'Return {"key": <a whole number from 0 to 2147483646>}.'
FIRST_MESSAGE = "Capture first: call oracle.capture()."
CLOSED_MESSAGE = "This game is already closed."


class GameError(Exception):
    """A fail-closed game contract violation."""


def vandermonde(s, lam, p):
    return [pow(s, i, p) for i in range(lam + 1)]


def blom_store(D, s, p):
    """g(s) = D v(s)."""
    v = vandermonde(s, len(D) - 1, p)
    return [sum(D[i][j] * v[j] for j in range(len(D))) % p for i in range(len(D))]


def blom_key(stored, t, p):
    """The key a node with column `stored` computes for its link with t."""
    v = vandermonde(t, len(stored) - 1, p)
    return sum(a * b for a, b in zip(stored, v)) % p


def random_symmetric(lam, p, rng):
    n = lam + 1
    D = [[0] * n for _ in range(n)]
    for i in range(n):
        for j in range(i, n):
            D[i][j] = D[j][i] = rng.randrange(p)
    return D


def draw_ring(pool, k, rng):
    """k distinct key identifiers from range(pool), sorted."""
    return sorted(rng.sample(range(pool), k))


def deal(exercise, rng=None):
    """One fresh network: (view, key)."""
    rng = rng or secrets.SystemRandom()
    ex = EXERCISES[exercise]
    if ex["scheme"] == "blom":
        ids = rng.sample(range(1, 1_000_001), BLOM_NODES)
        D = random_symmetric(LAMBDA, P_FIELD, rng)
        stored = [blom_store(D, s, P_FIELD) for s in ids]
        captured = {str(ids[i]): stored[i] for i in range(ex["captured"])}
        t, u = BLOM_NODES - 2, BLOM_NODES - 1
        key = blom_key(stored[t], ids[u], P_FIELD)
        view = {"scheme": "blom", "p": P_FIELD, "lambda": LAMBDA, "ids": ids, "captured": captured, "target": [ids[t], ids[u]]}
        return view, key
    values = {}

    def value_of(kid):
        if kid not in values:
            values[kid] = rng.randrange(KEY_SPACE)
        return values[kid]

    captured = []
    for _ in range(ex["captured"]):
        captured.append({str(kid): value_of(kid) for kid in draw_ring(EG_POOL, EG_RING, rng)})
    while True:
        a, b = draw_ring(EG_POOL, EG_RING, rng), draw_ring(EG_POOL, EG_RING, rng)
        shared = set(a) & set(b)
        if shared:
            break
    view = {"scheme": "eg", "P": EG_POOL, "k": EG_RING, "captured": captured, "targetRings": [a, b]}
    return view, value_of(min(shared))


class KpdGame:
    """One game with a sticky-failure oracle.

    Your program never receives this object: run_game.py gives it an oracle
    with the method capture and nothing else, as the page does.
    """

    def __init__(self, exercise="blom-over", rng=None):
        if exercise not in EXERCISES:
            raise GameError("Unknown construction.")
        self._exercise = exercise
        self._view, self._key = deal(exercise, rng)
        self._captures = 0
        self._closed = False
        self._failure = None

    def _fail(self, error):
        if self._failure is None:
            self._failure = error if isinstance(error, GameError) else GameError(str(error))
        raise self._failure

    def _check_open(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError(CLOSED_MESSAGE)

    def capture(self, argument=None):
        """capture() -> dict: what the captured nodes stored, and the public data."""
        self._check_open()
        try:
            if not (argument is None or argument == []):
                raise GameError(CAPTURE_MESSAGE)
            if self._captures >= 1:
                raise GameError(ONCE_MESSAGE)
            self._captures += 1
        except GameError as error:
            return self._fail(error)
        import copy
        return copy.deepcopy(self._view)

    def finish(self, answer):
        """Score once: True when the answer is the target link's key."""
        self._check_open()
        if not self._captures:
            self._fail(GameError(FIRST_MESSAGE))
        ok = type(answer) is dict and set(answer) == {"key"} and type(answer["key"]) is int and 0 <= answer["key"] < P_FIELD
        if not ok:
            self._fail(GameError(RETURN_MESSAGE))
        self._closed = True
        return answer["key"] == self._key
