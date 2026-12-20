#!/usr/bin/env node

import { createRequire } from "node:module";
import { Command } from "commander";
import { login } from "./commands/login.js";
import { quickAdd } from "./commands/quick-add.js";
import { addCustomFood } from "./commands/add.js";
import { log } from "./commands/log.js";
import { search } from "./commands/search.js";
import { diary } from "./commands/diary.js";
import { weight } from "./commands/weight.js";
import { exportCmd } from "./commands/export.js";
import { recipes } from "./commands/recipes.js";
import { biometrics } from "./commands/biometrics.js";

const require = createRequire(import.meta.url);
const { version } = require("../package.json");

const program = new Command();

program
  .name("crono")
  .description("CLI for Cronometer automation via Kernel.sh")
  .version(version);

program
  .command("login")
  .description("Set up Kernel API key and Cronometer credentials")
  .action(async () => {
    await login();
  });

program
  .command("quick-add")
  .description("Add a quick macro entry to your diary")
  .option("-p, --protein <grams>", "Grams of protein", parseFloat)
  .option("-c, --carbs <grams>", "Grams of carbohydrates", parseFloat)
  .option("-f, --fat <grams>", "Grams of fat", parseFloat)
  .option("-a, --alcohol <grams>", "Grams of alcohol", parseFloat)
  .option(
    "-m, --meal <name>",
    "Diary group, e.g. Breakfast or Snack Time 1 (default: Uncategorized)"
  )
  .option("-d, --date <date>", "Date (YYYY-MM-DD, yesterday, -1d)")
  .action(async (options) => {
    await quickAdd(options);
  });

const addCmd = program.command("add").description("Add items to Cronometer");

addCmd
  .command("custom-food <name>")
  .description("Create a custom food with macros")
  .option("-p, --protein <grams>", "Grams of protein", parseFloat)
  .option("-c, --carbs <grams>", "Grams of carbohydrates", parseFloat)
  .option("-f, --fat <grams>", "Grams of fat", parseFloat)
  .option(
    "-t, --total <calories>",
    "Total calories (auto-calculated from macros if omitted)",
    parseFloat
  )
  .option(
    "--log [meal]",
    "Also log to diary (optionally specify a diary group; default: Uncategorized)"
  )
  .action(async (name, options) => {
    await addCustomFood(name, options);
  });

program
  .command("log <name>")
  .description("Log a food to your diary by name")
  .option(
    "-m, --meal <name>",
    "Diary group, e.g. Breakfast or Snack Time 1 (default: Uncategorized)"
  )
  .option("-s, --servings <count>", "Number of servings", parseFloat)
  .option("-d, --date <date>", "Date (YYYY-MM-DD, yesterday, -1d)")
  .option(
    "--source <source>",
    "Only match a result from this source (e.g. USDA, NCCDB, CRDB)"
  )
  .action(async (name, options) => {
    await log(name, options);
  });

program
  .command("search <query>")
  .description(
    "Search Cronometer's food database (read-only; shows name, source, macros)"
  )
  .option(
    "-n, --limit <count>",
    "Number of results to show with macros (default 10, max 50)",
    (v) => parseInt(v, 10)
  )
  .option("--json", "Output as JSON")
  .action(async (query, options) => {
    await search(query, options);
  });

program
  .command("weight")
  .description("Check your weight from Cronometer")
  .option("-d, --date <date>", "Date (YYYY-MM-DD)")
  .option("-r, --range <range>", "Range (7d, 30d, or YYYY-MM-DD:YYYY-MM-DD)")
  .option("--json", "Output as JSON")
  .action(async (options) => {
    await weight(options);
  });

program
  .command("diary")
  .description("View daily nutrition totals from Cronometer")
  .option("-d, --date <date>", "Date (YYYY-MM-DD)")
  .option("-r, --range <range>", "Range (7d, 30d, or YYYY-MM-DD:YYYY-MM-DD)")
  .option("-t, --targets", "Show macro targets and progress")
  .option("--json", "Output as JSON")
  .action(async (options) => {
    await diary(options);
  });

program
  .command("export <type>")
  .description(
    "Export data from Cronometer (nutrition, exercises, biometrics, servings)"
  )
  .option("-d, --date <date>", "Date (YYYY-MM-DD)")
  .option("-r, --range <range>", "Range (7d, 30d, or YYYY-MM-DD:YYYY-MM-DD)")
  .option(
    "-m, --meal <name>",
    "Filter servings by diary group (e.g. Breakfast, Snack Time 1)"
  )
  .option("--csv", "Output as CSV")
  .option("--json", "Output as JSON")
  .action(async (type, options) => {
    await exportCmd(type, options);
  });

program
  .command("recipes")
  .description("List your custom recipes from Cronometer")
  .option("--json", "Output as JSON")
  .action(async (options) => {
    await recipes(options);
  });

program
  .command("biometrics")
  .description(
    "Log biometrics to Cronometer (weight, body fat, blood pressure)"
  )
  .option("-w, --weight <value>", "Weight value", parseFloat)
  .option("-b, --body-fat <value>", "Body fat percentage", parseFloat)
  .option(
    "-s, --systolic <value>",
    "Systolic blood pressure (mmHg)",
    parseFloat
  )
  .option(
    "-d, --diastolic <value>",
    "Diastolic blood pressure (mmHg)",
    parseFloat
  )
  .option("--date <date>", "Date (YYYY-MM-DD, yesterday, -1d)")
  .option("-u, --unit <unit>", "Weight unit (kg or lbs)", "kg")
  .action(async (options) => {
    await biometrics(options);
  });

program.parse();
