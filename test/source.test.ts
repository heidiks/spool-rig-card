import { describe, expect, it } from "vitest";
import { createSource, IntegrationSource } from "../src/source";
import type { HassEntity } from "../src/spools";

const spoolStates = (...ids: number[]): Record<string, HassEntity> =>
  Object.fromEntries(
    ids.map((id) => [
      `sensor.spoolman_spool_${id}`,
      {
        entity_id: `sensor.spoolman_spool_${id}`,
        state: "500",
        attributes: { id, filament_id: id, remaining_weight: 500 },
      },
    ]),
  );

describe("IntegrationSource", () => {
  it("reads the spools from the Home Assistant states", () => {
    const source = new IntegrationSource();
    source.update({ states: spoolStates(1, 2) });
    expect(source.spools().map((spool) => spool.id)).toEqual([1, 2]);
  });

  it("reuses the spools while the states object is the same", () => {
    const source = new IntegrationSource();
    const hass = { states: spoolStates(1) };
    source.update(hass);
    const first = source.spools();
    source.update(hass);
    expect(source.spools()).toBe(first);
  });

  it("reads again when Home Assistant sends new states", () => {
    const source = new IntegrationSource();
    source.update({ states: spoolStates(1) });
    source.update({ states: spoolStates(1, 3) });
    expect(source.spools().map((spool) => spool.id)).toEqual([1, 3]);
  });

  it("cannot measure, edit filaments or list archived spools", () => {
    expect(new IntegrationSource().capabilities).toEqual({
      nativeMeasure: false,
      editFilament: false,
      archivedSpools: false,
    });
  });
});

describe("createSource", () => {
  it("uses the integration by default", () => {
    expect(createSource()).toBeInstanceOf(IntegrationSource);
  });
});
