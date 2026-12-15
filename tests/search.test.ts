import { describe, it, expect } from "vitest";
import {
  findAmbiguousNames,
  formatSearchResultMacros,
} from "../src/commands/search.js";
import type { FoodSearchResult } from "../src/automation/types.js";

const result = (over: Partial<FoodSearchResult> = {}): FoodSearchResult => ({
  name: "Chicken Breast, Boneless, Skinless, Raw",
  source: "USDA",
  serving: "100 g",
  calories: 120,
  protein: 22.5,
  netCarbs: 0,
  fat: 2.6,
  ...over,
});

describe("formatSearchResultMacros", () => {
  it("formats macros with the serving they apply to", () => {
    expect(formatSearchResultMacros(result())).toBe(
      "120 kcal | P 22.5g | NC 0g | F 2.6g per 100 g"
    );
  });

  it("shows unknown values as ? rather than zero", () => {
    expect(formatSearchResultMacros(result({ calories: null }))).toContain(
      "? kcal"
    );
  });

  it("includes alcohol when present", () => {
    expect(formatSearchResultMacros(result({ alcohol: 14 }))).toContain(
      "Alc 14g"
    );
  });

  it("shows the per-result error", () => {
    expect(
      formatSearchResultMacros(result({ error: "Could not read macros: x" }))
    ).toBe("Could not read macros: x");
  });
});

describe("findAmbiguousNames", () => {
  it("flags names that appear more than once", () => {
    const names = findAmbiguousNames([
      result({ name: "Kirkland, Chicken Breast", source: "CRDB" }),
      result({ name: "Aldi, Chicken Breast", source: "CRDB" }),
      result({ name: "Kirkland, Chicken Breast", source: "NCCDB" }),
    ]);
    expect([...names]).toEqual(["Kirkland, Chicken Breast"]);
  });
});
