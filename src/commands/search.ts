import * as p from "@clack/prompts";
import { getAutomationClient } from "../automation/client.js";
import type { FoodSearchResult } from "../automation/types.js";
import { formatKernelError } from "../kernel/errors.js";
import {
  DEFAULT_SEARCH_LIMIT,
  MAX_SEARCH_LIMIT,
} from "../kernel/food-search.js";

export interface SearchOptions {
  limit?: number;
  json?: boolean;
}

function fmt(value: number | null, unit: string): string {
  return `${value === null ? "?" : value}${unit}`;
}

/** One-line macro summary, e.g. "120 kcal | P 22.5g | NC 0g | F 2.6g per 100 g". */
export function formatSearchResultMacros(result: FoodSearchResult): string {
  if (result.error) return result.error;
  const parts = [
    `${fmt(result.calories, " kcal")}`,
    `P ${fmt(result.protein, "g")}`,
    `NC ${fmt(result.netCarbs, "g")}`,
    `F ${fmt(result.fat, "g")}`,
  ];
  if (result.alcohol !== undefined) parts.push(`Alc ${result.alcohol}g`);
  const per = result.serving ? ` per ${result.serving}` : "";
  return `${parts.join(" | ")}${per}`;
}

/** Names that appear more than once in the results need --source to log. */
export function findAmbiguousNames(results: FoodSearchResult[]): Set<string> {
  const counts = new Map<string, number>();
  for (const r of results) counts.set(r.name, (counts.get(r.name) ?? 0) + 1);
  return new Set([...counts].filter(([, n]) => n > 1).map(([name]) => name));
}

export async function search(
  query: string,
  options: SearchOptions
): Promise<void> {
  const trimmed = query.trim();
  if (!trimmed) {
    p.log.error("Search query must not be empty");
    process.exit(1);
  }

  const limit = options.limit ?? DEFAULT_SEARCH_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_LIMIT) {
    p.log.error(`Limit must be a whole number from 1 to ${MAX_SEARCH_LIMIT}`);
    process.exit(1);
  }

  if (!options.json) {
    p.intro("🍎 crono search");
  }

  const s = options.json ? null : p.spinner();
  s?.start("Connecting...");

  try {
    const client = await getAutomationClient();
    const { results, totalMatches } = await client.searchFoods(
      { query: trimmed, limit },
      (msg) => s?.message(msg)
    );

    s?.stop("Done.");

    if (results.length > 0 && results.every((r) => r.error)) {
      throw new Error(
        `Found ${results.length} result(s) but could not read macros for any of them (${results[0].error})`
      );
    }

    if (options.json) {
      console.log(JSON.stringify(results, null, 2));
      return;
    }

    if (results.length === 0) {
      p.outro(`No foods found for "${trimmed}".`);
      return;
    }

    const ambiguous = findAmbiguousNames(results);
    results.forEach((r, i) => {
      const flag = ambiguous.has(r.name) ? " *" : "";
      p.log.info(
        `${i + 1}. ${r.name} [${r.source}]${flag}\n   ${formatSearchResultMacros(r)}`
      );
    });

    if (ambiguous.size > 0) {
      p.log.warn(
        "* Same name appears more than once — add --source <source> when logging."
      );
    }
    const shown =
      totalMatches > results.length
        ? `Showing ${results.length} of ${totalMatches} matches`
        : `${results.length} match${results.length === 1 ? "" : "es"}`;
    p.outro(`${shown}. Log one with: crono log "<name>" --source <source>`);
  } catch (error) {
    s?.stop("Failed.");
    p.log.error(`Food search failed: ${formatKernelError(error)}`);
    process.exit(1);
  }
}
