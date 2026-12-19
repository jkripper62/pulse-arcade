import { type FusionFrame, type FusionOutcome } from '../nova-ascent/fusion';
import { roarKey } from '../nova-ascent/fusionSession';
import { echoPass, prismPass, type RocketPass } from '../nova-ascent/prismMotion';
import { contactKey } from './motion';

type Source = Pick<FusionOutcome, 'active' | 'frames'> & { cursor: number };
export type Impact =
  | { kind: 'refill'; board: number; turns: number }
  | { kind: 'boost'; board: number; index: number; mult: number; before: number; after: number };

// Match To The Moon's flight order and timing. Targets are already part of the
// same draw as the new locks. Neither the flight nor a tap can roll another one.
export function turnEffects(r: Source, fast: boolean) {
  const frame = r.frames[r.cursor];
  const passes: RocketPass[] = [];
  const impacts = new Map<string, Impact>();
  if (r.active.includes('green')) {
    const green = echoPass(frame, fast, 0);
    if (green) {
      passes.push(green);
      for (const hit of green.hits) {
        impacts.set(contactKey(hit), { kind: 'refill', board: hit.board, turns: frame[hit.board].left });
      }
    }
  }
  if (r.active.includes('purple')) {
    const purple = prismPass(frame, fast, 0);
    if (purple) {
      passes.push(purple);
      for (const hit of purple.hits) {
        const { board, index, mult } = hit;
        impacts.set(contactKey(hit), {
          kind: 'boost',
          board,
          index,
          mult,
          before: r.frames[r.cursor - 1][board].cells[index]!.cents,
          after: frame[board].cells[index]!.cents,
        });
      }
    }
  }
  return { passes, impacts };
}

// All new coins land at once. Hold back only the unreached lion targets,
// including their contributions to the pot. Never modify a saved snapshot.
export function visibleBoards(r: Source, waiting: ReadonlySet<string> = new Set()): FusionFrame {
  return r.frames[r.cursor].map((board, i) => {
    const previous = r.frames[r.cursor - 1]?.[i];
    const cells = board.cells.slice();
    let totalCents = board.totalCents;
    const marks = new Map<number, (typeof board.boosts)[number]>();
    for (let turn = 0; turn <= r.cursor; turn++) {
      for (const boost of r.frames[turn][i].boosts) {
        const j = boost.index;
        if (turn === r.cursor && waiting.has(i + '-' + j)) {
          const old = previous.cells[j]!;
          totalCents -= cells[j]!.cents - old.cents;
          cells[j] = old;
        } else marks.set(j, boost);
      }
    }
    const left = waiting.has(i + '-turns') ? Math.max(0, (previous?.left ?? board.left) - 1) : board.left;
    return { ...board, cells, totalCents, left, boosts: [...marks.values()] };
  });
}

// The old per-coin UI wrote a bookmark for the frame *after* cursor.
// Finish only a frame already in progress, never start the next respin.
type SavedRound = Source & { id: string; demo: boolean };
const marker = roarKey + '_reveal';
const store = (r: SavedRound) => (r.demo ? sessionStorage : localStorage);
export function hasPartialTurn(r: SavedRound) {
  try {
    const m = JSON.parse(store(r).getItem(marker) ?? 'null');
    return (
      m?.id === r.id &&
      m.cursor === r.cursor &&
      r.cursor + 1 < r.frames.length &&
      Number.isInteger(m.opened) &&
      (m.opened > 0 || (r.cursor === -1 && m.opened === 0))
    );
  } catch {
    return false;
  }
}
export function clearPartialTurn(r: SavedRound) {
  if (hasPartialTurn(r)) store(r).removeItem(marker);
}
