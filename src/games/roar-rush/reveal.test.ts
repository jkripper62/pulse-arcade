import { describe, it, expect, vi, afterEach } from 'vitest';
import { playFusion } from '../nova-ascent/fusion';
import { roarKey } from '../nova-ascent/fusionSession';
import { ROCKET_IDS, createRocketMulberry32 } from '../triple-rocket/math';
import { clearPartialTurn, hasPartialTurn, turnEffects, visibleBoards } from './reveal';
import { contactKey, danceStep, footfalls } from './motion';
import { entranceMs, gatePhase, dancePhase } from './gateTiming';

describe('Festival · simultaneous To The Moon turns', () => {
  it.each([1, 2, 3])(
    'one stop reveals every new lock on %i boards and the lions resolve the rest',
    (boards) => {
      const multipliers = new Set<number>();
      let both = false,
        idle = false;
      for (let seed = 1; seed <= 8; seed++) {
        const result = playFusion(
          10,
          { counts: [0, 0, 0], purple: [] },
          createRocketMulberry32(seed),
          undefined,
          { boards, active: [...ROCKET_IDS], grand: seed === 1 },
        );
        const original = JSON.stringify(result);
        for (const [cursor, frame] of result.frames.entries()) {
          const r = { ...result, cursor };
          const { passes, impacts } = turnEffects(r, false);
          expect([...turnEffects(r, true).impacts]).toEqual([...impacts]);
          if (passes.length === 2) {
            both = true;
            expect(passes.map((p) => p.ship)).toEqual(['green', 'purple']);
          }
          const waiting = new Set(impacts.keys());
          const initial = visibleBoards(r, waiting);
          frame.forEach((b, i) => {
            const prior = r.frames[cursor - 1]?.[i];
            if (prior?.left === 0) {
              idle = true;
              expect(b.totalCents).toBe(prior.totalCents);
              expect([...impacts.values()].some((hit) => hit.board === i)).toBe(false);
            }
            for (const j of b.newCells) expect(initial[i].cells[j]).toEqual(b.cells[j]);
            for (const boost of b.boosts) {
              multipliers.add(boost.mult);
              expect(initial[i].cells[boost.index]).toEqual(prior.cells[boost.index]);
            }
            const refill = !!b.left && !!b.newCells.length;
            expect(waiting.has(i + '-turns')).toBe(refill);
            expect(initial[i].left).toBe(refill ? (prior?.left ?? b.left) - 1 : b.left);
          });
          for (const pass of passes)
            for (const hit of pass.hits) {
              const key = contactKey(hit);
              expect(waiting.delete(key)).toBe(true);
              const view = visibleBoards(r, waiting);
              const strike = impacts.get(key)!;
              if (strike.kind === 'boost')
                expect(view[hit.board].cells[strike.index]?.cents).toBe(strike.after);
              else expect(view[hit.board].left).toBe(4);
            }
          expect(waiting.size).toBe(0);
          const complete = visibleBoards(r, waiting);
          expect(complete).toEqual(visibleBoards(r));
          complete.forEach((b, i) => {
            expect(b.cells).toEqual(frame[i].cells);
            expect(b.left).toBe(frame[i].left);
            expect(b.totalCents).toBe(frame[i].totalCents);
          });
        }
        expect(JSON.stringify(result)).toBe(original);
      }
      expect([...multipliers].sort()).toEqual([2, 3, 4]);
      expect(both).toBe(true);
      if (boards > 1) expect(idle).toBe(true);
    },
  );
  it('does not grant either lion on red-only rounds', () => {
    const r = playFusion(10, { counts: [9, 9, 9], purple: [] }, createRocketMulberry32(2), undefined, {
      boards: 2,
      active: ['red'],
    });
    expect(r.frames[0].map((b) => b.left)).toEqual([3, 3]);
    r.frames.forEach((_, cursor) => expect(turnEffects({ ...r, cursor }, false).passes).toEqual([]));
  });
  it('aligns drum beats and paw plants', () => {
    footfalls.forEach((at, i) => expect(danceStep(at)).toBe(i + 1));
  });
  it('adds four seconds at the pearl, keeping the original approach, impact and exit beats', () => {
    const ms = entranceMs(false);
    expect(ms).toBe(1890 + 4000);
    expect(entranceMs(true)).toBeLessThan(ms);
    expect(gatePhase(0)).toBe(0);
    expect(gatePhase((0.17 * 1890) / ms)).toBeCloseTo(0.17);
    expect(dancePhase(gatePhase((0.275 * 1890 + 2000) / ms))).toBeCloseTo(0.5);
    expect(gatePhase((0.36 * 1890 + 4000) / ms)).toBeCloseTo(0.36);
    expect(gatePhase(1)).toBe(1);
  });
});

describe('prior single-coin presentation saves', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('resolves only an existing partial turn for the matching cursor and game', () => {
    let saved: string | null = null;
    const r = {
      ...playFusion(10, { counts: [0, 0, 0], purple: [] }, createRocketMulberry32(2), undefined, {
        boards: 3,
        active: [...ROCKET_IDS],
      }),
      cursor: 0,
      id: 'pending',
      demo: false,
    };
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => (key === roarKey + '_reveal' ? saved : null),
      removeItem: () => {
        saved = null;
      },
    });
    saved = JSON.stringify({ id: r.id, cursor: 0, opened: 1 });
    expect(hasPartialTurn(r)).toBe(true);
    expect(hasPartialTurn({ ...r, id: 'other' })).toBe(false);
    expect(hasPartialTurn({ ...r, cursor: 1 })).toBe(false);
    clearPartialTurn(r);
    expect(hasPartialTurn(r)).toBe(false);
    saved = JSON.stringify({ id: r.id, cursor: -1, opened: 0 });
    expect(hasPartialTurn({ ...r, cursor: -1 })).toBe(true);
  });
});
