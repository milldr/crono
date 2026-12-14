/**
 * Diary totals and weight readings built from Cronometer's export API.
 *
 * `crono diary` and `crono weight` used to scrape the diary web UI in a remote
 * browser. When Cronometer changed its markup the scrapers silently fell back
 * to "no data" (0 kcal / null weight) instead of failing. The export API is
 * the same data source `crono export` uses, returns exact values, and needs
 * no browser.
 */

import type { DiaryData, WeightData } from "../automation/types.js";
import type { ExportFetcher } from "./export.js";
import {
  parseBiometrics,
  parseNutrition,
  type BiometricEntry,
  type NutritionEntry,
} from "./parse.js";

/** First and last date of an arbitrary list of YYYY-MM-DD strings. */
export function dateBounds(dates: string[]): { start: string; end: string } {
  if (dates.length === 0) throw new Error("No dates requested");
  const sorted = [...dates].sort();
  return { start: sorted[0], end: sorted[sorted.length - 1] };
}

/**
 * Map daily-summary rows onto the requested dates. Days with no row have
 * nothing logged, so they are reported as zeros.
 */
export function nutritionToDiary(
  rows: NutritionEntry[],
  dates: string[]
): DiaryData[] {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  return dates.map((date) => {
    const row = byDate.get(date);
    return {
      date,
      calories: Math.round(row?.calories ?? 0),
      protein: Math.round(row?.protein ?? 0),
      carbs: Math.round(row?.carbs ?? 0),
      fat: Math.round(row?.fat ?? 0),
    };
  });
}

/** Convert "8:15 AM", "20:15" or "" into minutes since midnight (-1 if unknown). */
function timeToMinutes(time: string): number {
  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return -1;
  let hours = parseInt(match[1], 10) % 24;
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function normalizeWeightUnit(unit: string): string {
  const u = unit.trim().toLowerCase();
  if (u === "lb" || u === "lbs") return "lbs";
  if (u === "kg" || u === "kgs") return "kg";
  return u || "lbs";
}

/**
 * Map biometric rows onto the requested dates. When a day has several
 * weigh-ins, the latest one wins. Days without a weigh-in are null.
 */
export function biometricsToWeight(
  rows: BiometricEntry[],
  dates: string[]
): WeightData[] {
  const latest = new Map<string, { entry: BiometricEntry; minutes: number }>();
  for (const entry of rows) {
    if (entry.metric.trim().toLowerCase() !== "weight") continue;
    if (typeof entry.amount !== "number") continue;
    const minutes = timeToMinutes(entry.time);
    const current = latest.get(entry.date);
    if (!current || minutes >= current.minutes) {
      latest.set(entry.date, { entry, minutes });
    }
  }

  const fallbackUnit =
    [...latest.values()].map((v) => normalizeWeightUnit(v.entry.unit))[0] ??
    "lbs";

  return dates.map((date) => {
    const found = latest.get(date);
    if (!found) return { date, weight: null, unit: fallbackUnit };
    return {
      date,
      weight: found.entry.amount as number,
      unit: normalizeWeightUnit(found.entry.unit),
    };
  });
}

/** Read daily nutrition totals for the given dates (in the given order). */
export async function readDiaryTotals(
  fetchExport: ExportFetcher,
  dates: string[]
): Promise<DiaryData[]> {
  const { start, end } = dateBounds(dates);
  const csv = await fetchExport("nutrition", start, end);
  return nutritionToDiary(parseNutrition(csv), dates);
}

/** Read weigh-ins for the given dates (in the given order). */
export async function readWeights(
  fetchExport: ExportFetcher,
  dates: string[]
): Promise<WeightData[]> {
  const { start, end } = dateBounds(dates);
  const csv = await fetchExport("biometrics", start, end);
  return biometricsToWeight(parseBiometrics(csv), dates);
}
