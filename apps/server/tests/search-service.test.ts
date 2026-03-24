import { describe, expect, it } from "vitest";

import { detectWorkMode, scoreByKeywords } from "../src/lib/heuristics.js";

describe("heuristics", () => {
  it("detects remote/hybrid/onsite modes", () => {
    expect(detectWorkMode("Remote EST")).toBe("remote");
    expect(detectWorkMode("Hybrid in NYC")).toBe("hybrid");
    expect(detectWorkMode("On-site in Boston")).toBe("onsite");
  });

  it("scores keyword matches", () => {
    const result = scoreByKeywords("Senior TypeScript Azure .NET engineer", ["TypeScript", ".NET", "Azure"]);
    expect(result.matches).toHaveLength(3);
    expect(result.score).toBeGreaterThan(0.4);
  });
});
