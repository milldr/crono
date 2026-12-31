export interface FoodDialogOptions {
  foodNameVar?: string;
  mealLabelVar?: string;
  errorPrefix?: string;
  itemNameVar?: string;
  requireServingSize?: boolean;
  servingCountVar?: string;
  alwaysUpdateServingSize?: boolean;
  updateServingSize?: boolean;
  verifyDialogDismissed?: boolean;
  /**
   * After adding, fail unless the food's diary entry count increased. Guards
   * against edits landing on an existing entry. (The pre-add count is always
   * taken so dialog retries never duplicate an entry.)
   */
  verifyNewEntry?: boolean;
  /**
   * Name of a generated-code variable holding a source (e.g. "USDA") or null.
   * When set and non-null, only a result row whose Source cell matches is
   * selected — the same food name can exist in several databases.
   */
  sourceVar?: string;
}

/** Diary group headers ("Breakfast", "Snack Time 1", ...); verified Dec 2026. */
export const DIARY_GROUP_TITLE_SELECTOR = ".diary-group-title";

/** How many times to re-open the Add Food dialog if it closes or stalls. */
export const ADD_FOOD_DIALOG_ATTEMPTS = 3;
/** How long to wait for the selected food's details to load in the dialog. */
export const DETAILS_LOAD_TIMEOUT_MS = 10000;
/** How long the dialog must stay gone before it is treated as closed. */
export const DIALOG_CLOSED_GRACE_MS = 1500;
/** How long to wait for search results to load and stop changing. */
export const SEARCH_RESULTS_TIMEOUT_MS = 15000;
/** How often to re-read the search results while waiting. */
export const SEARCH_RESULTS_POLL_MS = 500;
/**
 * Results identical to the pre-search (recent foods) list are only trusted
 * after this long, in case the search genuinely returned the same rows.
 */
export const UNCHANGED_RESULTS_GRACE_MS = 5000;
/**
 * Cronometer can flash its "Can't find what you're looking for" empty state
 * while a search is still running; only believe it once it persists this long.
 */
export const NO_RESULTS_CONFIRM_MS = 4000;
/** How long to wait for a newly added entry to render in the diary. */
export const NEW_ENTRY_TIMEOUT_MS = 10000;

/**
 * In-page helper that locates the visible "Add Food to Diary" dialog root.
 * Interpolated into every page.evaluate() that touches dialog controls so
 * serving-size inputs and the "Add to Diary" button are never resolved
 * against the diary behind the dialog (which would edit an existing entry).
 */
const FIND_ADD_FOOD_DIALOG = `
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
          };`;

export function buildFoodDialogCode(options: FoodDialogOptions = {}): string {
  const foodNameVar = options.foodNameVar ?? "foodName";
  const mealLabelVar = options.mealLabelVar ?? "mealLabel";
  const errorPrefix = options.errorPrefix ?? "";
  const itemNameVar = options.itemNameVar ?? foodNameVar;
  const requireServingSize = options.requireServingSize ?? true;
  const servingCountVar = options.servingCountVar ?? "servingCount";
  const alwaysUpdateServingSize = options.alwaysUpdateServingSize ?? false;
  const updateServingSize = options.updateServingSize ?? false;
  const verifyDialogDismissed = options.verifyDialogDismissed ?? false;
  const verifyNewEntry = options.verifyNewEntry ?? false;
  const sourceVar = options.sourceVar ?? "null";
  const mealCategoryError = errorPrefix
    ? `${errorPrefix}could not find meal category "`
    : 'Could not find meal category "';
  const contextMenuError = errorPrefix
    ? `${errorPrefix}context menu did not appear after right-clicking "`
    : 'Context menu did not appear after right-clicking "';
  const addFoodError = errorPrefix
    ? `${errorPrefix}could not find "Add Food" in context menu`
    : 'Could not find "Add Food" in context menu';
  const searchBarError = errorPrefix
    ? `${errorPrefix}could not find food search bar in Add Food dialog`
    : "Could not find food search bar in Add Food dialog";
  const noFoodError = errorPrefix
    ? `${errorPrefix}no food found matching "`
    : 'No food found matching "';
  const noExactResultError = errorPrefix
    ? `${errorPrefix}no exact search result found for "`
    : 'No exact search result found for "';
  const searchNotLoadedError = errorPrefix
    ? `${errorPrefix}search results for "`
    : 'Search results for "';
  const addToDiaryError = errorPrefix
    ? `${errorPrefix}could not find "Add to Diary" button`
    : 'Could not find "Add to Diary" button';
  const addToDiaryErrorCode =
    itemNameVar === foodNameVar
      ? `'${addToDiaryError}'`
      : `'${addToDiaryError} for "' + ${itemNameVar} + '"'`;

  const dialogClosedError = `'${errorPrefix}Add Food dialog closed before details loaded after selecting "' + ${foodNameVar} + '"'`;

  return `
    // Helper: right-click the diary group header whose title exactly matches
    // the requested group (case-insensitive, whitespace-normalized). Users can
    // rename and add groups, so there is no fixed list. Returns the matched
    // title, or null plus the titles that were visible.
    async function rightClickDiaryGroup(label) {
      const norm = (t) => (t || '').replace(/\\s+/g, ' ').trim().toLowerCase();
      const wanted = norm(label);
      const titles = page.locator('${DIARY_GROUP_TITLE_SELECTOR}').filter({ visible: true });
      const count = await titles.count().catch(() => 0);
      const available = [];
      for (let i = 0; i < count; i++) {
        const title = titles.nth(i);
        const text = ((await title.textContent().catch(() => '')) || '').replace(/\\s+/g, ' ').trim();
        if (!text) continue;
        available.push(text);
        if (norm(text) === wanted) {
          await title.click({ button: 'right', timeout: 5000 });
          return { matched: text, available };
        }
      }
      return { matched: null, available };
    }

    // Helper: report whether the Add Food dialog is closed, still loading the
    // selected food's details, or ready for an amount to be entered.
    async function probeAddFoodDialog(requireServingSize) {
      return page.evaluate(({ requireServingSize }) => {
${FIND_ADD_FOOD_DIALOG}
          const dialog = findAddFoodDialog();
          if (!dialog) return 'closed';
          const hasServingInput = Array.from(dialog.querySelectorAll('*')).some((el) =>
            el.children.length === 0 &&
            el.textContent && el.textContent.trim() === 'Serving Size' &&
            isShown(el) &&
            (() => {
              let container = el.parentElement;
              for (let i = 0; i < 5 && container && dialog.contains(container); i++) {
                const input = container.querySelector('input');
                if (input && isShown(input)) return true;
                container = container.parentElement;
              }
              return false;
            })()
          );
          const hasAddButton = Array.from(dialog.querySelectorAll('button')).some((btn) =>
            btn.textContent && btn.textContent.trim().toLowerCase() === 'add to diary' && isShown(btn)
          );
          if (requireServingSize ? hasServingInput : hasAddButton) return 'ready';
          return 'loading';
      }, { op: 'probeAddFoodDialog', requireServingSize });
    }

    // Helper: wait until the selected food's details have loaded in the dialog.
    // GWT can briefly re-render the dialog, so it only counts as closed after
    // staying gone for a grace period.
    async function waitForFoodDetails(requireServingSize) {
      const deadline = Date.now() + ${DETAILS_LOAD_TIMEOUT_MS};
      let closedSince = null;
      while (true) {
        const state = await probeAddFoodDialog(requireServingSize);
        if (state === 'ready') return 'ready';
        if (state === 'closed') {
          if (closedSince === null) closedSince = Date.now();
          if (Date.now() - closedSince >= ${DIALOG_CLOSED_GRACE_MS}) return 'closed';
        } else {
          closedSince = null;
        }
        if (Date.now() >= deadline) return state;
        await page.waitForTimeout(250);
      }
    }

    // Helper: read the visible Description/Source result rows inside the Add
    // Food dialog (never the diary behind it), tagging each with its index so
    // it can be selected. Returns null when the dialog is not open.
    async function readSearchResults() {
      return page.evaluate(() => {
${FIND_ADD_FOOD_DIALOG}
          const dialog = findAddFoodDialog();
          if (!dialog) return null;
          for (const tr of Array.from(document.querySelectorAll('tr[data-crono-search-result]'))) {
            tr.removeAttribute('data-crono-search-result');
          }
          const rows = [];
          for (const tr of Array.from(dialog.querySelectorAll('tr'))) {
            if (!isShown(tr) || tr.classList.contains('table-header')) continue;
            const cells = tr.querySelectorAll(':scope > td');
            if (cells.length !== 2) continue;
            const name = (cells[0].innerText || cells[0].textContent || '').trim();
            const source = (cells[1].innerText || cells[1].textContent || '').trim();
            if (!name || (name === 'Description' && source === 'Source')) continue;
            tr.setAttribute('data-crono-search-result', String(rows.length));
            rows.push({ name, source });
          }
          const noResults = Array.from(dialog.querySelectorAll('div')).some((el) =>
            isShown(el) && (el.textContent || '').trim().startsWith("Can't find what you're looking for")
          );
          return { rows, noResults };
      }, { op: 'readSearchResults' });
    }

    // Helper: index of the first row whose Description exactly matches the
    // requested food (and Source, when one was given), or -1.
    function findSearchMatch(rows) {
      const wantedSource = ${sourceVar} ? String(${sourceVar}).toLowerCase() : null;
      return rows.findIndex((row) =>
        row.name === ${foodNameVar} &&
        (!wantedSource || row.source.toLowerCase() === wantedSource)
      );
    }
${buildCountDiaryEntriesCode()}
    // Snapshot existing entries so a retry never re-adds a food that an early
    // dialog close already logged
    const entriesBefore = await countDiaryEntries(${foodNameVar});
    console.log('[crono food-dialog] existing diary entries for ' + ${foodNameVar} + ': ' + entriesBefore);
    let detailsLoaded = false;
    let dialogError = '';
    for (let dialogAttempt = 0; dialogAttempt < ${ADD_FOOD_DIALOG_ATTEMPTS} && !detailsLoaded; dialogAttempt++) {
      if (dialogAttempt > 0) {
        console.log('[crono food-dialog] retrying Add Food dialog (attempt ' + (dialogAttempt + 1) + ') after: ' + dialogError);
        // Close any half-open dialog and clear diary selection before re-opening
        await page.keyboard.press('Escape');
        await page.waitForSelector('text="Add Food to Diary"', { state: 'hidden', timeout: 3000 })
          .then(() => true).catch(() => false);
        await page.mouse.click(1, 1);
        await page.waitForTimeout(1500);
        // If the early close logged the food anyway, re-adding would duplicate it
        const entriesNow = await countDiaryEntries(${foodNameVar});
        if (entriesNow !== entriesBefore) {
          return { success: false, error: '${errorPrefix}Add Food dialog closed early and the diary changed for "' + ${foodNameVar} + '" (' + entriesBefore + ' -> ' + entriesNow + ' entries); not retrying to avoid a duplicate' };
        }
      }

      // Right-click meal category with retry (GWT context menus can be flaky
      // and meal labels may not render immediately)
      let menuVisible = false;
      for (let attempt = 0; attempt < 3 && !menuVisible; attempt++) {
        if (attempt > 0) {
          await page.keyboard.press('Escape');
          await page.mouse.click(1, 1);
          await page.waitForTimeout(2000);
        }
        let group = { matched: null, available: [] };
        try {
          group = await rightClickDiaryGroup(${mealLabelVar});
        } catch {}
        if (!group.matched) {
          if (attempt < 2) {
            await page.waitForTimeout(2000);
            continue;
          }
          const groupList = group.available.length
            ? ' Available diary groups: ' + group.available.join(', ') + '.'
            : ' No diary groups were visible.';
          return { success: false, error: '${mealCategoryError}' + ${mealLabelVar} + '" in diary.' + groupList };
        }
        menuVisible = await page.waitForSelector('text="Add Food..."', { timeout: 3000 })
          .then(() => true)
          .catch(() => page.waitForSelector('text="Add Food"', { timeout: 2000 }).then(() => true).catch(() => false));
      }
      if (!menuVisible) {
        return { success: false, error: '${contextMenuError}' + ${mealLabelVar} + '"' };
      }

      // Click "Add Food..." in context menu
      const addFoodClicked = await clickFirst([
        'text="Add Food..."',
        'text="Add Food\\u2026"',
        'text="Add Food"',
        '[role="menuitem"]:has-text("Add Food")',
      ], 'Add Food menu item');
      if (!addFoodClicked) {
        return { success: false, error: '${addFoodError}' };
      }
      await page.waitForTimeout(200);

      // Wait for "Add Food to Diary" dialog
      const dialogAppeared = await page.waitForSelector('text="Add Food to Diary"', { timeout: 5000 })
        .then(() => true)
        .catch(() => false);
      if (!dialogAppeared) {
        dialogError = '${errorPrefix}Add Food to Diary dialog did not appear';
        continue;
      }
      await page.waitForTimeout(300);

      // Rows shown before searching are recent foods, not search results
      const rowsBeforeSearch = JSON.stringify(((await readSearchResults()) || { rows: [] }).rows);

      // Search for the food
      const searchSelectors = [
        'input[placeholder*="Search all foods" i]',
        'input[placeholder*="Search" i]',
        'input[placeholder*="food" i]',
        'input.gwt-TextBox',
        'input[type="text"]',
        'input[type="search"]',
      ];
      let searched = false;
      for (const sel of searchSelectors) {
        try {
          const el = page.locator(sel).filter({ visible: true });
          if (await el.count() > 0) {
            await el.first().click({ timeout: 3000 });
            await page.waitForTimeout(200);
            await el.first().fill('', { timeout: 3000 });
            await page.keyboard.type(${foodNameVar}, { delay: 50 });
            searched = true;
            break;
          }
        } catch {}
      }
      if (!searched) {
        dialogError = '${searchBarError}';
        continue;
      }
      await page.waitForTimeout(300);

      // Click SEARCH
      await clickFirst([
        'button:has-text("SEARCH")',
        'button:has-text("Search")',
        'text="SEARCH"',
      ], 'SEARCH button');

      // Wait for Cronometer's search results to replace the recent-foods list
      // and stop changing, then pick the exact match. A fixed sleep followed by
      // a single scan raced slow searches: the list was often still the
      // recent foods (or mid re-render) and the food was reported missing.
      const searchStartedAt = Date.now();
      const searchDeadline = searchStartedAt + ${SEARCH_RESULTS_TIMEOUT_MS};
      let lastResultsKey = null;
      let settledResults = null;
      let noResultsShown = false;
      let noResultsSince = null;
      let searchDialogClosed = false;
      let matchIndex = -1;
      while (Date.now() < searchDeadline) {
        await page.waitForTimeout(${SEARCH_RESULTS_POLL_MS});
        const results = await readSearchResults();
        if (!results) {
          searchDialogClosed = true;
          break;
        }
        const key = JSON.stringify(results.rows);
        if (results.noResults && results.rows.length === 0) {
          if (noResultsSince === null) noResultsSince = Date.now();
        } else {
          noResultsSince = null;
        }
        const stable = key === lastResultsKey;
        lastResultsKey = key;
        if (!stable) continue;
        const idx = findSearchMatch(results.rows);
        // Rows identical to the pre-search list are probably still the recent
        // foods; only trust them once the search has had time to replace them.
        const replaced = key !== rowsBeforeSearch ||
          Date.now() - searchStartedAt >= ${UNCHANGED_RESULTS_GRACE_MS};
        if (!replaced) continue;
        if (idx >= 0) {
          matchIndex = idx;
          break;
        }
        if (results.rows.length > 0) settledResults = results.rows;
        if (noResultsSince !== null && Date.now() - noResultsSince >= ${NO_RESULTS_CONFIRM_MS}) {
          noResultsShown = true;
          break;
        }
      }

      if (matchIndex < 0) {
        // Nothing was selected, so nothing can have been added: re-open the
        // dialog and search again (the retry re-checks the diary first).
        if (searchDialogClosed) {
          dialogError = '${errorPrefix}Add Food dialog closed while searching for "' + ${foodNameVar} + '"';
        } else if (noResultsShown || noResultsSince !== null) {
          dialogError = '${noFoodError}' + ${foodNameVar} + '"';
        } else if (settledResults) {
          dialogError = '${noExactResultError}' + ${foodNameVar} + '"' + (${sourceVar} ? ' from source "' + ${sourceVar} + '"' : '') +
            ' (' + settledResults.length + ' results shown)';
        } else {
          dialogError = '${searchNotLoadedError}' + ${foodNameVar} + '" did not load';
        }
        continue;
      }

      const resultRow = page.locator('tr[data-crono-search-result="' + matchIndex + '"]');
      if (await resultRow.count() === 0) {
        dialogError = '${errorPrefix}search result row for "' + ${foodNameVar} + '" disappeared before it could be selected';
        continue;
      }
      console.log('[crono food-dialog] found matching search result at row ' + matchIndex + ': ' + ${foodNameVar});
      // GWT rows don't respond to click(), need to focus and press Enter
      await resultRow.first().focus({ timeout: 3000 });
      await page.waitForTimeout(300);
      await page.keyboard.press('Enter');

      // Wait for the selected food's details (serving size) to load inside the
      // dialog before entering any amount; re-open and re-select if it closes.
      const detailsState = await waitForFoodDetails(${requireServingSize});
      if (detailsState === 'ready') {
        detailsLoaded = true;
      } else if (detailsState === 'closed') {
        dialogError = ${dialogClosedError};
      } else {
        dialogError = '${errorPrefix}Add Food dialog details did not load after selecting "' + ${foodNameVar} + '"';
      }
    }
    if (!detailsLoaded) {
      return { success: false, error: dialogError + ' (after ${ADD_FOOD_DIALOG_ATTEMPTS} attempts)' };
    }
    console.log('[crono food-dialog] selected search result and dialog stayed open: ' + ${foodNameVar});

${buildServingSizeCode({ errorPrefix, foodNameVar, itemNameVar, requireServingSize, servingCountVar, alwaysUpdateServingSize, updateServingSize })}

    // Click "Add to Diary" button - wait for panel to render, then find the
    // button inside the Add Food dialog only
    await page.waitForTimeout(2000);

    const buttonClicked = await page.evaluate(() => {
${FIND_ADD_FOOD_DIALOG}
      const dialog = findAddFoodDialog();
      if (!dialog) return false;
      const buttons = dialog.querySelectorAll('button');
      for (const btn of buttons) {
        if (btn.textContent && btn.textContent.trim().toLowerCase() === 'add to diary' && isShown(btn) && !btn.disabled) {
          btn.click();
          return true;
        }
      }
      return false;
    }, { op: 'clickAddToDiary' });

    if (!buttonClicked) {
      return { success: false, error: ${addToDiaryErrorCode} };
    }
    console.log('[crono food-dialog] clicked Add to Diary for: ' + ${itemNameVar});
${buildDialogDismissedCode({ itemNameVar, verifyDialogDismissed })}
${verifyNewEntry ? buildVerifyNewEntryCode({ errorPrefix, foodNameVar, itemNameVar }) : ""}
  `;
}

/**
 * In-page diary entry counter. Counts visible elements outside the Add Food
 * dialog that directly hold a text node exactly matching the food name, which
 * is independent of how Cronometer lays out diary rows. Only the delta matters.
 */
function buildCountDiaryEntriesCode(): string {
  return `
    async function countDiaryEntries(name) {
      return page.evaluate(({ name }) => {
${FIND_ADD_FOOD_DIALOG}
          const dialog = findAddFoodDialog();
          const matches = new Set();
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) =>
              node.textContent && node.textContent.trim() === name
                ? NodeFilter.FILTER_ACCEPT
                : NodeFilter.FILTER_REJECT,
          });
          let node;
          while ((node = walker.nextNode())) {
            const el = node.parentElement;
            if (!el || (dialog && dialog.contains(el)) || !isShown(el)) continue;
            matches.add(el);
          }
          return matches.size;
      }, { op: 'countDiaryEntries', name });
    }
`;
}

function buildVerifyNewEntryCode(options: {
  errorPrefix: string;
  foodNameVar: string;
  itemNameVar: string;
}): string {
  return `
    // Confirm a NEW entry was created rather than an existing one being edited
    const entryDeadline = Date.now() + ${NEW_ENTRY_TIMEOUT_MS};
    let entriesAfter = await countDiaryEntries(${options.foodNameVar});
    while (entriesAfter <= entriesBefore && Date.now() < entryDeadline) {
      await page.waitForTimeout(500);
      entriesAfter = await countDiaryEntries(${options.foodNameVar});
    }
    if (entriesAfter <= entriesBefore) {
      return { success: false, error: '${options.errorPrefix}Add to Diary did not create a new "' + ${options.foodNameVar} + '" entry for ' + ${options.itemNameVar} + ' (' + entriesBefore + ' before, ' + entriesAfter + ' after); an existing entry may have been modified' };
    }
    console.log('[crono food-dialog] new diary entry confirmed for ' + ${options.itemNameVar} + ' (' + entriesBefore + ' -> ' + entriesAfter + ')');
`;
}

function buildServingSizeCode(options: {
  errorPrefix: string;
  foodNameVar: string;
  itemNameVar: string;
  requireServingSize: boolean;
  servingCountVar: string;
  alwaysUpdateServingSize: boolean;
  updateServingSize: boolean;
}): string {
  const servingCondition = options.alwaysUpdateServingSize
    ? "true"
    : `${options.servingCountVar} !== 1`;

  const requireBlock = options.requireServingSize
    ? `
    // Wait for the detail panel with serving size
    try {
      await page.waitForSelector('text="Serving Size"', { timeout: 5000 });
      console.log('[crono food-dialog] found Serving Size panel for: ' + ${options.itemNameVar});
    } catch {
      return { success: false, error: '${options.errorPrefix}Serving Size panel did not appear for "' + ${options.itemNameVar} + '"' };
    }
    await page.waitForTimeout(500);
`
    : "";

  if (!options.updateServingSize) {
    return requireBlock;
  }

  return `${requireBlock}
    // If needed, update the serving size input
    if (${servingCondition}) {
      let servingFilled = false;
      try {
        servingFilled = await page.evaluate(({ count }) => {
${FIND_ADD_FOOD_DIALOG}
          // Only ever edit the Add Food dialog's serving input, never a diary entry
          const dialog = findAddFoodDialog();
          if (!dialog) return false;
          const walker = document.createTreeWalker(
            dialog,
            NodeFilter.SHOW_TEXT,
            { acceptNode: (node) =>
              node.textContent && node.textContent.trim() === 'Serving Size'
                ? NodeFilter.FILTER_ACCEPT
                : NodeFilter.FILTER_REJECT
            }
          );
          const textNode = walker.nextNode();
          if (!textNode) return false;

          let container = textNode.parentElement;
          for (let i = 0; i < 5 && container && dialog.contains(container); i++) {
            const input = container.querySelector('input');
            if (input) {
              input.focus();
              input.select();
              const nativeSetter = Object.getOwnPropertyDescriptor(
                window.HTMLInputElement.prototype, 'value'
              ).set;
              nativeSetter.call(input, String(count));
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.dispatchEvent(new Event('change', { bubbles: true }));
              return true;
            }
            container = container.parentElement;
          }
          return false;
        }, { op: 'fillServingSize', count: ${options.servingCountVar} });
      } catch {}

      if (!servingFilled) {
        return { success: false, error: '${options.errorPrefix}could not update serving size for "' + ${options.itemNameVar} + '"' };
      }
      console.log('[crono food-dialog] updated serving size for: ' + ${options.itemNameVar});
      await page.waitForTimeout(500);
    }
`;
}

function buildDialogDismissedCode(options: {
  itemNameVar: string;
  verifyDialogDismissed: boolean;
}): string {
  if (!options.verifyDialogDismissed) {
    return `
    await page.waitForSelector('text="Add Food to Diary"', { state: 'hidden', timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
`;
  }

  return `
    const dialogDismissed = await page.waitForSelector('text="Add Food to Diary"', { state: 'hidden', timeout: 8000 })
      .then(() => true).catch(() => false);
    if (!dialogDismissed) {
      return { success: false, error: '"Add Food to Diary" dialog did not close after adding "' + ${options.itemNameVar} + '"' };
    }
    await page.waitForTimeout(500);
`;
}
