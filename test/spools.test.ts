import { describe, expect, it } from "vitest";
import { readSpools, spoolsBySlot, type HassEntity } from "../src/spools";

const entity = (entity_id: string, attributes: Record<string, unknown>): HassEntity => ({
  entity_id,
  state: String(attributes.remaining_weight ?? 0),
  attributes,
});

const spoolAttributes = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  filament_id: id * 10,
  remaining_weight: 500,
  ...extra,
});

const toStates = (...entities: HassEntity[]): Record<string, HassEntity> =>
  Object.fromEntries(entities.map((e) => [e.entity_id, e]));

const states = toStates(
  entity("sensor.spoolman_spool_1", spoolAttributes(1, {
    filament_name: "PLA Matte Black ",
    filament_material: "PLA",
    filament_vendor_name: "Sunlu",
    filament_color_hex: "1A1A1A",
    location: "Slot 1",
    remaining_weight: 880,
    used_weight: 120,
    initial_weight: 1000,
    spool_weight: 189,
    archived: false,
  })),
  entity("sensor.spoolman_spool_2", spoolAttributes(2, {
    filament_name: "PLA Green",
    location: "Slot 2",
    remaining_weight: 0,
    archived: true,
  })),
  entity("sensor.spoolman_spool_3_used_weight", { location: "Slot 3", id: 3 }),
  entity("sensor.spoolman_filament_1", { id: 1, name: "PLA Matte Black", spool_weight: 189 }),
  entity("light.kitchen", { location: "Slot 3" }),
);

describe("readSpools", () => {
  it("reads only the main spool sensors", () => {
    expect(readSpools(states).map((spool) => spool.id)).toEqual([1, 2]);
  });

  it("finds a spool sensor that the user renamed", () => {
    const renamed = toStates(entity("sensor.black_pla", spoolAttributes(7, { location: "Slot 1" })));
    expect(readSpools(renamed)).toMatchObject([{ id: 7, entityId: "sensor.black_pla", location: "Slot 1" }]);
  });

  it("ignores spool-like attributes outside sensors", () => {
    expect(readSpools(toStates(entity("input_text.spool", spoolAttributes(8))))).toEqual([]);
  });

  it("maps the flattened attributes of the integration", () => {
    const [spool] = readSpools(states);
    expect(spool).toMatchObject({
      name: "PLA Matte Black",
      material: "PLA",
      vendor: "Sunlu",
      colorHex: "1A1A1A",
      location: "Slot 1",
      remainingWeight: 880,
      usedWeight: 120,
      initialWeight: 1000,
      spoolWeight: 189,
      archived: false,
    });
  });

  it("takes the empty spool weight from the spool, then the filament, then the vendor", () => {
    const weights = readSpools(toStates(
      entity("sensor.a", spoolAttributes(1, { spool_weight: 150, filament_spool_weight: 160, filament_vendor_empty_spool_weight: 170 })),
      entity("sensor.b", spoolAttributes(2, { filament_spool_weight: 160, filament_vendor_empty_spool_weight: 170 })),
      entity("sensor.c", spoolAttributes(3, { spool_weight: null, filament_vendor_empty_spool_weight: 170 })),
      entity("sensor.d", spoolAttributes(4)),
    )).map((spool) => spool.spoolWeight);
    expect(weights).toEqual([150, 160, 170, null]);
  });

  it("falls back to the filament weight as the initial weight", () => {
    const [spool] = readSpools(toStates(entity("sensor.a", spoolAttributes(1, { filament_weight: 1000 }))));
    expect(spool.initialWeight).toBe(1000);
  });

  it("rejects a color that is not a hex value", () => {
    const [spool] = readSpools(toStates(entity("sensor.a", spoolAttributes(9, { filament_color_hex: "000;background:url(x)" }))));
    expect(spool.colorHex).toBe("FFFFFF");
  });

  it("falls back to a white swatch and no used weight", () => {
    const [, spool] = readSpools(states);
    expect(spool.colorHex).toBe("FFFFFF");
    expect(spool.usedWeight).toBe(0);
  });
});

describe("spoolsBySlot", () => {
  it("places active spools and leaves archived ones out", () => {
    const bySlot = spoolsBySlot(readSpools(states), ["Slot 1", "Slot 2", "Slot 3"]);
    expect(bySlot.get("Slot 1")?.id).toBe(1);
    expect(bySlot.get("Slot 2")).toBeUndefined();
    expect(bySlot.get("Slot 3")).toBeUndefined();
  });
});
