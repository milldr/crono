/**
 * Diary group (meal) name handling.
 *
 * Cronometer lets users rename and add diary groups (e.g. "Snack Time 1",
 * "Sweet Treat"), so crono does not keep a whitelist. A meal is any non-empty
 * name; the browser automation resolves it against the diary's actual
 * `.diary-group-title` headers (exact, case-insensitive) and fails with the
 * list of available groups when it does not exist.
 */

export const DEFAULT_MEAL = "Uncategorized";

/** Collapse internal whitespace and trim. Returns null for blank input. */
export function normalizeMealName(meal: string): string | null {
  const normalized = meal.replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized : null;
}

/** The diary group label to target, defaulting to Uncategorized. */
export function resolveMealLabel(meal?: string | null): string {
  return (meal && normalizeMealName(meal)) || DEFAULT_MEAL;
}

export const INVALID_MEAL_MESSAGE =
  "Meal name cannot be empty. Use the name of one of your Cronometer diary groups (e.g. Breakfast, Dinner).";
