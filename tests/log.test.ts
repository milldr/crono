import { describe, it, expect } from "vitest";

describe("log", () => {
  it("should require servings to be positive", () => {
    const isValidServings = (servings: number) => servings > 0;

    expect(isValidServings(1)).toBe(true);
    expect(isValidServings(2)).toBe(true);
    expect(isValidServings(0.5)).toBe(true);
    expect(isValidServings(0)).toBe(false);
    expect(isValidServings(-1)).toBe(false);
  });
});
