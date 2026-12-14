/**
 * Playwright code generator for reading Cronometer daily macro targets.
 *
 * Daily totals come from the export API (see src/cronometer/readings.ts);
 * targets are not part of any export, so `crono diary --targets` still reads
 * them from the diary's Energy Summary, which renders each macro as:
 *
 *   <div class="target-label-container">
 *     <div class="... nutrient-target-bar-text">Energy</div>
 *     <div class="gwt-Label">3090 (-197.8 net) / 3037 kcal</div>
 *   </div>
 *
 * Returns { success: true, entries: [{ date, targets }] }. Throws (via the
 * navigation helpers) if a requested date cannot be reached.
 */

import { buildDiaryNavHelpersCode } from "./diary-nav.js";

export function buildDiaryTargetsCode(dates: string[]): string {
  const datesJson = JSON.stringify(dates);

  return `
    const dates = ${datesJson};
    const entries = [];

    await page.goto('https://cronometer.com/#diary', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    const url = page.url();
    if (url.includes('/login') || url.includes('/signin')) {
      return { success: false, error: 'Not logged in. Login may have failed.' };
    }

    ${buildDiaryNavHelpersCode()}

    async function extractTargets() {
      return await page.evaluate(() => {
        const targets = { calories: null, protein: null, carbs: null, fat: null };
        const keyFor = (name) => {
          const n = name.trim().toLowerCase();
          if (n === 'energy') return 'calories';
          if (n === 'protein') return 'protein';
          if (n === 'net carbs' || n === 'carbs' || n === 'total carbs') return 'carbs';
          if (n === 'fat') return 'fat';
          return null;
        };
        const parse = (name, value) => {
          const key = keyFor(name);
          // "0.0 / 3046 kcal" or "0.0 (-197.8 net) / 3046 kcal" — target follows the slash.
          const m = (value || '').match(/\\/\\s*([\\d.,]+)\\s*(kcal|g)\\b/i);
          if (!key || !m || targets[key] !== null) return;
          const target = parseFloat(m[1].replace(/,/g, ''));
          if (!isNaN(target)) targets[key] = Math.round(target);
        };

        for (const c of document.querySelectorAll('.target-label-container')) {
          const kids = Array.from(c.children);
          if (kids.length >= 2) parse(kids[0].textContent || '', kids[1].textContent || '');
        }

        // Fallback: "Energy\\n3090 / 3037 kcal" in the page text.
        if (Object.values(targets).every((v) => v === null)) {
          const text = document.body.innerText;
          const re = /(Energy|Protein|Net Carbs|Carbs|Fat)\\s*\\n\\s*([\\d.,]+[^\\n\\/]*\\/\\s*[\\d.,]+\\s*(?:kcal|g))/gi;
          let m;
          while ((m = re.exec(text)) !== null) parse(m[1], m[2]);
        }

        return Object.values(targets).some((v) => v !== null) ? targets : null;
      });
    }

    try {
      await waitForDiary();
      let current = null;
      for (const date of dates) {
        await goToDiaryDate(date, current);
        current = date;
        entries.push({ date, targets: await extractTargets() });
      }
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }

    return { success: true, entries };
  `;
}
