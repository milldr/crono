/**
 * Playwright code generator for Cronometer food logging.
 *
 * Returns a code string that executes remotely via
 * kernel.browsers.playwright.execute(). The code has access to
 * `page`, `context`, and `browser` from the Playwright environment.
 */

import type { LogFoodEntry } from "./client.js";
import { buildDiaryNavHelpersCode } from "./diary-nav.js";
import { buildFoodDialogCode } from "./food-dialog.js";

/** Must match the date-step budget in getLogFoodTimeoutSec (automation/runner.ts). */
const MAX_LOG_FOOD_DATE_STEPS = 90;

/**
 * Generate Playwright code for logging a food to the Cronometer diary.
 *
 * Flow:
 *   navigate to #diary → (step to --date and verify the label) → right-click meal → "Add Food" → search food name →
 *   select result → set servings → "Add to Diary"
 */
export function buildLogFoodCode(entry: LogFoodEntry): string {
  const { name, meal, servings, date, source } = entry;

  const mealLabel = meal
    ? meal.charAt(0).toUpperCase() + meal.slice(1).toLowerCase()
    : "Uncategorized";

  const foodName = JSON.stringify(name);
  const servingCount = servings ?? 1;

  return `
    const foodName = ${foodName};
    const mealLabel = ${JSON.stringify(mealLabel)};
    const servingCount = ${servingCount};
    const targetDate = ${JSON.stringify(date ?? null)};
    const foodSource = ${JSON.stringify(source ?? null)};

    // Navigate to diary
    await page.goto('https://cronometer.com/#diary', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Verify we're logged in
    const url = page.url();
    if (url.includes('/login') || url.includes('/signin')) {
      return { success: false, error: 'Not logged in. Login may have failed.' };
    }

    ${buildDiaryNavHelpersCode()}

    // Navigate to the target date and verify the diary's date label. Never fall
    // through to logging on whatever day happens to be displayed.
    if (targetDate) {
      try {
        await waitForDiary();
        await goToDiaryDate(targetDate, null, ${MAX_LOG_FOOD_DATE_STEPS});
      } catch (e) {
        return { success: false, error: 'Could not open diary for ' + targetDate + ': ' + (e instanceof Error ? e.message : String(e)) + '. Nothing was logged.' };
      }
    }

    // Helper: find and click an element from a list of selectors
    async function clickFirst(selectors, description) {
      for (const sel of selectors) {
        try {
          const el = page.locator(sel).filter({ visible: true });
          if (await el.count() > 0) {
            await el.first().click({ timeout: 3000 });
            return true;
          }
        } catch {}
      }
      return false;
    }

${buildFoodDialogCode({ updateServingSize: true, verifyDialogDismissed: true, sourceVar: "foodSource" })}

    return { success: true };
  `;
}
