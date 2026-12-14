import { describe, it, expect } from "vitest";
import {
  buildDiaryNavHelpersCode,
  expectedDiaryLabels,
} from "../../src/kernel/diary-nav.js";

describe("expectedDiaryLabels", () => {
  it("labels today as Today", () => {
    expect(expectedDiaryLabels("2026-12-14", "2026-12-14")[0]).toBe("Today");
  });

  it("labels other days as zero-padded 'Mon DD'", () => {
    const labels = expectedDiaryLabels("2026-12-08", "2026-12-14");
    expect(labels).toContain("Dec 08");
    expect(labels).not.toContain("Today");
  });

  it("handles month and year boundaries", () => {
    expect(expectedDiaryLabels("2025-12-31", "2026-01-01")).toContain("Dec 31");
    expect(expectedDiaryLabels("2025-12-31", "2026-01-01")).toContain(
      "Yesterday"
    );
  });
});

describe("buildDiaryNavHelpersCode", () => {
  const code = buildDiaryNavHelpersCode();

  it("matches the day arrows by class regardless of tag", () => {
    expect(code).toContain('".diary-date-previous"');
    expect(code).toContain('".diary-date-next"');
    expect(code).not.toContain("i.diary-date-previous");
  });

  it("verifies the date label after navigating", () => {
    expect(code).toContain('".diary-date-btn"');
    expect(code).toContain("instead of");
  });

  it("throws when a click does not change the date", () => {
    expect(code).toContain("Diary date did not change");
  });

  it("is syntactically valid JavaScript", () => {
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
    expect(() => new AsyncFunction("page", code)).not.toThrow();
  });
});
