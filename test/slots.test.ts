import { describe, expect, it } from "vitest";
import { loadChanges, openedSpools, pickerOptions, spoolLabel } from "../src/slots";
import type { Spool } from "../src/spools";

const spool = (id: number, overrides: Partial<Spool> = {}): Spool => ({
  entityId: `sensor.spoolman_spool_${id}`,
  id,
  name: `Spool ${id}`,
  material: "PLA",
  vendor: "Sunlu",
  colorHex: "FFFFFF",
  location: null,
  remainingWeight: 800,
  usedWeight: 0,
  initialWeight: 1000,
  spoolWeight: 189,
  archived: false,
  ...overrides,
});

const cardSlots = ["Slot 1", "Slot 2", "Hub 1"];

describe("pickerOptions", () => {
  it("leaves out archived, empty and already loaded spools", () => {
    const spools = [
      spool(1, { location: "Slot 1" }),
      spool(2, { archived: true }),
      spool(3, { remainingWeight: 0 }),
      spool(4),
    ];
    expect(pickerOptions(spools, "Slot 1", cardSlots).map((s) => s.id)).toEqual([4]);
  });

  it("keeps a spool whose weight is unknown", () => {
    expect(pickerOptions([spool(1, { remainingWeight: null })], "Slot 1", cardSlots).map((s) => s.id)).toEqual([1]);
  });

  it("lists spools outside the printer first, opened ones before new ones", () => {
    const spools = [
      spool(1, { location: "Hub 1", usedWeight: 50 }),
      spool(2),
      spool(3, { usedWeight: 120 }),
      spool(4, { location: "Shelf A" }),
    ];
    expect(pickerOptions(spools, "Slot 1", cardSlots).map((s) => s.id)).toEqual([3, 2, 4, 1]);
  });

  it("filters by every search term across name, material, vendor and location", () => {
    const spools = [
      spool(1, { name: "Matte Black", material: "PLA", vendor: "Sunlu" }),
      spool(2, { name: "White", material: "PETG", vendor: "eSun" }),
      spool(3, { name: "Black", material: "PETG", vendor: "eSun", location: "Shelf A" }),
    ];
    expect(pickerOptions(spools, "Slot 1", cardSlots, " petg  black ").map((s) => s.id)).toEqual([3]);
    expect(pickerOptions(spools, "Slot 1", cardSlots, "shelf").map((s) => s.id)).toEqual([3]);
  });
});

describe("loadChanges", () => {
  it("loads a spool into an empty slot", () => {
    const spools = [spool(1)];
    expect(loadChanges(spools, 1, "Slot 1")).toEqual([{ spool: spools[0], location: "Slot 1" }]);
  });

  it("unloads the spool that was in the slot before loading the new one", () => {
    const spools = [spool(1, { location: "Slot 1" }), spool(2)];
    expect(loadChanges(spools, 2, "Slot 1").map((c) => [c.spool.id, c.location])).toEqual([
      [1, null],
      [2, "Slot 1"],
    ]);
  });

  it("moves a spool from another slot in one change", () => {
    const spools = [spool(1, { location: "Hub 1" })];
    expect(loadChanges(spools, 1, "Slot 1").map((c) => [c.spool.id, c.location])).toEqual([[1, "Slot 1"]]);
  });

  it("does nothing when the spool is already there or does not exist", () => {
    const spools = [spool(1, { location: "Slot 1" })];
    expect(loadChanges(spools, 1, "Slot 1")).toEqual([]);
    expect(loadChanges(spools, 9, "Slot 1")).toEqual([]);
  });

  it("ignores archived spools that still point at the slot", () => {
    const spools = [spool(1, { location: "Slot 1", archived: true }), spool(2)];
    expect(loadChanges(spools, 2, "Slot 1").map((c) => c.spool.id)).toEqual([2]);
  });
});

describe("spoolLabel", () => {
  it("falls back from name to material to the spool id", () => {
    expect(spoolLabel(spool(1, { name: "Silk Gold" }))).toBe("Silk Gold");
    expect(spoolLabel(spool(1, { name: "" }))).toBe("PLA");
    expect(spoolLabel(spool(7, { name: "", material: "" }))).toBe("Spool 7");
  });
});

describe("openedSpools", () => {
  it("lists used spools outside the printer, least remaining first", () => {
    const spools = [
      spool(1, { usedWeight: 100, remainingWeight: 900 }),
      spool(2, { usedWeight: 600, remainingWeight: 400, location: "Shelf A" }),
      spool(3, { usedWeight: 50, remainingWeight: null }),
      spool(4, { usedWeight: 700, remainingWeight: 300 }),
    ];
    expect(openedSpools(spools, cardSlots).map((s) => s.id)).toEqual([4, 2, 1, 3]);
  });

  it("leaves out new, loaded, archived and empty spools", () => {
    const spools = [
      spool(1),
      spool(2, { usedWeight: 100, location: "Slot 1" }),
      spool(3, { usedWeight: 100, archived: true }),
      spool(4, { usedWeight: 1000, remainingWeight: 0 }),
    ];
    expect(openedSpools(spools, cardSlots)).toEqual([]);
  });
});
