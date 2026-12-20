import * as p from "@clack/prompts";
import { getCredential } from "../credentials.js";
import { buildAddCustomFoodCode } from "../kernel/add-custom-food.js";
import { buildBiometricsCode } from "../kernel/biometrics.js";
import { buildDiaryTargetsCode } from "../kernel/diary.js";
import {
  buildFoodSearchCode,
  DEFAULT_SEARCH_LIMIT,
} from "../kernel/food-search.js";
import { buildLogFoodCode } from "../kernel/log-food.js";
import { buildRecipesCode } from "../kernel/recipes.js";
import {
  buildAutoLoginCode,
  buildLoginCheckCode,
  buildNavigateToLoginCode,
} from "../kernel/login.js";
import { buildQuickAddCode } from "../kernel/quick-add.js";
import type {
  AutomationClient,
  AutomationRuntime,
  AutomationRuntimeFactory,
  BiometricEntry,
  CustomFoodEntry,
  DiaryTargetsData,
  FoodSearchData,
  FoodSearchQuery,
  FoodSearchResult,
  LogFoodEntry,
  MacroEntry,
  PlaywrightExecutionResponse,
  RecipeData,
} from "./types.js";

const QUICK_ADD_SECONDS_PER_MACRO = 150;
const QUICK_ADD_SETUP_TIMEOUT_SEC = 60;
const QUICK_ADD_SECONDS_PER_DATE_STEP = 2;
const MAX_QUICK_ADD_DATE_STEPS = 90;
const AUTO_LOGIN_TIMEOUT_SEC = 120;
const LOG_FOOD_BASE_TIMEOUT_SEC = 180;
const SEARCH_SETUP_TIMEOUT_SEC = 60;
const SEARCH_SECONDS_PER_RESULT = 15;

/**
 * Quick-add logs every macro through a separate food-search dialog. A fixed
 * 60-second timeout can therefore save the first macro and abort while adding
 * the next one, leaving a partial (and unsafe to retry) diary entry.
 *
 * Allow one minute to load and prepare the diary, two and a half minutes per
 * macro (each macro may re-open the Add Food dialog up to three times if it
 * closes before the food details load), plus the two-second delay used for
 * each previous day navigation step in buildQuickAddCode.
 */
export function getQuickAddTimeoutSec(
  entry: MacroEntry,
  now = new Date()
): number {
  const macroCount = [
    entry.protein,
    entry.carbs,
    entry.fat,
    entry.alcohol,
  ].filter((value) => value !== undefined).length;

  let dateSteps = 0;
  if (entry.date) {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${entry.date}T00:00:00`);
    dateSteps = Math.min(
      MAX_QUICK_ADD_DATE_STEPS,
      Math.max(
        0,
        Math.round((today.getTime() - target.getTime()) / (24 * 60 * 60 * 1000))
      )
    );
  }

  return (
    QUICK_ADD_SETUP_TIMEOUT_SEC +
    Math.max(1, macroCount) * QUICK_ADD_SECONDS_PER_MACRO +
    dateSteps * QUICK_ADD_SECONDS_PER_DATE_STEP
  );
}

function countDateSteps(date: string | undefined, now: Date): number {
  if (!date) return 0;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${date}T00:00:00`);
  return Math.min(
    MAX_QUICK_ADD_DATE_STEPS,
    Math.abs(
      Math.round((today.getTime() - target.getTime()) / (24 * 60 * 60 * 1000))
    )
  );
}

/**
 * Logging a food uses one Add Food dialog (with up to three re-opens), plus
 * the day-arrow steps needed to reach --date.
 */
export function getLogFoodTimeoutSec(
  entry: LogFoodEntry,
  now = new Date()
): number {
  return (
    LOG_FOOD_BASE_TIMEOUT_SEC +
    countDateSteps(entry.date, now) * QUICK_ADD_SECONDS_PER_DATE_STEP
  );
}

/** Searching selects each listed result to read its macros. */
export function getFoodSearchTimeoutSec(search: FoodSearchQuery): number {
  return (
    SEARCH_SETUP_TIMEOUT_SEC +
    (search.limit ?? DEFAULT_SEARCH_LIMIT) * SEARCH_SECONDS_PER_RESULT
  );
}

/**
 * Reading targets walks the diary one day at a time from today, so allow
 * time for every day step between today and the oldest requested date.
 */
export function getDiaryTargetsTimeoutSec(
  dates: string[],
  now = new Date()
): number {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  let maxSteps = 0;
  for (const date of dates) {
    const target = new Date(`${date}T00:00:00`);
    const steps = Math.abs(
      Math.round((today.getTime() - target.getTime()) / (24 * 60 * 60 * 1000))
    );
    maxSteps = Math.max(maxSteps, steps);
  }
  return 60 + (maxSteps + dates.length) * 5;
}

export function createAutomationClient(
  createRuntime: AutomationRuntimeFactory
): AutomationClient {
  return {
    addQuickEntry: (entry: MacroEntry, onStatus?: (msg: string) => void) =>
      withLoggedInRuntime(createRuntime, onStatus, async (runtime) => {
        onStatus?.("Adding quick entry...");
        const data = await executeAutomation<{
          success: boolean;
          error?: string;
        }>(runtime, buildQuickAddCode(entry), getQuickAddTimeoutSec(entry));
        if (!data.success) {
          throw new Error(`Quick add failed: ${data.error ?? "Unknown error"}`);
        }
      }),
    getDiaryTargets: (dates: string[], onStatus?: (msg: string) => void) =>
      withLoggedInRuntime(createRuntime, onStatus, async (runtime) => {
        onStatus?.("Reading diary targets...");
        const data = await executeAutomation<{
          success: boolean;
          entries?: DiaryTargetsData[];
          error?: string;
        }>(
          runtime,
          buildDiaryTargetsCode(dates),
          getDiaryTargetsTimeoutSec(dates)
        );
        if (!data.success) {
          throw new Error(
            `Diary targets read failed: ${data.error ?? "Unknown error"}`
          );
        }
        return data.entries ?? [];
      }),
    addCustomFood: (entry: CustomFoodEntry, onStatus?: (msg: string) => void) =>
      withLoggedInRuntime(createRuntime, onStatus, async (runtime) => {
        onStatus?.("Creating custom food...");
        const data = await executeAutomation<{
          success: boolean;
          error?: string;
        }>(runtime, buildAddCustomFoodCode(entry), entry.log ? 300 : 120);
        if (!data.success) {
          throw new Error(
            `Custom food creation failed: ${data.error ?? "Unknown error"}`
          );
        }
      }),
    logFood: (entry: LogFoodEntry, onStatus?: (msg: string) => void) =>
      withLoggedInRuntime(createRuntime, onStatus, async (runtime) => {
        onStatus?.("Logging food to diary...");
        const data = await executeAutomation<{
          success: boolean;
          error?: string;
        }>(runtime, buildLogFoodCode(entry), getLogFoodTimeoutSec(entry));
        if (!data.success) {
          throw new Error(
            `Food logging failed: ${data.error ?? "Unknown error"}`
          );
        }
      }),
    searchFoods: (search: FoodSearchQuery, onStatus?: (msg: string) => void) =>
      withLoggedInRuntime(createRuntime, onStatus, async (runtime) => {
        onStatus?.(`Searching foods for "${search.query}"...`);
        const data = await executeAutomation<{
          success: boolean;
          results?: FoodSearchResult[];
          totalMatches?: number;
          error?: string;
        }>(
          runtime,
          buildFoodSearchCode(search),
          getFoodSearchTimeoutSec(search)
        );
        if (!data.success) {
          throw new Error(
            `Food search failed: ${data.error ?? "Unknown error"}`
          );
        }
        const results = data.results ?? [];
        return {
          results,
          totalMatches: data.totalMatches ?? results.length,
        } satisfies FoodSearchData;
      }),
    getRecipes: (onStatus?: (msg: string) => void) =>
      withLoggedInRuntime(createRuntime, onStatus, async (runtime) => {
        onStatus?.("Reading custom recipes...");
        const data = await executeAutomation<{
          success: boolean;
          recipes?: RecipeData[];
          error?: string;
        }>(runtime, buildRecipesCode(), 30);
        if (!data.success) {
          throw new Error(
            `Recipes read failed: ${data.error ?? "Unknown error"}`
          );
        }
        return data.recipes ?? [];
      }),
    logBiometric: (entry: BiometricEntry, onStatus?: (msg: string) => void) =>
      withLoggedInRuntime(createRuntime, onStatus, async (runtime) => {
        const typeLabel =
          entry.type === "weight"
            ? "weight"
            : entry.type === "bodyfat"
              ? "body fat"
              : "blood pressure";
        onStatus?.(`Logging ${typeLabel}...`);
        const data = await executeAutomation<{
          success: boolean;
          error?: string;
        }>(runtime, buildBiometricsCode(entry), 60);
        if (!data.success) {
          throw new Error(
            `Biometric logging failed: ${data.error ?? "Unknown error"}`
          );
        }
      }),
  };
}

async function withLoggedInRuntime<T>(
  createRuntime: AutomationRuntimeFactory,
  onStatus: ((msg: string) => void) | undefined,
  run: (runtime: AutomationRuntime) => Promise<T>
): Promise<T> {
  const username = getCredential("cronometer-username");
  const password = getCredential("cronometer-password");
  const hasAutoCredentials = !!(username && password);
  const runtime = await createRuntime(hasAutoCredentials);

  try {
    await ensureLoggedIn(runtime, username, password, onStatus);

    return await run(runtime);
  } finally {
    await runtime.close();
  }
}

async function ensureLoggedIn(
  runtime: AutomationRuntime,
  username: string | null,
  password: string | null,
  onStatus?: (msg: string) => void
): Promise<void> {
  onStatus?.("Checking Cronometer session...");

  const data = await executeAutomation<{
    success: boolean;
    loggedIn: boolean;
    url: string;
  }>(runtime, buildLoginCheckCode(), 30);

  if (data.loggedIn) {
    return;
  }

  if (username && password) {
    await autoLogin(runtime, username, password, onStatus);
  } else {
    await manualLogin(runtime);
  }
}

async function autoLogin(
  runtime: AutomationRuntime,
  username: string,
  password: string,
  onStatus?: (msg: string) => void
): Promise<void> {
  onStatus?.("Logging into Cronometer...");

  const data = await executeAutomation<{
    success: boolean;
    loggedIn: boolean;
    url: string;
    error?: string;
    loginError?: string | null;
  }>(runtime, buildAutoLoginCode(username, password), AUTO_LOGIN_TIMEOUT_SEC);

  if (!data.loggedIn) {
    const pageError = data.loginError?.toLowerCase() ?? "";
    const isRateLimited =
      pageError.includes("too many") ||
      pageError.includes("rate limit") ||
      pageError.includes("try again later") ||
      pageError.includes("temporarily");

    if (isRateLimited) {
      throw new Error(
        `Cronometer is rate-limiting login attempts. ${data.loginError}\n` +
          "Please wait a few minutes and try again."
      );
    }

    throw new Error(
      `Auto-login failed: ${data.error ?? data.loginError ?? "Login verification failed"}.\n` +
        "Your credentials may be incorrect — run `crono login` to update them.\n" +
        "If they are known good, Cronometer is most likely throttling logins: it\n" +
        "then serves the logged-out marketing page with no error text, which\n" +
        "surfaces as this message. Wait a few minutes before trying again;\n" +
        "retrying in a loop extends the throttle."
    );
  }
}

async function manualLogin(runtime: AutomationRuntime): Promise<void> {
  p.log.warn("No stored Cronometer credentials found.");
  p.log.info("Tip: run `crono login` to save credentials for automatic login.");

  if (runtime.liveViewUrl) {
    p.note(runtime.liveViewUrl, "Browser Live View");
  }

  await executeAutomation(runtime, buildNavigateToLoginCode(), 30);
  p.log.info("Please log into Cronometer in the browser above.");

  const confirmation = await p.text({
    message: "Press Enter once you've logged in...",
    defaultValue: "",
  });

  if (p.isCancel(confirmation)) {
    throw new Error("Login cancelled by user.");
  }

  const data = await executeAutomation<{
    success: boolean;
    loggedIn: boolean;
    url: string;
  }>(runtime, buildLoginCheckCode(), 30);

  if (!data.loggedIn) {
    throw new Error(
      "Login verification failed. Make sure you're fully logged in and try again."
    );
  }

  p.log.step("Logged in.");
}

async function executeAutomation<T>(
  runtime: AutomationRuntime,
  code: string,
  timeoutSec: number
): Promise<T> {
  const response = await runtime.execute<T>(code, timeoutSec);
  return unwrapExecutionResult(response, "Automation");
}

function unwrapExecutionResult<T>(
  response: PlaywrightExecutionResponse<T>,
  action: string
): T {
  if (!response.success) {
    const details = response.error ?? response.stderr ?? "Unknown error";
    throw new Error(`${action} failed: ${details}`);
  }

  if (response.result === undefined || response.result === null) {
    throw new Error(`${action} failed: no result returned`);
  }

  return response.result;
}
