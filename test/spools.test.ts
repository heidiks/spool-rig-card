import { describe, expect, it } from "vitest";
import { readSpools, spoolsBySlot, type HassEntity } from "../src/spools";

const entity = (entity_id: string, attributes: Record<string, unknown>): HassEntity => ({
  entity_id,
  state: String(attributes.remaining_weight ?? 0),
  attributes,
});

const states: Record<string, HassEntity> = {
  "sensor.spoolman_spool_1": entity("sensor.spoolman_spool_1", {
    id: 1,
    filament_name: "PLA Matte Black ",
    filament_material: "PLA",
    filament_vendor_name: "Sunlu",
    filament_color_hex: "1A1A1A",
    location: "Slot 1",
    remaining_weight: 880,
    used_weight: 120,
    archived: false,
  }),
  "sensor.spoolman_spool_2": entity("sensor.spoolman_spool_2", {
    id: 2,
    filament_name: "PLA Green",
    location: "Slot 2",
    remaining_weight: 0,
    archived: true,
  }),
  "sensor.spoolman_spool_3_used_weight": entity("sensor.spoolman_spool_3_used_weight", { location: "Slot 3" }),
  "light.kitchen": entity("light.kitchen", { location: "Slot 3" }),
};

describe("readSpools", () => {
  it("reads only the main spool sensors", () => {
    expect(readSpools(states).map((spool) => spool.id)).toEqual([1, 2]);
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
      archived: false,
    });
  });

  it("rejects a color that is not a hex value", () => {
    const [spool] = readSpools({
      "sensor.spoolman_spool_9": entity("sensor.spoolman_spool_9", { id: 9, filament_color_hex: "000;background:url(x)" }),
    });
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
