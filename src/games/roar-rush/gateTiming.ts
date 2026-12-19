// The Pearl dance adds four seconds only inside the closed red gate.
// Keep the original delivery of the jump, impact, door and board count.
const originalMs = 1890;
const danceMs = 4000;
const start = 0.24;
const end = 0.31;
export const gateBeats = [0.13, 0.37, 0.61, 0.85];
export const entranceMs = (turbo: boolean) =>
  Math.round((originalMs + danceMs) * (turbo ? 975 / originalMs : 1));

export function gatePhase(fraction: number) {
  const elapsed = fraction * (originalMs + danceMs);
  if (elapsed < start * originalMs) return elapsed / originalMs;
  if (elapsed > end * originalMs + danceMs) return (elapsed - danceMs) / originalMs;
  const dance = (elapsed - start * originalMs) / (danceMs + (end - start) * originalMs);
  return start + (end - start) * dance;
}

export function dancePhase(beat: number) {
  return Math.min(1, Math.max(0, (beat - start) / (end - start)));
}
