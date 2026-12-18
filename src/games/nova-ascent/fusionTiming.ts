// Presentation only. Keep replay, WebGL, CSS and audio on the same clock.
// The old Turbo ratios and reduced-motion shortcuts stay intact.
export const BONUS_TIME = 1.25;
export const flybyRate = (turbo: boolean) => BONUS_TIME * (turbo ? 0.52 : 1);
export const introMs = (turbo: boolean) => BONUS_TIME * (turbo ? 1650 : 3200);
export const respinMs = (turbo: boolean) => BONUS_TIME * (turbo ? 260 : 680);
