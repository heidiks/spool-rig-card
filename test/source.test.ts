import { describe, expect, it } from "vitest";
import { createSource, IntegrationSource, type HomeAssistant } from "../src/source";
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

interface ServiceCall {
  domain: string;
  service: string;
  data?: Record<string, unknown>;
  notifyOnError?: boolean;
}

const fakeHass = (states: Record<string, HassEntity> = {}, fail?: Error) => {
  const calls: ServiceCall[] = [];
  const hass: HomeAssistant = {
    states,
    callService: async (domain, service, data, _target, notifyOnError) => {
      calls.push({ domain, service, data, ...(notifyOnError === undefined ? {} : { notifyOnError }) });
      if (fail) throw fail;
    },
  };
  return { hass, calls };
};

const connected = (fail?: Error) => {
  const { hass, calls } = fakeHass(spoolStates(1), fail);
  const source = new IntegrationSource();
  source.update(hass);
  return { source, calls };
};

describe("IntegrationSource writes", () => {
  it("loads a spool into a slot", async () => {
    const { source, calls } = connected();
    await source.setLocation(1, "Hub 3");
    expect(calls).toEqual([{ domain: "spoolman", service: "patch_spool", data: { id: 1, location: "Hub 3" }, notifyOnError: false }]);
  });

  it("unloads with an empty location, which the integration accepts instead of null", async () => {
    const { source, calls } = connected();
    await source.setLocation(1, null);
    expect(calls[0].data).toEqual({ id: 1, location: "" });
  });

  it("logs slicer grams through use_spool_filament", async () => {
    const { source, calls } = connected();
    await source.useWeight(1, 12.5);
    expect(calls).toEqual([{ domain: "spoolman", service: "use_spool_filament", data: { id: 1, use_weight: 12.5 }, notifyOnError: false }]);
  });

  it("sets the remaining weight, zero included", async () => {
    const { source, calls } = connected();
    await source.setRemaining(1, 0);
    expect(calls[0]).toEqual({ domain: "spoolman", service: "patch_spool", data: { id: 1, remaining_weight: 0 }, notifyOnError: false });
  });

  it("archives and unloads a finished spool", async () => {
    const { source, calls } = connected();
    await source.archive(1);
    expect(calls[0].data).toEqual({ id: 1, archived: true, location: "" });
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])("refuses %s grams of usage", async (grams) => {
    const { source, calls } = connected();
    await expect(source.useWeight(1, grams)).rejects.toThrow("Invalid weight");
    expect(calls).toEqual([]);
  });

  it("refuses a negative remaining weight", async () => {
    const { source } = connected();
    await expect(source.setRemaining(1, -1)).rejects.toThrow("Invalid weight");
  });

  it("passes service errors to the caller", async () => {
    const { source } = connected(new Error("Spoolman is down"));
    await expect(source.archive(1)).rejects.toThrow("Spoolman is down");
  });

  it("turns Home Assistant error objects into errors with their message", async () => {
    const { source } = connected({ code: "home_assistant_error", message: "Failed to patch spool" } as unknown as Error);
    await expect(source.archive(1)).rejects.toThrow("Failed to patch spool");
  });

  it("asks Home Assistant not to show its own error toast", async () => {
    const { source, calls } = connected();
    await source.setLocation(1, "Slot 1");
    expect(calls[0].notifyOnError).toBe(false);
  });

  it("refuses to write before Home Assistant is connected", async () => {
    await expect(new IntegrationSource().setLocation(1, "Slot 1")).rejects.toThrow("not connected");
  });
});

describe("IntegrationSource", () => {
  it("reads the spools from the Home Assistant states", () => {
    const source = new IntegrationSource();
    source.update(fakeHass(spoolStates(1, 2)).hass);
    expect(source.spools().map((spool) => spool.id)).toEqual([1, 2]);
  });

  it("reuses the spools while the states object is the same", () => {
    const source = new IntegrationSource();
    const { hass } = fakeHass(spoolStates(1));
    source.update(hass);
    const first = source.spools();
    source.update(hass);
    expect(source.spools()).toBe(first);
  });

  it("reads again when Home Assistant sends new states", () => {
    const source = new IntegrationSource();
    source.update(fakeHass(spoolStates(1)).hass);
    source.update(fakeHass(spoolStates(1, 3)).hass);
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
