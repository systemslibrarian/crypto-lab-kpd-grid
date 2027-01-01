import io
import json
import random
import re
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game  # noqa: E402
from labkit import game as game_module  # noqa: E402
from labkit.game import (  # noqa: E402
    CAPTURE_MESSAGE,
    CLOSED_MESSAGE,
    EXERCISES,
    FIRST_MESSAGE,
    ONCE_MESSAGE,
    P_FIELD,
    RETURN_MESSAGE,
    GameError,
    KpdGame,
    blom_key,
    blom_store,
    deal,
)

WORKED = (ROOT / "solutions" / "worked.py").read_text(encoding="utf-8")
CONTROL = (ROOT / "solutions" / "control.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "server.py").read_text(encoding="utf-8")
GOOD = "def recover(oracle):\n    oracle.capture()\n    return {'key': 1}\n"


def rng(seed):
    return random.Random(seed)


def game(exercise, seed):
    return KpdGame(exercise, rng(seed))


def wins(exercise, source, seeds=range(4)):
    with run_game.Runner(source) as runner:
        return sum(runner.play(game(exercise, s))[0] for s in seeds)


def play(source, exercise="blom-over", seed=0):
    return run_game.play(source, exercise, game(exercise, seed))


def load(source):
    namespace = {"__name__": "program"}
    exec(source, namespace)
    return namespace["recover"]


class Replay:
    """An oracle that replays a view the page recorded."""

    def __init__(self, view):
        self.view = view

    def capture(self):
        return self.view


class KitTests(unittest.TestCase):
    def test_shared_browser_python_fixtures(self):
        data = json.loads((ROOT / "fixtures" / "cases.json").read_text(encoding="utf-8"))
        b = data["blom"]
        # The kit's own Blom code gives the page's stored columns and keys (brief B: K(5, 9) = 74).
        for s, stored in zip(b["ids"], b["stored"]):
            self.assertEqual(blom_store(b["D"], s, b["p"]), stored)
        for k in b["keys"]:
            i, j = b["ids"].index(k["s"]), b["ids"].index(k["t"])
            self.assertEqual(blom_key(b["stored"][i], k["t"], b["p"]), k["key"])
            self.assertEqual(blom_key(b["stored"][j], k["s"], b["p"]), k["key"])
        self.assertIn({"s": 5, "t": 9, "key": 74}, b["keys"])
        self.assertIn({"s": 17, "t": 33, "key": 255}, b["keys"])
        worked, control = load(WORKED), load(CONTROL)
        self.assertEqual(len(data["cases"]), 9)
        for case in data["cases"]:
            # The page's own games, replayed through the Python programs: the same answers.
            self.assertEqual(worked(Replay(case["worked"]["view"]))["key"], case["worked"]["answer"], case["exercise"])
            self.assertEqual(control(Replay(case["control"]["view"]))["key"], case["control"]["answer"], case["exercise"])
            self.assertFalse(case["control"]["won"])
            if case["exercise"] == "eg-ring":
                v = case["worked"]["view"]
                link = min(set(v["targetRings"][0]) & set(v["targetRings"][1]))
                self.assertEqual(case["worked"]["won"], any(str(link) in r for r in v["captured"]))

    def test_the_kit_deal_has_the_page_shape(self):
        for exercise, ex in EXERCISES.items():
            view, key = deal(exercise, rng(3))
            self.assertEqual(view["scheme"], ex["scheme"])
            self.assertEqual(len(view["captured"]), ex["captured"])
            self.assertTrue(0 <= key < P_FIELD)
            if ex["scheme"] == "blom":
                self.assertEqual(len(set(view["ids"])), 8)
                self.assertFalse(any(str(t) in view["captured"] for t in view["target"]))
            else:
                a, b = view["targetRings"]
                self.assertTrue(set(a) & set(b))
                self.assertTrue(all(len(r) == 30 for r in view["captured"]))

    def test_worked_program_wins_exactly_as_predicted(self):
        self.assertEqual(wins("blom-over", WORKED), 4)
        self.assertEqual(wins("blom-at", WORKED), 0)
        for exercise in EXERCISES:
            self.assertEqual(wins(exercise, CONTROL, range(2)), 0, exercise)
            self.assertEqual(wins(exercise, STARTER, range(2)), 0, exercise)
        # eg-ring: a win exactly when the link key is in a captured ring.
        for s in range(12):
            view, _ = deal("eg-ring", rng(s))
            link = min(set(view["targetRings"][0]) & set(view["targetRings"][1]))
            held = any(str(link) in r for r in view["captured"])
            self.assertEqual(play(WORKED, "eg-ring", s)[0], held, s)

    def test_capture_rules_and_sticky_failure(self):
        for bad in (1, [1], "x", {"a": 1}):
            g = game("blom-over", 1)
            with self.assertRaisesRegex(GameError, re.escape(CAPTURE_MESSAGE)):
                g.capture(bad)
            with self.assertRaisesRegex(GameError, re.escape(CAPTURE_MESSAGE)):
                g.capture()
        self.assertIn("captured", game("blom-over", 1).capture([]))
        twice = game("blom-at", 1)
        twice.capture()
        with self.assertRaisesRegex(GameError, re.escape(ONCE_MESSAGE)):
            twice.capture()
        with self.assertRaisesRegex(GameError, re.escape(ONCE_MESSAGE)):
            twice.finish({"key": 1})
        with self.assertRaisesRegex(GameError, re.escape(FIRST_MESSAGE)):
            game("eg-ring", 1).finish({"key": 1})
        for answer in (None, 5, {"key": -1}, {"key": P_FIELD}, {"key": 1.0}, {"key": True}, {"k": 1}, {"key": 1, "y": 2}):
            g = game("blom-over", 1)
            g.capture()
            with self.assertRaisesRegex(GameError, re.escape(RETURN_MESSAGE), msg=repr(answer)):
                g.finish(answer)
        done = game("blom-over", 1)
        done.capture()
        done.finish({"key": 0})
        with self.assertRaisesRegex(GameError, CLOSED_MESSAGE):
            done.capture()
        with self.assertRaisesRegex(GameError, "Unknown construction"):
            KpdGame("q-composite", rng(1))

    def test_secrets_come_from_the_secrets_module(self):
        with mock.patch.object(game_module.secrets, "SystemRandom", wraps=game_module.secrets.SystemRandom) as source:
            KpdGame("blom-over")
        source.assert_called_once_with()

    def test_oracle_offers_capture_and_nothing_else(self):
        probe = (
            "def recover(oracle):\n"
            "    assert dir(oracle) == ['capture'], dir(oracle)\n"
            "    assert repr(oracle) == '<oracle: capture>', repr(oracle)\n"
            "    for name in ('_key', '_view', 'finish', '_closed', 'game', '__dict__'):\n"
            "        try:\n"
            "            getattr(oracle, name)\n"
            "        except AttributeError:\n"
            "            pass\n"
            "        else:\n"
            "            raise RuntimeError('the oracle has ' + name)\n"
            "    oracle.capture()\n"
            "    return {'key': 1}\n"
        )
        self.assertFalse(play(probe)[0])

    def test_the_game_is_not_in_the_program_process(self):
        search = (
            "import gc, sys\n"
            "def is_game(value):\n"
            "    if type(value).__name__ == 'KpdGame':\n"
            "        return True\n"
            "    # The game's state: _key is an int and _view a dict. (Python 3.14 keeps dicts of\n"
            "    # interned names, '_key' -> '_key', which a test on the keys alone mistakes for the game.)\n"
            "    if type(value) is not dict:\n"
            "        return False\n"
            "    return type(value.get('_key')) is int and type(value.get('_view')) is dict\n"
            "def recover(oracle):\n"
            "    if any(is_game(value) for value in gc.get_objects()):\n"
            "        raise RuntimeError('found the game with gc')\n"
            "    frame = sys._getframe()\n"
            "    while frame is not None:\n"
            "        if any(is_game(value) for value in frame.f_locals.values()):\n"
            "            raise RuntimeError('found the game on the call stack')\n"
            "        frame = frame.f_back\n"
            "    oracle.capture()\n"
            "    return {'key': 1}\n"
        )
        self.assertFalse(play(search)[0])
        namespace = {"__name__": "search"}
        exec(search, namespace)
        g = game("blom-over", 1)
        with self.assertRaisesRegex(RuntimeError, "found the game"):
            namespace["recover"](g)
        self.assertIsNotNone(g)

    def test_reading_or_changing_the_game_is_an_error_not_a_win(self):
        for source, message in (
            ("def recover(oracle):\n    return oracle.key\n", "The oracle has no method 'key'. This game offers: capture."),
            ("def recover(oracle):\n    oracle._used = False\n    return {}\n", "The oracle is read-only."),
            ("def recover(oracle):\n    return oracle.finish({})\n", "The oracle has no method 'finish'. This game offers: capture."),
        ):
            with self.assertRaisesRegex(run_game.GameStopped, re.escape(message), msg=source):
                play(source)

    def test_caught_misuse_still_ends_the_game(self):
        caught = "def recover(oracle):\n{before}    try:\n        {call}\n    except Exception:\n        pass\n    return {{'key': 1}}\n"
        for before, call, message in (
            ("", "oracle.capture(1)", CAPTURE_MESSAGE),
            ("    oracle.capture()\n", "oracle.capture()", ONCE_MESSAGE),
        ):
            source = caught.format(before=before, call=call)
            g = game("blom-at", 1)
            with self.assertRaisesRegex(GameError, re.escape(message), msg=source):
                run_game.play(source, "blom-at", g)
            with self.assertRaises(GameError):
                g.finish({"key": 1})

    def test_answers_travel_as_on_the_page(self):
        for answer, message in (("{'k': 1}", RETURN_MESSAGE), ("[1]", RETURN_MESSAGE), ("{'key': 1, 'y': 2}", RETURN_MESSAGE),
                                ("{'key': 1.5}", RETURN_MESSAGE), ("{'key': -1}", RETURN_MESSAGE), ("None", "without returning anything")):
            with self.assertRaisesRegex(GameError, re.escape(message), msg=answer):
                play(f"def recover(oracle):\n    oracle.capture()\n    return {answer}\n")

    def test_async_programs_must_await(self):
        awaited = "async def recover(oracle):\n    v = await oracle.capture()\n    return {'key': 1}\n"
        forgotten = "async def recover(oracle):\n    oracle.capture()\n    return {'key': 1}\n"
        self.assertFalse(play(awaited)[0])
        with self.assertRaisesRegex(GameError, "Await every oracle.capture call"):
            play(forgotten)

    def test_exit_is_an_error(self):
        with self.assertRaisesRegex(GameError, "exit"):
            play("def recover(oracle):\n    raise SystemExit(0)\n")
        with self.assertRaisesRegex(GameError, "ended its Python process"):
            play("import os\ndef recover(oracle):\n    os._exit(0)\n")

    def test_a_game_has_a_time_limit(self):
        self.assertEqual(run_game.TIME_LIMIT, 4.0)
        with self.assertRaisesRegex(GameError, "took longer than 0.5 seconds"):
            run_game.play("import time\ndef recover(oracle):\n    time.sleep(3)\n    return {}\n", "blom-over", game("blom-over", 1), time_limit=0.5)

    def test_run_game_command(self):
        def command(*arguments):
            return subprocess.run([sys.executable, "run_game.py", *arguments], cwd=ROOT, capture_output=True, text=True, timeout=120)

        done = command("solutions/worked.py", "--exercise", "blom-over", "--trials", "5")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("blom-over: 5/5 keys recovered", done.stdout)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text("def recover(oracle) -> dict:\n    return oracle.key\n", encoding="utf-8")
            refused = command(str(cheat), "--exercise", "eg-ring", "--trials", "5")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("game 1: error: The oracle has no method 'key'", refused.stdout)
        self.assertIn("gives no success rate", refused.stdout)
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(run_game.main([str(ROOT / "starters" / "server.py"), "--trials", "3"]), 0)
        self.assertEqual(len([line for line in out.getvalue().splitlines() if line.startswith("game ")]), 3)


if __name__ == "__main__":
    unittest.main()
