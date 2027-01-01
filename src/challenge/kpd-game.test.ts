import { describe, expect, it, vi } from 'vitest';
import { CAPTURE_MESSAGE, CLOSED_MESSAGE, EXERCISES, FIRST_MESSAGE, ONCE_MESSAGE, RETURN_MESSAGE, createKpdGame, deal, type BlomView, type EgView, type ExerciseId } from './kpd-game';
import { control, worked } from './strategies';
import { seededBytes } from '../testing/seeded';

async function play(id: ExerciseId, strategy: typeof worked, seed: number): Promise<boolean> {
  const game = await createKpdGame(id, seededBytes(seed));
  return (await game.finish(await strategy(game.oracles as never))).won;
}

describe('The key predistribution Challenge', () => {
  it('the worked program wins exactly as predicted: blom-over always, blom-at never, eg-ring exactly when the link key was captured', async () => {
    for (const seed of [1, 2, 3]) {
      expect(await play('blom-over', worked, seed)).toBe(true);
      expect(await play('blom-at', worked, seed)).toBe(false);
    }
    let captured = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { view } = deal('eg-ring', seededBytes(seed));
      const v = view as EgView;
      const b = new Set(v.targetRings[1]);
      const link = Math.min(...v.targetRings[0].filter((x) => b.has(x)));
      const held = v.captured.some((ring) => String(link) in ring);
      captured += Number(held);
      expect(await play('eg-ring', worked, seed), `seed ${seed}`).toBe(held);
    }
    // Both outcomes occur among the 40 seeded games, so the check above tested both branches.
    expect(captured).toBeGreaterThan(0);
    expect(captured).toBeLessThan(40);
  });

  it('the control — a captured node’s own key — never wins', async () => {
    for (const id of Object.keys(EXERCISES) as ExerciseId[]) for (const seed of [4, 5]) expect(await play(id, control, seed), id).toBe(false);
  });

  it('the view: public identifiers, exactly the captured columns or rings, and two uncaptured targets', async () => {
    for (const id of ['blom-over', 'blom-at'] as const) {
      const v = deal(id, seededBytes(6)).view as BlomView;
      expect(v).toMatchObject({ scheme: 'blom', p: 2147483647, lambda: 3 });
      expect(new Set(v.ids).size).toBe(8);
      expect(Object.keys(v.captured)).toHaveLength(EXERCISES[id].captured);
      for (const col of Object.values(v.captured)) expect(col.every((x) => Number.isInteger(x) && x >= 0 && x < 2147483647)).toBe(true);
      expect(v.target.some((t) => String(t) in v.captured)).toBe(false);
      expect(v).not.toHaveProperty('D');
    }
    const e = deal('eg-ring', seededBytes(6)).view as EgView;
    expect(e.captured).toHaveLength(10);
    for (const ring of [...e.captured.map((r) => Object.keys(r).map(Number)), ...e.targetRings]) {
      expect(new Set(ring).size).toBe(30);
      expect(ring.every((x) => x >= 0 && x < 1000)).toBe(true);
    }
    expect(e.targetRings[0].some((x) => e.targetRings[1].includes(x))).toBe(true);
  });

  it('fails closed: arguments to capture, a second capture, an answer first, a malformed answer, sticky failure', async () => {
    for (const bad of [1, [1], 'x', { a: 1 }, null]) {
      const g = await createKpdGame('blom-over', seededBytes(1));
      await expect(g.oracles.capture(bad)).rejects.toThrow(CAPTURE_MESSAGE);
      await expect(g.oracles.capture([])).rejects.toThrow(CAPTURE_MESSAGE);
    }
    const ok = await createKpdGame('blom-over', seededBytes(1));
    await expect(ok.oracles.capture(undefined)).resolves.toBeTruthy();
    const twice = await createKpdGame('blom-at', seededBytes(1));
    await twice.oracles.capture([]);
    await expect(twice.oracles.capture([])).rejects.toThrow(ONCE_MESSAGE);
    await expect(twice.finish({ key: 1 })).rejects.toThrow(ONCE_MESSAGE);
    const early = await createKpdGame('eg-ring', seededBytes(1));
    await expect(early.finish({ key: 1 })).rejects.toThrow(FIRST_MESSAGE);
    for (const bad of [{ key: -1 }, { key: 2147483647 }, { key: 1.5 }, { key: '1' }, { k: 1 }, { key: 1, y: 2 }, null, 5]) {
      const g = await createKpdGame('blom-over', seededBytes(1));
      await g.oracles.capture([]);
      await expect(g.finish(bad as never)).rejects.toThrow(RETURN_MESSAGE);
    }
    const done = await createKpdGame('blom-over', seededBytes(1));
    await done.oracles.capture([]);
    await done.finish({ key: 0 });
    await expect(done.oracles.capture([])).rejects.toThrow(CLOSED_MESSAGE);
  });

  it('each game draws from crypto.getRandomValues by default, and a fresh game is a fresh network', async () => {
    const spy = vi.spyOn(crypto, 'getRandomValues');
    const a = await createKpdGame('blom-over');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    const b = await createKpdGame('blom-over');
    const va = (await a.oracles.capture([])) as unknown as BlomView;
    const vb = (await b.oracles.capture([])) as unknown as BlomView;
    expect(va.ids).not.toEqual(vb.ids);
    await expect(createKpdGame('nope' as ExerciseId)).rejects.toThrow('Unknown construction');
  });
});
