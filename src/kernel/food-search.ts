/**
 * Playwright code generator for searching Cronometer's food database.
 *
 * Read-only: opens the diary's "Add Food to Diary" dialog, runs a search,
 * selects each of the top results to read its macro summary, then closes the
 * dialog with Escape. It never clicks "Add to Diary", so nothing is written.
 *
 * Returns { success: true, results: FoodSearchResult[] }
 */

import type { FoodSearchQuery } from "../automation/types.js";
import { NO_RESULTS_CONFIRM_MS } from "./food-dialog.js";

export const DEFAULT_SEARCH_LIMIT = 10;
export const MAX_SEARCH_LIMIT = 50;
/** How long to wait for search results to replace the recent-foods list. */
export const SEARCH_RESULTS_TIMEOUT_MS = 15000;
/** How long to wait for a selected result's summary panel to show it. */
export const RESULT_DETAILS_TIMEOUT_MS = 10000;

export function buildFoodSearchCode(search: FoodSearchQuery): string {
  const limit = search.limit ?? DEFAULT_SEARCH_LIMIT;

  return `
    const query = ${JSON.stringify(search.query)};
    const limit = ${limit};

    await page.goto('https://cronometer.com/#diary', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(2000);

    const url = page.url();
    if (url.includes('/login') || url.includes('/signin')) {
      return { success: false, error: 'Not logged in. Login may have failed.' };
    }

    // Visible result rows of the dialog's Description/Source table, in order.
    // Rows are tagged with data-crono-result so they can be selected by index.
    async function readResultRows() {
      return page.evaluate(() => {
${DIALOG_HELPERS}
        const dialog = findAddFoodDialog();
        if (!dialog) return null;
        const rows = [];
        for (const tr of Array.from(dialog.querySelectorAll('tr'))) {
          tr.removeAttribute('data-crono-result');
          if (!isShown(tr) || tr.classList.contains('table-header')) continue;
          const cells = tr.querySelectorAll(':scope > td');
          if (cells.length !== 2) continue;
          const name = (cells[0].innerText || cells[0].textContent || '').trim();
          const source = (cells[1].innerText || cells[1].textContent || '').trim();
          if (!name || (name === 'Description' && source === 'Source')) continue;
          tr.setAttribute('data-crono-result', String(rows.length));
          rows.push({ name, source });
        }
        return rows;
      });
    }

    async function noResultsShown() {
      return page.evaluate(() => {
${DIALOG_HELPERS}
        const dialog = findAddFoodDialog();
        if (!dialog) return false;
        return Array.from(dialog.querySelectorAll('div')).some((el) =>
          isShown(el) && (el.textContent || '').trim().startsWith("Can't find what you're looking for")
        );
      });
    }

    // Read the summary panel the dialog shows for the selected food.
    async function readFoodSummary() {
      return page.evaluate(() => {
${DIALOG_HELPERS}
        const dialog = findAddFoodDialog();
        if (!dialog) return null;
        const panel = Array.from(dialog.querySelectorAll('.food-summary-panel')).find(isShown);
        if (!panel) return null;
        const nameEl = panel.querySelector('.food-search-name');
        const name = nameEl ? (nameEl.textContent || '').trim() : null;

        // "Protein:" "22.5 g" "(80.3%)" label/value spans
        const grams = {};
        const labels = Array.from(panel.querySelectorAll('span')).filter((el) =>
          /^[A-Za-z ]+:$/.test((el.textContent || '').trim())
        );
        for (const label of labels) {
          const valueEl = label.nextElementSibling;
          const m = valueEl && (valueEl.textContent || '').trim().match(/^(-?[0-9][0-9,]*(?:\\.[0-9]+)?)\\s*g$/);
          if (m) grams[(label.textContent || '').trim().slice(0, -1)] = parseFloat(m[1].replace(/,/g, ''));
        }

        // "Serving Size Summary (kcal)": kcal contributed by each macro
        const kcal = {};
        for (const row of Array.from(panel.querySelectorAll('.energy-summary-totals .totals-row'))) {
          const title = row.querySelector('.totals-title');
          const value = row.querySelector('.totals-value');
          if (!title || !value) continue;
          const n = parseFloat((value.textContent || '').replace(/,/g, ''));
          if (Number.isFinite(n)) kcal[(title.textContent || '').trim()] = n;
        }

        const selector = dialog.querySelector('.add-serving-measure-selector');
        const amountInput = selector && selector.querySelector('.amount input');
        const measureBtn = selector && selector.querySelector('.selection-dropdown .dropdown-btn');
        return {
          name,
          grams,
          kcal,
          amount: amountInput ? amountInput.value.trim() : null,
          measure: measureBtn ? (measureBtn.textContent || '').replace(/\\s+/g, ' ').trim() : null,
        };
      });
    }

    // Open the Add Food dialog from a diary group's context menu. This is the
    // same entry point "crono log" uses; opening it does not change the diary.
    let dialogOpen = false;
    for (let attempt = 0; attempt < 3 && !dialogOpen; attempt++) {
      if (attempt > 0) {
        await page.keyboard.press('Escape');
        await page.mouse.click(1, 1);
        await page.waitForTimeout(2000);
      }
      let clicked = false;
      for (const sel of ['td:text("Uncategorized")', 'div:text("Uncategorized")', 'text="Uncategorized"']) {
        try {
          const el = page.locator(sel).filter({ visible: true });
          if (await el.count() > 0) {
            await el.first().click({ button: 'right', timeout: 5000 });
            clicked = true;
            break;
          }
        } catch {}
      }
      if (!clicked) continue;
      const menu = page.locator('text="Add Food..."').filter({ visible: true });
      const menuShown = await menu.first().waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false);
      if (!menuShown) continue;
      await menu.first().click({ timeout: 3000 }).catch(() => {});
      dialogOpen = await page.waitForSelector('text="Add Food to Diary"', { timeout: 5000 }).then(() => true).catch(() => false);
    }
    if (!dialogOpen) {
      return { success: false, error: 'Could not open the Add Food dialog from the diary' };
    }
    await page.waitForTimeout(500);

    try {
      // Rows shown before searching are recent foods, not search results
      const before = JSON.stringify((await readResultRows()) || []);

      const search = page.locator('input[placeholder*="Search all foods" i]').filter({ visible: true });
      if (await search.count() === 0) {
        return { success: false, error: 'Could not find the food search bar in the Add Food dialog' };
      }
      await search.first().click({ timeout: 3000 });
      await search.first().fill('', { timeout: 3000 });
      await page.keyboard.type(query, { delay: 30 });
      await page.waitForTimeout(200);
      const searchBtn = page.locator('button:has-text("SEARCH")').filter({ visible: true });
      if (await searchBtn.count() > 0) {
        await searchBtn.first().click({ timeout: 3000 });
      } else {
        await page.keyboard.press('Enter');
      }

      // Wait for the result list to change and settle
      const deadline = Date.now() + ${SEARCH_RESULTS_TIMEOUT_MS};
      let rows = null;
      let last = null;
      let noResultsSince = null;
      while (Date.now() < deadline) {
        await page.waitForTimeout(500);
        // Cronometer can flash its empty state while the search is still
        // running; only report no results once it has persisted
        if (await noResultsShown()) {
          if (noResultsSince === null) noResultsSince = Date.now();
          if (Date.now() - noResultsSince >= ${NO_RESULTS_CONFIRM_MS}) {
            return { success: true, results: [] };
          }
          last = null;
          continue;
        }
        noResultsSince = null;
        const current = await readResultRows();
        const key = JSON.stringify(current || []);
        if (current && current.length > 0 && key !== before && key === last) {
          rows = current;
          break;
        }
        last = key;
      }
      if (!rows) {
        if (noResultsSince !== null) return { success: true, results: [] };
        return { success: false, error: 'Search results for "' + query + '" did not load' };
      }

      const results = [];
      for (let i = 0; i < Math.min(limit, rows.length); i++) {
        const { name, source } = rows[i];
        const result = { name, source, serving: null, calories: null, protein: null, netCarbs: null, fat: null };
        try {
          // GWT rows don't respond to click(); focus and press Enter instead
          await readResultRows();
          const row = page.locator('tr[data-crono-result="' + i + '"]');
          if (await row.count() === 0) throw new Error('result row disappeared');
          await row.first().focus({ timeout: 3000 });
          await page.waitForTimeout(200);
          await page.keyboard.press('Enter');

          // Wait until the summary panel shows this food, then let it settle
          const detailsDeadline = Date.now() + ${RESULT_DETAILS_TIMEOUT_MS};
          let summary = null;
          while (Date.now() < detailsDeadline) {
            await page.waitForTimeout(300);
            const s = await readFoodSummary();
            if (s && s.name === name && Object.keys(s.grams).length > 0) {
              await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
              await page.waitForTimeout(500);
              summary = await readFoodSummary();
              if (!summary || summary.name !== name) summary = null;
              break;
            }
          }
          if (!summary) throw new Error('details did not load');

          const missing = ['Protein', 'Net Carbs', 'Fat'].filter((k) => !(k in summary.grams));
          if (missing.length > 0) throw new Error('summary is missing ' + missing.join(', '));

          result.protein = summary.grams['Protein'];
          result.netCarbs = summary.grams['Net Carbs'];
          result.fat = summary.grams['Fat'];
          if ('Alcohol' in summary.grams) result.alcohol = summary.grams['Alcohol'];
          const kcalValues = Object.values(summary.kcal);
          if (kcalValues.length > 0) {
            result.calories = Math.round(kcalValues.reduce((a, b) => a + b, 0));
          }
          if (summary.amount && summary.measure) {
            result.serving = summary.amount + ' ' + summary.measure;
          } else if (summary.measure) {
            result.serving = summary.measure;
          }
        } catch (e) {
          result.error = 'Could not read macros: ' + (e instanceof Error ? e.message : String(e));
        }
        results.push(result);
      }

      return { success: true, results, totalMatches: rows.length };
    } finally {
      // Close the dialog without adding anything
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForSelector('text="Add Food to Diary"', { state: 'hidden', timeout: 3000 }).catch(() => {});
    }
  `;
}

/**
 * In-page source for locating the visible "Add Food to Diary" dialog root.
 * Kept in sync with FIND_ADD_FOOD_DIALOG in food-dialog.ts.
 */
const DIALOG_HELPERS = `
  const isShown = (el) => !!el && el.getClientRects().length > 0;
  const findAddFoodDialog = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.textContent && node.textContent.trim() === 'Add Food to Diary'
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT,
    });
    let node;
    while ((node = walker.nextNode())) {
      const title = node.parentElement;
      if (!isShown(title)) continue;
      const root = title.closest('.gwt-DialogBox, .gwt-PopupPanel, .gwt-DecoratedPopupPanel, [role="dialog"]');
      if (root) return root;
      let el = title.parentElement;
      for (let i = 0; i < 8 && el && el !== document.body; i++) {
        if (el.querySelector('input')) return el;
        el = el.parentElement;
      }
    }
    return null;
  };
`;
