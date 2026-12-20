import * as p from "@clack/prompts";
import { getAutomationClient } from "../automation/client.js";
import { formatKernelError } from "../kernel/errors.js";
import { resolveDate } from "../utils/date.js";
import {
  INVALID_MEAL_MESSAGE,
  normalizeMealName,
  resolveMealLabel,
} from "../utils/meal.js";

export interface QuickAddOptions {
  protein?: number;
  carbs?: number;
  fat?: number;
  alcohol?: number;
  meal?: string;
  date?: string;
}

export async function quickAdd(options: QuickAddOptions): Promise<void> {
  // Validate at least one macro is provided
  if (!options.protein && !options.carbs && !options.fat && !options.alcohol) {
    p.log.error("At least one macro (-p, -c, -f, or -a) is required");
    process.exit(1);
  }

  // Any diary group name is accepted; it is resolved against the diary
  // (case-insensitive) during automation.
  if (options.meal !== undefined && !normalizeMealName(options.meal)) {
    p.log.error(INVALID_MEAL_MESSAGE);
    process.exit(1);
  }

  // Resolve date if provided
  let resolvedDate: string | undefined;
  if (options.date) {
    try {
      resolvedDate = resolveDate(options.date);
    } catch (err) {
      p.log.error(`${err instanceof Error ? err.message : err}`);
      process.exit(1);
    }
  }

  // Build entry description
  const parts: string[] = [];
  if (options.protein) parts.push(`${options.protein}g protein`);
  if (options.carbs) parts.push(`${options.carbs}g carbs`);
  if (options.fat) parts.push(`${options.fat}g fat`);
  if (options.alcohol) parts.push(`${options.alcohol}g alcohol`);

  const mealLabel = resolveMealLabel(options.meal);

  p.intro("🍎 crono quick-add");
  p.log.warn(
    "Non-idempotent write: wait for this process to exit. Progress output or a tool timeout does not mean failure. Do not start another write while this one may still be running."
  );

  const s = p.spinner();
  s.start("Connecting...");

  try {
    const client = await getAutomationClient();
    await client.addQuickEntry(
      {
        protein: options.protein,
        carbs: options.carbs,
        fat: options.fat,
        alcohol: options.alcohol,
        meal: options.meal,
        date: resolvedDate,
      },
      (msg) => s.message(msg)
    );

    s.stop("Done.");
    const dateInfo = resolvedDate ? ` on ${resolvedDate}` : "";
    p.outro(`Added: ${parts.join(", ")} → ${mealLabel}${dateInfo}`);
  } catch (error) {
    s.stop("Write outcome unknown.");
    p.log.error(`Could not confirm completion: ${formatKernelError(error)}`);
    p.log.warn(
      "Some or all macros may already be saved. Do not retry the whole meal. After the original operation has stopped, verify every requested Quick Add macro and amount on the target date. An empty export alone does not prove the write failed. If the outcome remains uncertain, report it and stop."
    );
    process.exit(1);
  }
}
