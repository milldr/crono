import { describe, expect, it } from "vitest";
import {
  DEFAULT_MEAL,
  normalizeMealName,
  resolveMealLabel,
} from "../../src/utils/meal.js";

describe("meal names", () => {
  it("accepts any diary group name, including custom ones", () => {
    for (const name of [
      "Breakfast",
      "Snacks",
      "Snack Time 1",
      "Sweet Treat",
      "Uncategorized",
    ]) {
      expect(normalizeMealName(name)).toBe(name);
    }
  });

  it("collapses whitespace but keeps the user's casing", () => {
    expect(normalizeMealName("  snack   time 2 ")).toBe("snack time 2");
  });

  it("rejects blank names", () => {
    expect(normalizeMealName("")).toBeNull();
    expect(normalizeMealName("   ")).toBeNull();
  });

  it("defaults to Uncategorized", () => {
    expect(DEFAULT_MEAL).toBe("Uncategorized");
    expect(resolveMealLabel()).toBe("Uncategorized");
    expect(resolveMealLabel(null)).toBe("Uncategorized");
    expect(resolveMealLabel("  ")).toBe("Uncategorized");
    expect(resolveMealLabel("Sweet Treat")).toBe("Sweet Treat");
  });
});
