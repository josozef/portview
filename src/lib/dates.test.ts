import { describe, expect, it } from "vitest";

import { marketDate } from "./dates";

describe("marketDate", () => {
  it("rolls a weekend back to Friday", () => {
    expect(marketDate(new Date("2026-11-29T10:30:00Z"))).toBe("2026-11-27"); // Sunday
  });
  it("uses the previous trading day before the close", () => {
    expect(marketDate(new Date("2026-12-01T10:30:00Z"))).toBe("2026-11-30"); // Tue 5:30 AM ET
    expect(marketDate(new Date("2026-11-30T10:30:00Z"))).toBe("2026-11-27"); // Mon 5:30 AM ET → Fri
  });
  it("uses today after the 4 PM ET close", () => {
    expect(marketDate(new Date("2026-12-01T21:30:00Z"))).toBe("2026-12-01"); // Tue 4:30 PM ET
  });
});
