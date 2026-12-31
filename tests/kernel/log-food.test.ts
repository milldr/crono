import { describe, it, expect } from "vitest";
import { buildLogFoodCode } from "../../src/kernel/log-food.js";

describe("buildLogFoodCode", () => {
  it("should navigate to the diary page", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("cronometer.com/#diary");
  });

  it("should include the food name in search", () => {
    const code = buildLogFoodCode({ name: "Wendy's Chicken Sandwich" });
    expect(code).toContain("Wendy's Chicken Sandwich");
  });

  it("should right-click meal category", () => {
    const code = buildLogFoodCode({ name: "Test Food", meal: "Dinner" });
    expect(code).toContain("button: 'right'");
    expect(code).toContain('const mealLabel = "Dinner"');
    expect(code).toContain(".diary-group-title");
  });

  it("should default to Uncategorized when no meal provided", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("Uncategorized");
  });

  it("should keep custom diary group names as typed (matched case-insensitively)", () => {
    const code = buildLogFoodCode({
      name: "Test Food",
      meal: " Snack  Time 1 ",
    });
    expect(code).toContain('const mealLabel = "Snack Time 1"');
  });

  it("should click Add Food from context menu", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("Add Food");
    expect(code).toContain("addFoodClicked");
  });

  it("should retry right-click up to 3 times when context menu fails to appear", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("attempt < 3");
    expect(code).toContain("menuVisible");
    expect(code).toContain("Context menu did not appear");
  });

  it("should search in the food search bar", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("SEARCH");
    expect(code).toContain("foodName");
  });

  it("should use shared food dialog logging logic", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("dialog.querySelectorAll('tr')");
    expect(code).toContain("row.name === foodName");
    expect(code).toContain("servingCount !== 1");
  });

  it("should click Add to Diary", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("Add to Diary");
  });

  it("should default to 1 serving", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("servingCount = 1");
  });

  it("should handle custom servings", () => {
    const code = buildLogFoodCode({ name: "Test Food", servings: 2 });
    expect(code).toContain("servingCount = 2");
    expect(code).toContain("servingCount !== 1");
  });

  it("should check for login redirect", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("Not logged in");
  });

  it("should return success result", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("return { success: true }");
  });

  it("should fail with clear error when no results found", () => {
    const code = buildLogFoodCode({ name: "Test Food" });
    expect(code).toContain("No exact search result found");
  });
});

describe("buildLogFoodCode --date / --source", () => {
  it("does not navigate dates when no date is given", () => {
    const code = buildLogFoodCode({ name: "Egg" });
    expect(code).toContain("const targetDate = null;");
    expect(code).toContain("const foodSource = null;");
  });

  it("navigates to and verifies the target date before adding", () => {
    const code = buildLogFoodCode({ name: "Egg", date: "2026-12-10" });
    expect(code).toContain('const targetDate = "2026-12-10";');
    const nav = code.indexOf("await goToDiaryDate(targetDate");
    const add = code.indexOf("btn.click()");
    expect(nav).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(nav);
    expect(code).toContain("Nothing was logged.");
  });

  it("only selects a result row from the requested source", () => {
    const code = buildLogFoodCode({ name: "Banana, Raw", source: "CFCD" });
    expect(code).toContain('const foodSource = "CFCD";');
    expect(code).toContain(
      "const wantedSource = foodSource ? String(foodSource).toLowerCase() : null;"
    );
    expect(code).toContain("from source");
  });
});
