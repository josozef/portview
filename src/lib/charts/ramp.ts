/** The logo-green ramp, light to dark (CSS variables in globals.css). */
export const VIZ_RAMP = [1, 2, 3, 4, 5, 6, 7].map((n) => `var(--viz-${n})`);

/**
 * Sequential shade for a share: the largest value gets the darkest step. Steps 5 and 6 are
 * dark enough for white text; lighter steps use the dark green ink.
 */
export function rampStep(value: number, max: number): { bg: string; fg: string } {
  const k = max > 0 ? Math.max(0, Math.min(6, Math.round((value / max) * 6))) : 0;
  return { bg: VIZ_RAMP[k], fg: k >= 5 ? "#ffffff" : "var(--viz-ink)" };
}
