# PRD: quick-add Command

## Overview

The `quick-add` command allows users to log raw macro entries to Cronometer without selecting a specific food item.

## User Stories

- As a user, I want to quickly log macros when I know the nutritional values but don't want to search for a specific food
- As a user, I want to assign my quick-add entry to a meal category

## Command Specification

```bash
crono quick-add [options]
```

### Options

| Flag | Long Form   | Type   | Required    | Default       | Description            |
| ---- | ----------- | ------ | ----------- | ------------- | ---------------------- |
| `-p` | `--protein` | number | conditional | -             | Grams of protein       |
| `-c` | `--carbs`   | number | conditional | -             | Grams of carbohydrates |
| `-f` | `--fat`     | number | conditional | -             | Grams of fat           |
| `-m` | `--meal`    | string | no          | uncategorized | Meal category          |

**Validation:** At least one of `-p`, `-c`, or `-f` must be provided.

### Meal Categories

`--meal` accepts the name of any diary group in the user's Cronometer diary.
Groups are user-configurable (defaults are `Breakfast`, `Lunch`, `Dinner`,
`Snacks`, but users rename and add them, e.g. `Snack Time 1`, `Sweet Treat`),
so there is no fixed list. Matching is exact and case-insensitive, with
whitespace collapsed (e.g., `snack time 1` → `Snack Time 1`).

## Examples

```bash
# Minimal: just protein
crono quick-add -p 30

# All macros
crono quick-add -p 30 -c 100 -f 20

# With meal assignment
crono quick-add -p 30 -c 50 -f 15 -m Dinner

# Long form
crono quick-add --protein 25 --carbs 40 --fat 10 --meal Lunch
```

## Implementation Notes

### Cronometer UI Flow

Each macro (protein, carbs, fat) is added as a separate "Quick Add" food item. For each macro:

1. Navigate to `cronometer.com/#diary`
2. Right-click the meal category (e.g. "Dinner")
3. Click "Add Food..." in the context menu
4. Search for the macro's food item (e.g. "Quick Add, Protein")
5. Click SEARCH, select the matching result
6. Enter serving size in grams via the "Serving Size" input
7. Click "ADD TO DIARY"

Cronometer is a GWT app, so automation uses keyboard.type() instead of fill() for search, and native input setter + event dispatch for the serving size field to trigger GWT's change detection.

### Error Handling

| Error              | User Message                                                               |
| ------------------ | -------------------------------------------------------------------------- |
| No macros provided | "At least one macro (-p, -c, or -f) is required"                           |
| Unknown meal       | "Could not find meal category \"X\" in diary. Available diary groups: ..." |
| Not logged in      | "Please log in first. Run: crono login"                                    |
| Kernel unavailable | "Could not connect to Kernel. Ensure it's running."                        |

## Success Output

```
✓ Added quick entry: 30g protein, 100g carbs, 20g fat → Dinner
```

## Future Enhancements

- `-cal` / `--calories` flag for manual calorie override
- `--date` flag to add to a different day
- `--note` flag for entry notes
