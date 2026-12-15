export interface MacroEntry {
  protein?: number;
  carbs?: number;
  fat?: number;
  alcohol?: number;
  meal?: string;
  date?: string;
}

export interface WeightData {
  date: string;
  weight: number | null;
  unit: string;
}

export interface DiaryData {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  targets?: {
    calories: number | null;
    protein: number | null;
    carbs: number | null;
    fat: number | null;
  } | null;
  exercise?: {
    caloriesBurned: number;
  } | null;
}

export interface DiaryTargetsData {
  date: string;
  targets: DiaryData["targets"];
}

export interface CustomFoodEntry {
  name: string;
  protein?: number;
  carbs?: number;
  fat?: number;
  calories?: number;
  log?: string | boolean;
}

export interface LogFoodEntry {
  name: string;
  meal?: string;
  servings?: number;
  /** Target diary date (YYYY-MM-DD); defaults to the diary's current day. */
  date?: string;
  /** Only match a search result from this source (e.g. "USDA", "NCCDB"). */
  source?: string;
}

export interface FoodSearchQuery {
  query: string;
  /** How many of the top results to read macros for. */
  limit?: number;
}

export interface FoodSearchResult {
  name: string;
  source: string;
  /** Serving the macros apply to, e.g. "100 g" (Cronometer's default). */
  serving: string | null;
  /** kcal from Cronometer's per-macro energy summary for that serving. */
  calories: number | null;
  protein: number | null;
  netCarbs: number | null;
  fat: number | null;
  alcohol?: number;
  /** Set when this result's macros could not be read. */
  error?: string;
}

export interface FoodSearchData {
  results: FoodSearchResult[];
  /** Number of results Cronometer returned (before the limit). */
  totalMatches: number;
}

export interface RecipeData {
  name: string;
}

export interface BiometricEntry {
  type: "weight" | "bodyfat" | "bloodpressure";
  value?: number;
  unit?: string;
  systolic?: number;
  diastolic?: number;
  date: string;
}

export interface AutomationClient {
  addQuickEntry(
    entry: MacroEntry,
    onStatus?: (msg: string) => void
  ): Promise<void>;
  getDiaryTargets(
    dates: string[],
    onStatus?: (msg: string) => void
  ): Promise<DiaryTargetsData[]>;
  addCustomFood(
    entry: CustomFoodEntry,
    onStatus?: (msg: string) => void
  ): Promise<void>;
  logFood(entry: LogFoodEntry, onStatus?: (msg: string) => void): Promise<void>;
  searchFoods(
    search: FoodSearchQuery,
    onStatus?: (msg: string) => void
  ): Promise<FoodSearchData>;
  getRecipes(onStatus?: (msg: string) => void): Promise<RecipeData[]>;
  logBiometric(
    entry: BiometricEntry,
    onStatus?: (msg: string) => void
  ): Promise<void>;
}

export interface PlaywrightExecutionResponse<T = unknown> {
  success: boolean;
  error?: string;
  result?: T;
  stderr?: string;
}

export interface AutomationRuntime {
  liveViewUrl?: string | null;
  execute<T = unknown>(
    code: string,
    timeoutSec?: number
  ): Promise<PlaywrightExecutionResponse<T>>;
  close(): Promise<void>;
}

export type AutomationRuntimeFactory = (
  hasAutoCredentials: boolean
) => Promise<AutomationRuntime>;
