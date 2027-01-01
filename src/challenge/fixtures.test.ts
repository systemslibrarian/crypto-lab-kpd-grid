/**
 * Shared browser/Python fixtures: games the page dealt (fresh Blom matrices or
 * fresh rings), the view the worked program and the control saw, their answers
 * and whether they won; and the Blom worked example (brief B). The Python kit
 * replays the views through its own programs and must give the same answers, and
 * its own Blom code must give the same stored columns and keys.
 * Regenerate with WRITE_FIXTURES=1 npx vitest run src/challenge/fixtures.test.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISES, createKpdGame, type ExerciseId } from './kpd-game';
import { control, worked } from './strategies';
import { allKeys, fromMatrix } from '../blom/blom';
import { seededBytes } from '../testing/seeded';

const FILE = resolve('python/fixtures/cases.json');

async function record(id: ExerciseId, strategy: typeof worked, seed: number) {
  const game = await createKpdGame(id, seededBytes(seed));
  let view: unknown;
  const oracle = { capture: async () => (view = await game.oracles.capture([])) };
  const answer = await strategy(oracle);
  return { view, answer: answer.key, won: (await game.finish(answer)).won };
}

describe('shared browser/Python fixtures', () => {
  it('cases.json: dealt games, the view each program saw, its answer and the outcome; the Blom worked example', async () => {
    const D = [[60n, 163n, 52n], [163n, 114n, 215n], [52n, 215n, 251n]];
    const net = fromMatrix({ p: 257n, lambda: 2, ids: [5n, 9n, 17n, 33n, 40n, 77n] }, D);
    const blom = { p: 257, D: D.map((r) => r.map(Number)), ids: net.ids.map(Number), stored: net.stored.map((v) => v.map(Number)), keys: allKeys(net).map((k) => ({ s: Number(k.s), t: Number(k.t), key: Number(k.bySource) })) };
    if (process.env.WRITE_FIXTURES) {
      const cases = [];
      for (const id of Object.keys(EXERCISES) as ExerciseId[]) {
        for (const seed of [1, 2, 3]) {
          const w = await record(id, worked, seed);
          const c = await record(id, control, seed);
          cases.push({ exercise: id, seed, worked: w, control: c });
        }
      }
      writeFileSync(FILE, `${JSON.stringify({ blom, cases }, null, 1)}\n`);
    }
    const data = JSON.parse(readFileSync(FILE, 'utf8')) as { blom: typeof blom; cases: { exercise: ExerciseId; worked: { view: unknown; answer: number; won: boolean }; control: { view: unknown; answer: number; won: boolean } }[] };
    expect(data.blom).toEqual(blom);
    expect(data.blom.keys.find((k) => k.s === 5 && k.t === 9)?.key).toBe(74);
    expect(data.cases).toHaveLength(9);
    for (const c of data.cases) {
      const replay = { capture: async () => c.worked.view };
      expect((await worked(replay)).key, c.exercise).toBe(c.worked.answer);
      expect(c.control.won).toBe(false);
    }
    expect(data.cases.filter((c) => c.exercise !== 'eg-ring').map((c) => c.worked.won)).toEqual([true, true, true, false, false, false]);
  });
});
