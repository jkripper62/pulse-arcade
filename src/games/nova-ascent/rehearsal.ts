import type { RocketGrid } from '../triple-rocket/math';
import type { TriadFixture } from './triad';

// Imported by DEV only. These outcomes run through the same timeline as play,
// in a separate sessionStorage-backed rehearsal with no wallet access.
const boards = [
  [200, 500, 500, 500, 200, 300, 1000, 600, 200],
  [1000, 500, 800, 1200, 500, 500, 1500, 1000, 500],
  [200, 400, 300, 1000, 200, 400, 300, 400, 300],
];
const grid: RocketGrid = [
  ['FAN', 'A', 'K'],
  ['DRUM', 'A', 'Q'],
  ['K', 'A', 'FAN'],
  ['ROCKET_RED', 'Q', 'ROCKET_PURPLE'],
  ['A', 'ROCKET_GREEN', 'K'],
];
const blank: RocketGrid = [
  ['A', 'K', 'J'],
  ['Q', 'FAN', 'ROCKET_PURPLE'],
  ['K', 'A', 'FAN'],
  ['J', 'Q', 'K'],
  ['A', 'K', 'J'],
];
function make(counts: number[], changes: TriadFixture = {}) {
  return { counts, seed: 3388, mult: 8, boards, grids: [grid], free: 10, ...changes };
}
export const rehearsals: [string, TriadFixture][] = [
  ['PRISM ×8', make([11, 1, 3])],
  ['VORTEX · 3', make([1, 11, 3])],
  ['ECHO · 16', make([0, 0, 11], { free: 16 })],
  ['SUPER NOVA · 3', make([11, 11, 11])],
  ['ALL + HOLD', make([11, 11, 11], { hold: true })],
  ['PRISM ×2', make([11, 1, 2], { mult: 2 })],
  ['PRISM ×25', make([11, 1, 2], { mult: 25 })],
  ['PRISM · BANK', make([11, 0, 0], { grids: [blank] })],
  ['ECHO · QUEUE', make([10, 10, 11], { grids: [grid, grid] })],
  ...[1, 2].map((count): [string, TriadFixture] => [
    'VORTEX · ' + count,
    make([0, 11, 0], { boards: boards.slice(0, count) }),
  ]),
  ...Array.from({ length: 11 }, (_, i): [string, TriadFixture] => [
    'FREE · ' + (i + 10),
    make([0, 0, 11], { free: i + 10 }),
  ]),
];
