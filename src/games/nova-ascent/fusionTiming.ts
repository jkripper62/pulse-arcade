// Durations, not playback rates. The original Fusion sequence was already
// 1.25× in To The Moon. The receipt, win lock and 3D finale ran at 1×.
export const BONUS_STRETCH = 1.2;
export const BONUS_TIME = 1.25 * BONUS_STRETCH;
export const flybyRate = (turbo: boolean) => BONUS_TIME * (turbo ? 0.52 : 1);
export const introMs = (turbo: boolean) => BONUS_TIME * (turbo ? 1650 : 3200);
export const respinMs = (turbo: boolean) => BONUS_TIME * (turbo ? 260 : 680);
