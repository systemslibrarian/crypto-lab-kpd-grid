import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import 'crypto-lab-hidden-bit/experiments/style.css';
import { createKpdGame, EXERCISES, type ExerciseId, type KpdAnswer } from './challenge/kpd-game';
import { withReading } from './reading';

export const PYTHON_WORKED = `def lagrange(xs, x, p):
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
`;

export const PYTHON_CONTROL = `def recover(oracle) -> dict:
    # Control: a captured node's own key with u. A real key, of the wrong link.
    v = oracle.capture()
    if v["scheme"] == "eg":
        return {"key": list(v["captured"][0].values())[0]}
    p = v["p"]
    s = list(v["captured"])[0]
    u = v["target"][1]
    return {"key": sum(g * pow(u, j, p) for j, g in enumerate(v["captured"][s])) % p}
`;

export const PYTHON_STARTER = `def recover(oracle) -> dict:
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
`;

const starter = `async function recover(oracle) {
  const v = await oracle.capture();
  return { key: 0 };
}`;
const JS_CONTROL = `async function recover(oracle) {
  const v = await oracle.capture();
  return { key: 0 };
}`;

const apiHint = 'async function recover(oracle) returns { key }, a whole number from 0 to 2147483646. await oracle.capture() returns what the captured nodes stored.';
const pythonApiHint = 'def recover(oracle) -> dict: return {"key": int}. Call oracle.capture() once, with no arguments. Blom exercises return {"scheme": "blom", "p", "lambda", "ids", "captured", "target"}; the EG exercise returns {"scheme": "eg", "P", "k", "captured", "targetRings"}. Dictionary keys are strings.';

const QUICK_REFERENCE: readonly [string, string][] = [
  ['Follow the starter', 'Your function is <code>def recover(oracle) -&gt; dict</code>. It returns <code>{"key": ...}</code>: your answer for the key of the target link, a whole number.'],
  ['Synchronous functions', 'Call the oracle without <code>await</code>: <code>v = oracle.capture()</code>. A program that starts with <code>async def</code> must write <code>await oracle.capture()</code>.'],
  ['Return shapes', 'The view is a dict. Captured nodes are keyed by identifier as a string: <code>v["captured"]["5"]</code>. Work mod <code>v["p"]</code>; <code>pow(x, p - 2, p)</code> is an inverse.'],
  ['Bytes:', ''],
  ['Helpers:', ''],
  ['Compare bytes', ''],
];

function adaptQuickReference(panel: HTMLElement): void {
  const helpers = panel.querySelector<HTMLElement>('#student-python-helpers-help');
  if (helpers) {
    helpers.textContent = 'This game deals in whole numbers mod p and key identifiers, not bytes. The byte helpers the shared workspace offers are not needed here.';
    helpers.dataset.labReference = 'kpd-grid';
  }
  for (const item of panel.querySelectorAll<HTMLLIElement>('#student-python-reference li')) {
    const text = item.textContent ?? '';
    const match = QUICK_REFERENCE.find(([start]) => text.startsWith(start));
    if (!match) continue;
    if (match[1]) {
      item.innerHTML = match[1];
      item.dataset.labReference = 'kpd-grid';
    } else item.remove();
  }
}

const EXPLAIN: Readonly<Record<ExerciseId, { best: string; why: string }>> = {
  'blom-over': { best: 'Success 100%', why: 'Four captured columns g(s) = D·v(s) with λ = 3: v(u) is a combination of the four v(s) (Lagrange coefficients), so D·v(u) is the same combination of the captured columns, and the key follows. Every game is won.' },
  'blom-at': { best: 'Success 0% (one chance in p = 2^31 − 1)', why: 'Three columns with λ = 3: for every value of K(t, u) there is a symmetric D that stores exactly these three columns. The captured data says nothing about the key, so no program does better than a guess.' },
  'eg-ring': { best: 'Success about 26%, 1 − (1 − 30/1000)^10', why: 'The link key is public by identifier. It was captured when one of the ten rings holds it: each ring does so with probability 30/1000, independently of the target nodes. Otherwise the value is unknown and only a guess remains.' },
};

function exercise(id: ExerciseId): StudentExercise<KpdAnswer> {
  const ex = EXERCISES[id];
  const e = EXPLAIN[id];
  return {
    id,
    label: ex.label,
    description:
      ex.scheme === 'blom'
        ? `A network of eight nodes keyed with Blom's scheme over F_p, p = 2^31 − 1, λ = 3. You captured ${ex.captured} nodes and read what they stored. Recover the key of a link between two nodes you did not capture.`
        : 'A network keyed with Eschenauer–Gligor rings: 30 keys each from a pool of 1,000. You captured ten nodes and read their rings. Recover the key of a link between two nodes you did not capture.',
    inputHint: 'oracle.capture() returns the captured nodes’ stored data and the public data of the two target nodes.',
    apiHint,
    metric: {
      kind: 'recovery',
      explanation: 'Success rate = games in which your answer is the target link’s key ÷ games. Each game is a fresh network. The 95% interval is the Wilson interval.',
    },
    card: withReading('challenge', {
      construction: ex.label,
      game: 'Each game builds a real network: a fresh symmetric matrix D over F_p and fresh node identifiers for Blom, or fresh rings and key values for Eschenauer–Gligor. The captured nodes’ memory is handed to you in full.',
      budget: 'One call of oracle.capture() in each game.',
      predict: 'Before you run: in which exercise can you always recover the key, in which never, and in which sometimes — and how often?',
    }),
    starter,
    python: { starter: PYTHON_STARTER, apiHint: pythonApiHint },
    worked: {
      source: starter,
      pythonSource: PYTHON_WORKED,
      title: 'Interpolate the columns; look up the link key',
      prediction: e.best,
      explanation: e.why,
      extension: {
        source: JS_CONTROL,
        pythonSource: PYTHON_CONTROL,
        title: 'Control: a captured node’s own key',
        prediction: 'Success 0%.',
        explanation: 'The control answers with a key the captured memory really holds — but of a link that involves a captured node. Keys of links between uncaptured nodes are what capture must not reveal.',
      },
    },
    createGame: () => createKpdGame(id),
  };
}

export const kpdExercises: readonly StudentExercise<KpdAnswer>[] = (Object.keys(EXERCISES) as ExerciseId[]).map(exercise);

export function mountKpdChallenge(panel: HTMLElement): void {
  mountStudentWorkspace(panel, {
    exercises: kpdExercises,
    kind: 'Recover',
    level: 'Intermediate',
    goal: 'Capture sensor nodes and write a Python program that recovers the key of a link between two nodes you did not capture — and find out where Blom’s threshold and Eschenauer–Gligor’s rings let you.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro: 'Key predistribution loads keys into nodes before deployment, so capturing a node hands its memory to the attacker. Here you are that attacker. You read the captured memory and the public identifiers, and name the key of a link you were never part of.',
    rules: 'Your program calls oracle.capture() once, with no arguments, and returns {"key": int}. You win when it is the target link’s key. A second capture, an argument, a malformed answer, an error or a timeout stops the whole batch.',
    runtimeHint: 'Each game runs your program again from the start, on a fresh network. Python runs in a separate worker. A game that takes longer than 4 seconds stops the worker; the next Run starts a new one.',
    traceHint: 'The record shows, for each game, how many nodes were captured and the answer you gave.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Before running, predict the success rate of the worked program in each exercise.',
        'Run the starter, the worked program and the control on each exercise. Do the results match your predictions?',
        'Explain why three captured columns give nothing and four give everything, when λ = 3.',
        'Exhibit 05 draws both schemes at equal memory. Say which you would deploy where nodes are captured one at a time, and why.',
      ],
      handIn: 'Hand in your Python program, your predictions, the measured success rates with their intervals, and one paragraph on how each scheme fails under capture.',
      link: { href: 'https://github.com/systemslibrarian/crypto-lab-kpd-grid/blob/main/docs/attack-challenge.md', label: 'Instructor and student worksheet' },
    },
    defaultTrials: 16,
    maxTrials: 1000,
    pythonKit: { href: 'kpd-grid-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'kpd-grid-capture-experiment.json',
    onMount: adaptQuickReference,
  });
}
