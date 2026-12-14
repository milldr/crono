import { describe, it, expect } from "vitest";
import {
  biometricsToWeight,
  dateBounds,
  nutritionToDiary,
  readDiaryTotals,
  readWeights,
} from "../../src/cronometer/readings.js";
import type { ExportFetcher } from "../../src/cronometer/export.js";

const NUTRITION_CSV = [
  "Date,Energy (kcal),Protein (g),Carbs (g),Fat (g),Completed",
  "2026-12-08,2122.94,201.3,180.6,64.5,false",
  "2026-12-07,1800,150,200,50,true",
].join("\n");

const BIOMETRICS_CSV = [
  "Day,Group,Metric,Unit,Amount",
  "2026-12-01,,Weight,lbs,216.6",
  "2026-12-02,,Heart Rate,bpm,60",
].join("\n");

describe("dateBounds", () => {
  it("returns the earliest and latest dates", () => {
    expect(dateBounds(["2026-12-08", "2026-12-02", "2026-12-05"])).toEqual({
      start: "2026-12-02",
      end: "2026-12-08",
    });
  });

  it("rejects an empty list", () => {
    expect(() => dateBounds([])).toThrow();
  });
});

describe("nutritionToDiary", () => {
  it("maps export rows onto requested dates, rounding like before", () => {
    const rows = [
      {
        date: "2026-12-08",
        calories: 2122.94,
        protein: 201.3,
        carbs: 180.6,
        fat: 64.5,
      },
    ];
    expect(nutritionToDiary(rows, ["2026-12-09", "2026-12-08"])).toEqual([
      { date: "2026-12-09", calories: 0, protein: 0, carbs: 0, fat: 0 },
      { date: "2026-12-08", calories: 2123, protein: 201, carbs: 181, fat: 65 },
    ]);
  });
});

describe("biometricsToWeight", () => {
  it("uses the latest weigh-in of the day and nulls missing days", () => {
    const rows = [
      {
        date: "2026-12-01",
        time: "8:15 AM",
        metric: "Weight",
        unit: "lbs",
        amount: 216.6,
      },
      {
        date: "2026-12-01",
        time: "7:00 AM",
        metric: "Weight",
        unit: "lbs",
        amount: 217.0,
      },
      {
        date: "2026-12-01",
        time: "9:00 PM",
        metric: "Body Fat",
        unit: "%",
        amount: 20,
      },
      {
        date: "2026-12-02",
        time: "",
        metric: "Weight",
        unit: "lb",
        amount: 215.9,
      },
    ];
    expect(
      biometricsToWeight(rows, ["2026-12-03", "2026-12-02", "2026-12-01"])
    ).toEqual([
      { date: "2026-12-03", weight: null, unit: "lbs" },
      { date: "2026-12-02", weight: 215.9, unit: "lbs" },
      { date: "2026-12-01", weight: 216.6, unit: "lbs" },
    ]);
  });

  it("orders PM after AM and handles 12 AM/PM", () => {
    const rows = [
      {
        date: "2026-12-01",
        time: "12:30 PM",
        metric: "Weight",
        unit: "kg",
        amount: 98.1,
      },
      {
        date: "2026-12-01",
        time: "12:30 AM",
        metric: "Weight",
        unit: "kg",
        amount: 99,
      },
    ];
    expect(biometricsToWeight(rows, ["2026-12-01"])).toEqual([
      { date: "2026-12-01", weight: 98.1, unit: "kg" },
    ]);
  });
});

describe("export-backed readers", () => {
  it("readDiaryTotals requests the nutrition export for the date span", async () => {
    const calls: string[] = [];
    const fetcher: ExportFetcher = async (type, start, end) => {
      calls.push(`${type}:${start}:${end}`);
      return NUTRITION_CSV;
    };
    const entries = await readDiaryTotals(fetcher, [
      "2026-12-08",
      "2026-12-07",
    ]);
    expect(calls).toEqual(["nutrition:2026-12-07:2026-12-08"]);
    expect(entries[0]).toEqual({
      date: "2026-12-08",
      calories: 2123,
      protein: 201,
      carbs: 181,
      fat: 65,
    });
  });

  it("readWeights requests the biometrics export for the date span", async () => {
    const calls: string[] = [];
    const fetcher: ExportFetcher = async (type, start, end) => {
      calls.push(`${type}:${start}:${end}`);
      return BIOMETRICS_CSV;
    };
    const entries = await readWeights(fetcher, ["2026-12-02", "2026-12-01"]);
    expect(calls).toEqual(["biometrics:2026-12-01:2026-12-02"]);
    expect(entries).toEqual([
      { date: "2026-12-02", weight: null, unit: "lbs" },
      { date: "2026-12-01", weight: 216.6, unit: "lbs" },
    ]);
  });
});
