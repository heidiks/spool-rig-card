import { describe, expect, it } from "vitest";
import { emptySpoolWeight, parseGrams, remainingFromScale } from "../src/usage";
import type { Spool } from "../src/spools";

const spool = (overrides: Partial<Spool> = {}): Spool => ({
  entityId: "sensor.spoolman_spool_1",
  id: 1,
  name: "PLA",
  material: "PLA",
  vendor: "Sunlu",
  colorHex: "FFFFFF",
  location: null,
  remainingWeight: 800,
  usedWeight: 200,
  initialWeight: 1000,
  spoolWeight: null,
  archived: false,
  ...overrides,
});

describe("parseGrams", () => {
  it.each([
    ["12", 12],
    ["12.5", 12.5],
    ["12,5", 12.5],
    [" 1 024 ", 1024],
    ["0", 0],
  ])("reads %j as %s g", (text, grams) => {
    expect(parseGrams(text)).toBe(grams);
  });

  it.each(["", "abc", "-5", "1e3", "12.", "1,2,3"])("rejects %j", (text) => {
    expect(parseGrams(text)).toBeNull();
  });
});

describe("emptySpoolWeight", () => {
  it("prefers the weight Spoolman already has", () => {
    expect(emptySpoolWeight(spool({ spoolWeight: 189 }), [{ vendor: "Sunlu", grams: 200 }])).toEqual({ grams: 189, from: "spoolman" });
  });

  it("falls back to the card table by vendor, ignoring case", () => {
    expect(emptySpoolWeight(spool({ vendor: "SUNLU" }), [{ vendor: " sunlu ", grams: 200 }])).toEqual({ grams: 200, from: "config" });
  });

  it("returns nothing when no weight is known", () => {
    expect(emptySpoolWeight(spool({ vendor: "" }), [{ vendor: "", grams: 200 }])).toBeNull();
    expect(emptySpoolWeight(spool(), [{ vendor: "eSun", grams: 250 }])).toBeNull();
  });
});

describe("remainingFromScale", () => {
  it("subtracts the empty spool from the scale reading", () => {
    expect(remainingFromScale(689.04, 189)).toBe(500);
  });

  it("never goes below zero when the empty spool weight is a little off", () => {
    expect(remainingFromScale(180, 189)).toBe(0);
  });
});
