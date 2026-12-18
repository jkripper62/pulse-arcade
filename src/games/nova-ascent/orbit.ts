// Presentation only. Angles in degrees increase clockwise from the fixed nose at twelve o'clock.
export const orbitOptions = {
  red: [1, 2, 3],
  green: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
} as const;

export type OrbitColor = keyof typeof orbitOptions;

export function wheelMotion(color: OrbitColor, value: number) {
  const options: readonly number[] = orbitOptions[color];
  const index = options.indexOf(value);
  if (index < 0) throw new RangeError('Invalid NOVA wheel outcome');
  const step = 360 / options.length;
  // Three full circuits plus the distance to the selected sector's centre.
  return { step, target: 4 * 360 - index * step };
}

// Integrate a smooth acceleration, a short cruise and a quadratic coast to rest.
// There is no end bounce. Tick boundaries and the highlighted wedge use this same angle.
export function wheelProgress(t: number) {
  if (t <= 0 || t >= 1) return Math.min(1, Math.max(0, t));
  const accel = 0.17;
  const coast = 0.6;
  const end = 1 - coast;
  const distance = end - accel / 2 + coast / 3;
  if (t < accel) {
    const x = t / accel;
    return (accel * x ** 3 * (1 - x / 2)) / distance;
  }
  if (t < end) return (t - accel / 2) / distance;
  return 1 - (1 - t) ** 3 / (3 * coast ** 2) / distance;
}

export const wheelTick = (angle: number, step: number) => Math.floor(angle / step + 0.5);

const centsFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const prize = (cents: number) => centsFormat.format(cents / 100);

export function boardPrize(values: readonly number[], opened: readonly number[]) {
  return Array.from(new Set(opened)).reduce((sum, i) => sum + values[i], 0);
}

export type Point = { x: number; y: number };
export function cometPosition(from: Point, to: Point, bend: Point, t: number) {
  // Peak bend is the offset of the curve's midpoint from the line joining its anchors.
  const k = 4 * t * (1 - t);
  return { x: from.x + (to.x - from.x) * t + bend.x * k, y: from.y + (to.y - from.y) * t + bend.y * k };
}
