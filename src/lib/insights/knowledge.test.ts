import { describe, expect, it } from "vitest";
import { vi } from "vitest";
vi.mock("server-only", () => ({}));

import { loadKnowledge } from "./knowledge";

describe("loadKnowledge", () => {
  it("returns both files and their combined version", async () => {
    const k = await loadKnowledge();
    expect(k.text).toContain("# Conventional Playbook");
    expect(k.text).toContain("# High Performers");
    expect(k.version).toBe("2026-12-05+2026-12-05");
  });
});
