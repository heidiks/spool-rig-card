import { describe, expect, it } from "vitest";
import { patches, PendingOverlay } from "../src/pending";
import type { Spool } from "../src/spools";

const spool = (id: number, overrides: Partial<Spool> = {}): Spool => ({
  entityId: `sensor.spoolman_spool_${id}`,
  id,
  name: "PLA",
  material: "PLA",
  vendor: "",
  colorHex: "FFFFFF",
  location: null,
  remainingWeight: 800,
  usedWeight: 200,
  initialWeight: 1000,
  spoolWeight: 189,
  archived: false,
  ...overrides,
});

const clock = () => {
  let time = 0;
  return { now: () => time, advance: (ms: number) => (time += ms) };
};

const deferred = () => {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("PendingOverlay", () => {
  it("shows a write right away, before Home Assistant confirms it", () => {
    const overlay = new PendingOverlay();
    void overlay.track(1, patches.location("Hub 1"), () => new Promise(() => {}));
    expect(overlay.apply([spool(1)])[0].location).toBe("Hub 1");
    expect(overlay.isPending(1)).toBe(true);
  });

  it("drops the write once the state matches", async () => {
    const overlay = new PendingOverlay();
    await overlay.track(1, patches.location("Hub 1"), async () => {});
    overlay.apply([spool(1)]);
    expect(overlay.isPending(1)).toBe(true);
    expect(overlay.apply([spool(1, { location: "Hub 1" })])[0].location).toBe("Hub 1");
    expect(overlay.isPending(1)).toBe(false);
  });

  it("accepts weights rounded by Spoolman", async () => {
    const overlay = new PendingOverlay();
    await overlay.track(1, patches.remaining(512.3), async () => {});
    overlay.apply([spool(1, { remainingWeight: 512 })]);
    expect(overlay.size).toBe(0);
  });

  it("undoes the write and rethrows when the service fails", async () => {
    const overlay = new PendingOverlay();
    const write = deferred();
    const tracked = overlay.track(1, patches.location("Hub 1"), () => write.promise);
    expect(overlay.apply([spool(1)])[0].location).toBe("Hub 1");
    write.reject(new Error("Spoolman is down"));
    await expect(tracked).rejects.toThrow("Spoolman is down");
    expect(overlay.apply([spool(1)])[0].location).toBeNull();
  });

  it("gives up after the timeout and shows the real state", async () => {
    const time = clock();
    const overlay = new PendingOverlay(time.now, 30_000);
    await overlay.track(1, patches.location("Hub 1"), async () => {});
    time.advance(30_001);
    expect(overlay.apply([spool(1)])[0].location).toBeNull();
    expect(overlay.size).toBe(0);
  });

  it("hides an archived spool until it leaves Home Assistant", async () => {
    const overlay = new PendingOverlay();
    await overlay.track(1, patches.archive(), async () => {});
    expect(overlay.apply([spool(1, { location: "Hub 1" })])[0]).toMatchObject({ archived: true, location: null });
    overlay.apply([]);
    expect(overlay.size).toBe(0);
  });

  it("keeps the latest of two writes on the same spool", async () => {
    const overlay = new PendingOverlay();
    await overlay.track(1, patches.location("Hub 1"), async () => {});
    await overlay.track(1, patches.location("Hub 2"), async () => {});
    expect(overlay.apply([spool(1)])[0].location).toBe("Hub 2");
  });

  it("leaves other spools untouched", async () => {
    const overlay = new PendingOverlay();
    await overlay.track(1, patches.location("Hub 1"), async () => {});
    const other = spool(2);
    expect(overlay.apply([spool(1), other])[1]).toBe(other);
  });
});

describe("patches", () => {
  it("subtracts slicer grams from the remaining weight", () => {
    expect(patches.use(spool(1), 25)).toEqual({ usedWeight: 225, remainingWeight: 775 });
  });

  it("only adds used weight when the remaining weight is unknown", () => {
    expect(patches.use(spool(1, { remainingWeight: null }), 25)).toEqual({ usedWeight: 225 });
  });
});
