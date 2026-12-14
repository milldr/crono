import { describe, it, expect } from "vitest";
import { buildDiaryTargetsCode } from "../../src/kernel/diary.js";

describe("buildDiaryTargetsCode", () => {
  it("should navigate to the diary and check for login redirect", () => {
    const code = buildDiaryTargetsCode(["2026-02-10"]);
    expect(code).toContain("cronometer.com/#diary");
    expect(code).toContain("/login");
  });

  it("should include the requested dates", () => {
    const code = buildDiaryTargetsCode(["2026-02-10", "2026-02-09"]);
    expect(code).toContain('["2026-02-10","2026-02-09"]');
  });

  it("should navigate with verified date helpers, not the old <i> arrows", () => {
    const code = buildDiaryTargetsCode(["2026-02-10"]);
    expect(code).toContain("goToDiaryDate(date, current)");
    expect(code).toContain("waitForDiary()");
    expect(code).not.toContain("i.diary-date-previous");
  });

  it("should fail instead of returning data when navigation fails", () => {
    const code = buildDiaryTargetsCode(["2026-02-10"]);
    expect(code).toContain("return { success: false, error:");
  });

  it("should read targets from the Energy Summary 'X / Y unit' labels", () => {
    const code = buildDiaryTargetsCode(["2026-02-10"]);
    expect(code).toContain(".target-label-container");
    expect(code).toContain("net carbs");
  });
});
