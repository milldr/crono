import { describe, it, expect } from "vitest";
import {
  buildFoodSearchCode,
  DEFAULT_SEARCH_LIMIT,
} from "../../src/kernel/food-search.js";
import { NO_RESULTS_CONFIRM_MS } from "../../src/kernel/food-dialog.js";

describe("buildFoodSearchCode", () => {
  it("embeds the query safely and defaults the limit", () => {
    const code = buildFoodSearchCode({ query: `Wendy's "Spicy" Chicken` });
    expect(code).toContain(JSON.stringify(`Wendy's "Spicy" Chicken`));
    expect(code).toContain(`const limit = ${DEFAULT_SEARCH_LIMIT};`);
  });

  it("uses the requested limit", () => {
    expect(buildFoodSearchCode({ query: "egg", limit: 3 })).toContain(
      "const limit = 3;"
    );
  });

  it("is read-only: never clicks Add to Diary", () => {
    const code = buildFoodSearchCode({ query: "egg" }).toLowerCase();
    expect(code).not.toContain("add to diary'");
    expect(code).not.toContain("btn.click");
    expect(code).not.toContain("add_to_diary");
  });

  it("closes the dialog with Escape even when reading fails", () => {
    const code = buildFoodSearchCode({ query: "egg" });
    expect(code).toMatch(/finally \{[\s\S]*Escape/);
  });

  it("ignores recent foods shown before the search runs", () => {
    const code = buildFoodSearchCode({ query: "egg" });
    expect(code).toContain("key !== before");
  });

  it("only reports no results once the empty state persists", () => {
    const code = buildFoodSearchCode({ query: "egg" });
    expect(code).toContain(
      `Date.now() - noResultsSince >= ${NO_RESULTS_CONFIRM_MS}`
    );
  });

  it("only reads a result's macros once the panel shows that food", () => {
    const code = buildFoodSearchCode({ query: "egg" });
    expect(code).toContain("s.name === name");
    expect(code).toContain("'Protein', 'Net Carbs', 'Fat'");
  });

  it("does not eval helper code in the page (CSP)", () => {
    expect(buildFoodSearchCode({ query: "egg" })).not.toContain("new Function");
  });
});
