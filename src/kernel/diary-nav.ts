/**
 * Shared Playwright snippets for Cronometer diary date navigation.
 *
 * Cronometer's day arrows were originally `<i class="... diary-date-previous">`
 * icons; they are now `<button class="diary-date-previous">`. Every generator
 * that hard-coded `i.diary-date-previous` silently stopped navigating: reads
 * reported today's (empty) diary for every requested date, and
 * `quick-add --date` logged to today. These helpers match the arrow by class
 * regardless of tag and verify the diary's date label after navigating, so a
 * future markup change fails loudly instead of returning wrong data.
 */

/** Selector for the diary's "previous day" arrow, independent of tag name. */
export const DIARY_PREV_SELECTOR = ".diary-date-previous";
/** Selector for the diary's "next day" arrow, independent of tag name. */
export const DIARY_NEXT_SELECTOR = ".diary-date-next";
/** Selector for the label between the arrows ("Today", "Dec 08", ...). */
export const DIARY_DATE_LABEL_SELECTOR = ".diary-date-btn";

/** Maximum number of day steps a single navigation may take. */
export const MAX_DIARY_NAV_STEPS = 400;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Labels Cronometer may show for `date` when the browser's today is `today`
 * (both YYYY-MM-DD). Observed: "Today" for today, "Dec 08" otherwise.
 * "Yesterday"/"Tomorrow" and an unpadded day are accepted defensively.
 */
export function expectedDiaryLabels(date: string, today: string): string[] {
  const [, m, d] = date.split("-").map((v) => parseInt(v, 10));
  const month = MONTHS[m - 1];
  const labels = [`${month} ${String(d).padStart(2, "0")}`, `${month} ${d}`];
  const dayMs = 24 * 60 * 60 * 1000;
  const diff = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / dayMs
  );
  if (diff === 0) labels.unshift("Today");
  if (diff === -1) labels.push("Yesterday");
  if (diff === 1) labels.push("Tomorrow");
  return labels;
}

/**
 * Code defining async `waitForDiary()` and `goToDiaryDate(date)` inside a
 * Playwright execution. `goToDiaryDate` throws if the diary does not end up
 * on the requested date.
 */
export function buildDiaryNavHelpersCode(): string {
  return `
    const DIARY_PREV_SELECTOR = ${JSON.stringify(DIARY_PREV_SELECTOR)};
    const DIARY_NEXT_SELECTOR = ${JSON.stringify(DIARY_NEXT_SELECTOR)};
    const DIARY_DATE_LABEL_SELECTOR = ${JSON.stringify(DIARY_DATE_LABEL_SELECTOR)};
    const DIARY_MONTHS = ${JSON.stringify(MONTHS)};

    function diaryTodayStr() {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    }

    function diaryDayDiff(from, to) {
      return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
    }

    function expectedDiaryLabels(date, today) {
      const parts = date.split('-').map((v) => parseInt(v, 10));
      const month = DIARY_MONTHS[parts[1] - 1];
      const labels = [month + ' ' + String(parts[2]).padStart(2, '0'), month + ' ' + parts[2]];
      const diff = diaryDayDiff(today, date);
      if (diff === 0) labels.unshift('Today');
      if (diff === -1) labels.push('Yesterday');
      if (diff === 1) labels.push('Tomorrow');
      return labels;
    }

    async function readDiaryLabel() {
      return await page.evaluate((sel) => {
        const els = Array.from(document.querySelectorAll(sel));
        const visible = els.find((el) => el.offsetParent !== null) || els[0];
        return visible ? (visible.textContent || '').trim() : null;
      }, DIARY_DATE_LABEL_SELECTOR);
    }

    // Wait until the diary's date navigation has rendered.
    async function waitForDiary() {
      try {
        await page.locator(DIARY_PREV_SELECTOR).filter({ visible: true }).first()
          .waitFor({ state: 'visible', timeout: 20000 });
      } catch {
        throw new Error('Diary did not load (no previous-day button found at ' + page.url() + ')');
      }
    }

    async function stepDiaryDay(selector) {
      const before = await readDiaryLabel();
      const arrow = page.locator(selector).filter({ visible: true });
      if (await arrow.count() === 0) {
        throw new Error('Diary date arrow not found (' + selector + ')');
      }
      await arrow.first().click({ timeout: 5000 });
      try {
        await page.waitForFunction(({ sel, prev }) => {
          const els = Array.from(document.querySelectorAll(sel));
          const visible = els.find((el) => el.offsetParent !== null) || els[0];
          return !!visible && (visible.textContent || '').trim() !== prev;
        }, { sel: DIARY_DATE_LABEL_SELECTOR, prev: before }, { timeout: 10000 });
      } catch {
        throw new Error('Diary date did not change after clicking ' + selector + ' (still "' + before + '")');
      }
    }

    // Navigate from the diary's current date to targetDate (YYYY-MM-DD) and
    // verify the date label. Assumes the diary is on today when first called;
    // pass fromDate to continue from a previously reached date.
    async function goToDiaryDate(targetDate, fromDate, maxSteps = ${MAX_DIARY_NAV_STEPS}) {
      const today = diaryTodayStr();
      const start = fromDate || today;
      const steps = diaryDayDiff(start, targetDate);
      if (Math.abs(steps) > maxSteps) {
        throw new Error('Date ' + targetDate + ' is more than ' + maxSteps + ' days from ' + start);
      }
      const selector = steps < 0 ? DIARY_PREV_SELECTOR : DIARY_NEXT_SELECTOR;
      for (let s = 0; s < Math.abs(steps); s++) {
        await stepDiaryDay(selector);
      }
      // Let the day's entries load after the label switches.
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(500);

      const label = await readDiaryLabel();
      const expected = expectedDiaryLabels(targetDate, today);
      if (!label || !expected.includes(label)) {
        throw new Error('Diary shows "' + label + '" instead of ' + targetDate + ' (expected ' + expected.join(' / ') + ')');
      }
    }
  `;
}
