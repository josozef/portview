import { describe, expect, it } from "vitest";

import { rampStep, VIZ_RAMP } from "./ramp";

describe("rampStep", () => {
  it("gives the largest value the darkest step", () => {
    expect(rampStep(50, 50)).toEqual({ bg: VIZ_RAMP[6], fg: "#ffffff" });
  });
  it("gives small values light steps with dark ink", () => {
    expect(rampStep(1, 50)).toEqual({ bg: VIZ_RAMP[0], fg: "var(--viz-ink)" });
  });
  it("scales in between", () => {
    expect(rampStep(25, 50).bg).toBe(VIZ_RAMP[3]);
    expect(rampStep(42, 50).fg).toBe("#ffffff");
  });
  it("never leaves the ramp", () => {
    expect(rampStep(0, 0).bg).toBe(VIZ_RAMP[0]);
    expect(rampStep(80, 50).bg).toBe(VIZ_RAMP[6]);
  });
});
