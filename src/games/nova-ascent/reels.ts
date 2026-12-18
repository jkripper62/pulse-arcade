import { Group, type Texture, type Vector4 } from 'three';
import {
  ROCKET_ALL_SYMBOLS,
  isRocketTokenSymbol,
  type RocketGrid,
  type RocketFlyEvent,
  type RocketWinLine,
  type HoldAndWinState,
  type HoldCellState,
  type HoldRespinStepResult,
} from '../triple-rocket/math';
import { CoinLabels, prepareGems, ReelGlints, reelWell } from './reelArt';

interface SpinOptions {
  turbo?: boolean;
  anticipate?: boolean;
  onColumnStop?: (col: number) => void;
}
interface HoldOptions {
  suspense?: boolean;
  onCoinLock?: (cell: HoldCellState, lockedSoFar: number) => void;
  onBoost?: () => void;
  onCollector?: () => void;
  onGrand?: () => void;
}

const now = () => performance.now() / 1000;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const index = (c: number, r: number) => c * 3 + r;
const fusionStrip = ROCKET_ALL_SYMBOLS.filter((symbol) => symbol !== 'WHEEL');

// HUD, sound and the moving spotlight share the same four-beat maximum.
// A crowded fourth beat lights the remaining paid cells together. Idle review
// still visits each individual payline, including ones sharing the same Wild.
export const lineBeatCount = (count: number) => Math.min(4, count);
export const lineBeatMs = (count: number, turbo = false) =>
  count >= 4 ? (turbo ? 200 : 410) : turbo ? 265 : 480;

// Integral of a linear spool-up, constant advance and cubic brake. Ending on
// an integer pitch guarantees that all three final faces roll in from above.
function distance(t: number, duration: number, brake: number) {
  const ramp = 0.074;
  if (t < ramp) return (t * t) / (2 * ramp);
  const end = duration - brake;
  if (t <= end) return t - ramp / 2;
  const u = (t - end) / brake;
  return end - ramp / 2 + brake * (0.12 * u + 0.22 * (1 - (1 - u) ** 4));
}

function rebound(age: number) {
  return age < 0 || age > 0.36 ? 0 : Math.sin(age * 39) * Math.exp(-14 * age);
}
type Landing = { stop: number; brake: number; rate: number; steps: number; landed: boolean };
type BaseSpin = {
  start: number;
  target: RocketGrid;
  tracks: Landing[];
  options: SpinOptions;
};
type Respin = {
  start: number;
  target: HoldRespinStepResult;
  deadlines: Float32Array;
  last: number;
  locked: number;
  suspense: boolean;
  upgraded: boolean;
  options: HoldOptions;
};

export class NovaReels {
  readonly group = new Group();
  private readonly labels = new CoinLabels();
  private readonly well = reelWell();
  private readonly glints = new ReelGlints();
  private readonly lights: Vector4[] = this.well.material.uniforms.light.value;
  private readonly auras: Vector4[] = this.well.material.uniforms.aura.value;
  private readonly trace: Vector4 = this.well.material.uniforms.trace.value;
  private readonly path: Float32Array = this.well.material.uniforms.payline.value;
  private readonly gems: ReturnType<typeof prepareGems>;
  private readonly batches;
  private readonly reduce = matchMedia('(prefers-reduced-motion: reduce)');
  private grid: RocketGrid;
  private queuedValues: number[] | null = null;
  private values: number[] | null = null;
  private hold?: HoldAndWinState;
  private spin?: BaseSpin;
  private respin?: Respin;
  private impact = new Float64Array(15).fill(-10);
  private marked = new Uint8Array(15);
  private spotlight = new Uint8Array(15);
  private lines: RocketWinLine[] = [];
  private beatSeconds = 0;
  private passSeconds = 0;
  private currentCue = -1;
  private marking = false;
  private highlightedAt = 0;
  private done?: () => void;
  private dead = false;

  constructor(initialGrid: RocketGrid, atlas: Texture, grand: Texture) {
    this.grid = initialGrid;
    this.gems = prepareGems(atlas, grand, this.labels.map);
    this.batches = Object.values(this.gems);
    this.group.name = 'Nova · five reels';
    this.group.add(this.well, ...this.batches, this.glints);
    this.update(now());
  }

  // Staging values cannot change the visible outcome of the previous spin.
  // [] selects Fusion without adding fictitious values to the idle board.
  setFusionValues(values: number[] | null) {
    this.queuedValues = values?.slice() ?? null;
  }

  restoreFusionGrid(grid: RocketGrid, values: number[]) {
    this.skipCurrentSpin();
    this.exitHoldMode(grid);
    this.setFusionValues(values);
    this.applyValues();
  }

  private applyValues() {
    this.values = this.queuedValues;
    this.queuedValues = this.values ? [] : null;
    if (this.values?.some((amount) => amount > 0)) this.labels.setCrystals(this.values);
  }

  spinBaseGrid(grid: RocketGrid, options: SpinOptions = {}): Promise<void> {
    if (this.dead) return Promise.resolve();
    this.skipCurrentSpin();
    this.exitHoldMode();
    this.applyValues();
    const still = this.reduce.matches;
    const fast = options.turbo;
    const tick = 60 / 128 / (fast ? 8 : 4);
    const tracks = grid.map((_, c) => {
      const tease = c === 4 && options.anticipate ? (fast ? 0.42 : 1.15) : 0;
      const stop = still ? 0.12 : tick * (4 + c) + (tease ? tease - tick : 0);
      const brake = still ? 0.04 : tease || 0.065;
      const span = distance(stop, stop, brake);
      const steps = Math.max(4, Math.round(span * (fast ? 23 : 17)));
      return { stop, brake, steps, rate: steps / span, landed: false };
    });
    this.spin = { start: now(), target: grid, tracks, options };
    return new Promise((resolve) => {
      this.done = resolve;
    });
  }

  highlightWinLines(lines: RocketWinLine[], options: { turbo?: boolean; skip?: boolean } = {}) {
    this.clearHighlights();
    if (!lines.length) return 0;
    this.lines = lines;
    this.marking = true;
    const ms = lineBeatMs(lines.length, options.turbo);
    const duration = options.skip || this.reduce.matches ? 0 : ms * lineBeatCount(lines.length);
    this.beatSeconds = ms / 1000;
    this.passSeconds = duration / 1000;
    this.highlightedAt = now();
    for (const line of lines) {
      for (const p of line.positions) this.marked[index(p.col, p.row)] = 4;
    }
    return duration;
  }

  highlightRocketCells(events: RocketFlyEvent[]) {
    if (!events.length) return;
    this.marking = true;
    const t = now();
    if (!this.lines.length) this.highlightedAt = t;
    for (const e of events) {
      const i = index(e.col, e.row);
      this.marked[i] = e.id === 'purple' ? 1 : e.id === 'red' ? 2 : 3;
      this.impact[i] = t;
    }
  }

  clearHighlights() {
    this.lines = [];
    this.marked.fill(0);
    this.spotlight.fill(0);
    this.path.fill(-2);
    this.trace.set(0, 0, 0, 0);
    this.currentCue = -1;
    this.marking = false;
  }

  enterHoldMode(state: HoldAndWinState) {
    this.clearHighlights();
    this.values = null;
    for (const aura of this.auras) aura.set(0, 0, 0, 0);
    this.hold = state;
    this.labels.set(state);
    const t = now();
    state.cells.forEach((col, c) =>
      col.forEach((cell, r) => {
        this.impact[index(c, r)] = cell ? t + (c + r) * 0.032 : -10;
      }),
    );
  }

  updateHoldCoinValues(state: HoldAndWinState) {
    const t = now();
    state.cells.forEach((col, c) =>
      col.forEach((cell, r) => {
        if (cell && cell.mult !== this.hold?.cells[c][r]?.mult) this.impact[index(c, r)] = t;
      }),
    );
    this.hold = state;
    this.labels.set(state);
  }

  spinManualHoldStep(result: HoldRespinStepResult, options: HoldOptions = {}): Promise<void> {
    if (this.dead) return Promise.resolve();
    this.skipCurrentSpin();
    const old = this.hold;
    if (!old) {
      this.enterHoldMode(result.state);
      return Promise.resolve();
    }
    const deadlines = new Float32Array(15);
    const suspense = !!options.suspense || old.respinsLeft === 1 || old.lockedCount >= 12;
    const empty = 15 - old.lockedCount;
    let n = 0,
      last = 0;
    old.cells.forEach((col, c) =>
      col.forEach((cell, r) => {
        if (cell) return;
        const k = empty === 1 ? 1 : n / (empty - 1);
        const delay = (60 / 144) * (suspense ? 2.5 + 3 * k : 1 + n / 8);
        deadlines[index(c, r)] = this.reduce.matches ? 0.12 : delay;
        last = Math.max(last, deadlines[index(c, r)]);
        n++;
      }),
    );
    this.labels.set(result.state, old);
    this.respin = {
      start: now(),
      target: result,
      deadlines,
      last,
      locked: old.lockedCount,
      suspense,
      options,
      upgraded: false,
    };
    return new Promise((resolve) => {
      this.done = resolve;
    });
  }

  exitHoldMode(restoreGrid?: RocketGrid) {
    if (restoreGrid) this.grid = restoreGrid;
    this.clearHighlights();
    this.impact.fill(-10);
    this.hold = undefined;
  }

  skipCurrentSpin() {
    if (this.lines.length) {
      this.passSeconds = 0;
      this.highlightedAt = now();
    }
    if (!this.done) return;
    // Resolve from the same target and cue list even when no RAF has run.
    this.update(now(), true);
  }

  private finish() {
    this.spin = undefined;
    this.respin = undefined;
    const resolve = this.done;
    this.done = undefined;
    resolve?.();
  }

  private showPayline(phase: number, still: boolean) {
    const reveal = phase < this.passSeconds && !still;
    const cursor = reveal ? phase / this.beatSeconds : Math.max(0, phase - this.passSeconds) / 1.25;
    const n = Math.floor(cursor) % this.lines.length;
    const line = this.lines[n];
    const grouped = reveal && n === 3 && this.lines.length > 4;
    const cue = grouped ? this.lines.length : n;
    // Keep the beam on one real path. A union of segments could falsely
    // connect symbols from two different wins.
    if (this.currentCue !== cue) {
      this.currentCue = cue;
      this.path.fill(-2);
      for (const p of line.positions) this.path[p.col] = 2.5 - p.row;
      this.spotlight.fill(0);
      const end = grouped ? this.lines.length : n + 1;
      for (let k = n; k < end; k++) {
        for (const p of this.lines[k].positions) this.spotlight[index(p.col, p.row)] = 1;
      }
    }
    const progress = cursor % 1;
    const span = grouped ? 4 : line.positions.length - 1;
    const head = still ? 6 : (span * progress) / 0.53;
    const intensity = still ? 0.8 : reveal ? 1 : 0.68;
    const fade = this.lines.length > 1 && !still ? clamp((1 - progress) * 8) : 1;
    this.trace.set(head, intensity * fade, reveal ? 1 : 0, Math.min(3, n));
  }

  private drawBase(time: number, skip: boolean) {
    const spin = this.spin;
    const fusion = spin ? this.values !== null : this.queuedValues !== null;
    const symbols = fusion ? fusionStrip : ROCKET_ALL_SYMBOLS;
    const still = this.reduce.matches;
    const t = spin ? Math.max(0, time - spin.start) : 0;
    const last = spin?.tracks[4].stop ?? 0;
    const tease = !!spin?.options.anticipate && !still && !skip && t >= spin.tracks[3].stop && t < last;
    const phase = still ? 0 : Math.max(0, time - this.highlightedAt);
    if (this.lines.length) this.showPayline(phase, still);
    for (let c = 0; c < 5; c++) {
      const track = spin?.tracks[c];
      let travelled = 0,
        blur = 0;
      if (spin && track) {
        const arrived = skip || t >= track.stop;
        if (arrived) {
          travelled = track.steps;
          if (!track.landed) {
            track.landed = true;
            for (let r = 0; r < 3; r++) this.impact[index(c, r)] = skip ? -10 : spin.start + track.stop;
            spin.options.onColumnStop?.(c);
          }
        } else if (!still) {
          travelled = distance(t, track.stop, track.brake) * track.rate;
          blur = clamp(t / 0.074) * clamp((track.stop - t) / track.brake) ** 1.8;
        }
      }
      const whole = Math.floor(travelled);
      const frac = travelled - whole;
      const kick = still || skip || !track?.landed ? 0 : rebound(t - track.stop);
      const age = this.trace.x - c;
      const reveal = this.trace.z > 0;
      const sweep = reveal ? 0.22 + 0.78 * clamp(0.4 + age * 2.5) : 1;
      const wave = reveal && age > 0 && age < 1.55 ? Math.sin(Math.PI * (age / 1.55)) ** 2 : 0;
      for (let row = frac > 0 ? -1 : 0; row < 3; row++) {
        // Three exposed cells, and a fourth crossing the aperture during travel.
        const strip = whole - row;
        const fromEnd = (track?.steps ?? 0) - strip;
        const symbol =
          strip <= 0
            ? this.grid[c][-strip]
            : spin && fromEnd < 3
              ? spin.target[c][fromEnd]
              : symbols[(strip * 7 + c * 3) % symbols.length];
        // A completed legacy spin can remain in the outgoing strip when a
        // migrated save returns to the new game. Do not alter the saved grid.
        const id = fusion && strip <= 0 && symbol === 'WHEEL' ? 'FROG' : symbol;
        const i = index(c, row);
        // The same token may be sliding out and in on the same reel. Only
        // the stopped target may use the new spin's row-major value.
        const priced = (!track || track.landed) && isRocketTokenSymbol(id) && !!this.values?.[row * 5 + c];
        const mark = row < 0 ? 0 : this.marked[i];
        const paid = mark === 4;
        const focus = paid && (still || this.spotlight[i]) ? this.trace.y * sweep : 0;
        const hit = focus * wave;
        if (reveal && focus) this.glints.burst(c - 2, 1 - row, age / 2.2, i);
        let pulse = 0;
        if (paid) pulse = 0.25 + 0.57 * focus;
        else if (mark) pulse = still ? 0.8 : 0.65 + 0.35 * Math.cos(phase * 7 - c * 0.42);
        const flash = row < 0 || still ? 0 : clamp(1 - (time - this.impact[i]) / 0.3);
        const dim = tease && c < 4 ? 0.23 : this.marking && !mark ? 0.38 : 1;
        const y = 1 - row - frac - 0.118 * kick;
        const curl = blur * y;
        const turn = mark ? 0.1 * Math.sin(phase * 5) - 0.28 * hit : 0.025 * Math.sin(time * 1.65 + i);
        // Broad enamel icons stop just short of the next reel even on a hit.
        const zoom = 1 + Math.min(0.055, 0.034 * pulse + 0.06 * hit - 0.08 * kick);
        this.gems[id].place(
          c - 2,
          y,
          0.022 + 0.038 * pulse + 0.08 * hit - 0.042 * curl * curl,
          -0.29 * curl + 0.19 * hit,
          still ? 0 : turn,
          zoom,
          dim * (1 + 0.25 * pulse),
          blur,
          priced ? 15 + i : id === 'WHEEL' ? -2 : -1,
          flash + 0.54 * hit,
          kick,
          0.088 * hit * (i % 2 === 0 ? -1 : 1),
        );
        if (row >= 0) {
          const wild = id === 'WILD' && (!track || track.landed);
          const tint = mark && mark < 4 ? mark : wild ? 4 : 0;
          const tile = !track || track.landed ? this.gems[id].tile : 0;
          this.auras[i].set(tile, zoom, focus, hit);
          this.lights[i].set(tease && c === 4 ? 0.85 : pulse, tint, flash, dim);
        }
      }
    }
    if (spin && (skip || t >= last + (still ? 0 : spin.options.turbo ? 0.1 : 0.18))) {
      this.grid = spin.target;
      this.finish();
    }
  }

  private drawHold(time: number, skip: boolean) {
    const h = this.hold!;
    const step = this.respin;
    const still = this.reduce.matches;
    const elapsed = step ? Math.max(0, time - step.start) : 0;
    const sinceStop = step ? elapsed - step.last : 0;
    const slow = !!step?.suspense && !still && !skip && sinceStop < 0;
    const result = step?.target;
    for (let c = 0; c < 5; c++)
      for (let r = 0; r < 3; r++) {
        const i = index(c, r);
        const x = c - 2,
          y = 1 - r;
        const deadline = step?.deadlines[i] ?? 0;
        const rolling = deadline > 0 && !skip && elapsed < deadline;
        if (rolling) {
          this.lights[i].set(slow ? 0.73 : 0.22, 0, 0, 1);
          if (still) continue;
          const k = elapsed / deadline;
          const rotation = (1 - (1 - k) ** 1.45) * Math.ceil(deadline * 2.7) * Math.PI * 2;
          // Turn a blank medallion through its edge. Only a landed coin gets a value.
          this.gems.WHEEL.place(
            x,
            y,
            -0.02,
            0,
            rotation,
            0.64 + 0.32 * k,
            0.1 + 0.49 * k,
            0.55 * (1 - k),
            -1,
            0,
          );
          continue;
        }
        const cell = result?.state.cells[c][r] ?? h.cells[c][r];
        if (step && deadline > 0) {
          step.deadlines[i] = 0;
          if (cell) {
            this.impact[i] = skip ? -10 : step.start + deadline;
            step.options.onCoinLock?.(cell, ++step.locked);
          }
        }
        if (!cell) {
          this.lights[i].set(h.lockedCount === 14 ? 0.74 : 0.072, 0, 0, 1);
          continue;
        }
        const age = still ? 10 : time - this.impact[i];
        const boost = cell.boosted;
        const tint = cell.kind === 'collector' ? 2 : boost ? 1 : 0;
        const flash = age < 0 ? 0 : clamp(1 - age / 0.41);
        if (!skip && flash) this.glints.burst(x, y, age / 0.41, i);
        const dim = slow ? 0.5 : 1;
        this.lights[i].set(0.16 + 0.74 * flash, tint, flash, dim);
        this.gems.WHEEL.place(
          x,
          y,
          0.025 + 0.04 * flash,
          0.22 * rebound(age),
          0.45 * flash * flash,
          1 + 0.16 * rebound(age),
          dim,
          0,
          i,
          flash,
        );
      }
    if (!step || !result || (!skip && sinceStop < 0)) return;
    const boosted = result.boostedCoords.length > 0;
    const collect = result.collectorEvents.length > 0;
    if (!step.upgraded) {
      step.upgraded = true;
      this.hold = result.state;
      if (boosted) {
        this.labels.set(result.state);
        step.options.onBoost?.();
        for (const p of result.boostedCoords) this.impact[index(p.col, p.row)] = time;
      }
      if (collect) step.options.onCollector?.();
      if (result.grandHit) step.options.onGrand?.();
    }
    if (collect && !still && !skip) {
      for (const dst of result.collectorEvents) {
        for (const [n, src] of dst.sources.entries()) {
          const p = clamp((sinceStop - n * 0.012) / 0.39);
          if (p <= 0 || p >= 1) continue;
          const arc = Math.sin(p * Math.PI);
          const x = src.col - 2 + (dst.col - src.col) * p;
          const y = 1 - src.row + (src.row - dst.row) * p;
          this.gems.WHEEL.place(x, y + 0.28 * arc, 0.13 + 0.1 * arc, 0, p * 6.28, 0.22 * arc, 1.7, 0, -1, 1);
        }
      }
    }
    const hold = result.grandHit ? 0.78 : collect ? 0.59 : boosted ? 0.38 : 0.16;
    if (skip || still || sinceStop >= hold) this.finish();
  }

  update(time: number, skip = false) {
    if (this.dead) return;
    for (const mesh of this.batches) mesh.count = 0;
    this.glints.count = 0;
    if (this.hold) this.drawHold(time, skip);
    else this.drawBase(time, skip);
    this.glints.visible = this.glints.count > 0;
    if (this.glints.visible) this.glints.instanceMatrix.needsUpdate = true;
    const clock = this.reduce.matches ? 0 : time;
    this.well.material.uniforms.hold.value = !!this.hold;
    this.well.material.uniforms.time.value = clock;
    for (const mesh of this.batches) mesh.commit(clock);
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    this.finish();
    for (const mesh of [...this.batches, this.glints]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    this.labels.map.dispose();
    this.well.material.uniforms.halos.value.dispose();
    this.well.geometry.dispose();
    this.well.material.dispose();
    this.group.clear();
  }
}
