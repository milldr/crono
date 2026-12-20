import * as p from "@clack/prompts";
import { getAutomationClient } from "../automation/client.js";
import { formatKernelError } from "../kernel/errors.js";
import { resolveDate } from "../utils/date.js";
import {
  INVALID_MEAL_MESSAGE,
  normalizeMealName,
  resolveMealLabel,
} from "../utils/meal.js";

export interface LogOptions {
  meal?: string;
  servings?: number;
  date?: string;
  source?: string;
}

export async function log(name: string, options: LogOptions): Promise<void> {
  // Any diary group name is accepted; it is resolved against the diary
  // (case-insensitive) during automation.
  if (options.meal !== undefined && !normalizeMealName(options.meal)) {
    p.log.error(INVALID_MEAL_MESSAGE);
    process.exit(1);
  }

  // Validate servings if provided
  if (options.servings !== undefined && options.servings <= 0) {
    p.log.error("Servings must be a positive number");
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

  const source = options.source?.trim() || undefined;

  const mealLabel = resolveMealLabel(options.meal);

  p.intro("🍎 crono log");

  const s = p.spinner();
  s.start("Connecting...");

  try {
    const client = await getAutomationClient();
    await client.logFood(
      {
        name,
        meal: options.meal,
        servings: options.servings,
        date: resolvedDate,
        source,
      },
      (msg) => s.message(msg)
    );

    s.stop("Done.");
    const sourceInfo = source ? ` (${source})` : "";
    const dateInfo = resolvedDate ? ` on ${resolvedDate}` : "";
    p.outro(`Logged: ${name}${sourceInfo} → ${mealLabel}${dateInfo}`);
  } catch (error) {
    s.stop("Unconfirmed.");
    p.log.error(
      `Food logging outcome unconfirmed: ${formatKernelError(error)}`
    );
    p.log.warn(
      "Do not retry until the original operation has stopped and a fresh unfiltered export for the exact diary date confirms no entry was saved. A timeout is not proof that the write failed."
    );
    process.exit(1);
  }
}
