import { describe, it, expect } from "vitest";
import {
  buildAutoLoginCode,
  buildLoginCheckCode,
  buildNavigateToLoginCode,
} from "../../src/kernel/login.js";

describe("buildLoginCheckCode", () => {
  it("should navigate to /#diary", () => {
    const code = buildLoginCheckCode();
    expect(code).toContain("cronometer.com/#diary");
  });

  it("should check for login redirect", () => {
    const code = buildLoginCheckCode();
    expect(code).toContain("/login");
    expect(code).toContain("loggedIn");
  });

  it("should not trust the diary URL when login UI is shown", () => {
    const code = buildLoginCheckCode();
    expect(code).toContain("loginPresented");
    expect(code).toContain("hasLoginInput");
    expect(code).toContain("hasLoginAction");
  });

  it("should require actual diary UI before treating the session as logged in", () => {
    const code = buildLoginCheckCode();
    expect(code).toContain("diaryPresented");
    expect(code).toContain(".diary-date-previous");
    // Arrows are <button>s now; never require the old <i> markup.
    expect(code).not.toContain("i.diary-date-previous");
    // Energy Summary renders "Energy 3090 (-197.8 net) / 3037 kcal".
    expect(code).toContain("Energy\\s+[\\d.,]+[^\\n]*kcal");
  });

  it("should return a result object", () => {
    const code = buildLoginCheckCode();
    expect(code).toContain("return {");
    expect(code).toContain("success: true");
  });
});

describe("buildNavigateToLoginCode", () => {
  it("should navigate to login page", () => {
    const code = buildNavigateToLoginCode();
    expect(code).toContain("cronometer.com/login");
  });
});

describe("buildAutoLoginCode", () => {
  it("should navigate directly to the login page", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("cronometer.com/login/");
  });

  it("should not depend on clicking the marketing homepage login link", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    // The homepage link often fails to navigate, and clicking it suppressed
    // the direct-navigation fallback.
    expect(code).not.toContain("loginLinkSelectors");
    expect(code).not.toContain("clickedLogin");
  });

  it("should fill email field", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("user@test.com");
    expect(code).toContain("emailSelectors");
  });

  it("should fill password field", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("password123");
    expect(code).toContain("passSelectors");
  });

  it("should click submit button", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("submitSelectors");
    expect(code).toContain("el.first().click({ timeout: 5000 })");
  });

  it("should dismiss Cookiebot before submitting login", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("dismissCookieConsent");
    expect(code).toContain("#CybotCookiebotDialog");
    expect(code).toContain('button:has-text("OK")');
  });

  it("should bound each submit click attempt", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("el.first().click({ timeout: 5000 })");
  });

  it("should verify login by checking URL", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("loggedIn");
    expect(code).toContain("/login");
  });

  it("should reject login success if login UI is still shown", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("loginPresented");
    expect(code).toContain("!loginPresented");
  });

  it("should confirm login with a positive diary signal", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("diaryPresented");
    expect(code).toContain("diary-date-previous");
    expect(code).toContain("diaryPresented || !loginPresented");
  });

  it("should let the app shell settle before verifying", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    // A 500ms wait raced the GWT boot and failed successful logins.
    expect(code).not.toContain("waitForTimeout(500)");
  });

  it("should return a result object", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain("return {");
    expect(code).toContain("success");
    expect(code).toContain("loggedIn");
  });

  it("should safely escape special characters in credentials", () => {
    const code = buildAutoLoginCode(
      "user@test.com",
      "p@ss\"word\\with'special<chars>"
    );
    expect(code).toContain("p@ss");
    expect(code).not.toContain('fill("p@ss"word');
  });

  it("should include fallback selectors for email input", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain('input[name="username"]');
    expect(code).toContain('input[type="email"]');
  });

  it("should include fallback selectors for password input", () => {
    const code = buildAutoLoginCode("user@test.com", "password123");
    expect(code).toContain('input[name="password"]');
    expect(code).toContain('input[type="password"]');
  });
});
