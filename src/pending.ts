import type { Spool } from "./spools";

export type SpoolPatch = Partial<Pick<Spool, "location" | "remainingWeight" | "usedWeight" | "archived">>;

interface PendingWrite {
  id: number;
  patch: SpoolPatch;
  since: number;
}

const WEIGHT_TOLERANCE = 0.5;

export class PendingOverlay {
  private writes: PendingWrite[] = [];

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly ttlMs = 30_000,
  ) {}

  async track(id: number, patch: SpoolPatch, write: () => Promise<void>): Promise<void> {
    const pending: PendingWrite = { id, patch, since: this.now() };
    this.writes.push(pending);
    try {
      await write();
    } catch (error) {
      this.writes = this.writes.filter((item) => item !== pending);
      throw error;
    }
  }

  apply(spools: Spool[]): Spool[] {
    this.prune(spools);
    if (this.writes.length === 0) return spools;
    return spools.map((spool) =>
      this.writes.filter((item) => item.id === spool.id).reduce((current, item) => ({ ...current, ...item.patch }), spool),
    );
  }

  isPending(id: number): boolean {
    return this.writes.some((item) => item.id === id);
  }

  get size(): number {
    return this.writes.length;
  }

  private prune(spools: Spool[]): void {
    const byId = new Map(spools.map((spool) => [spool.id, spool]));
    const now = this.now();
    this.writes = this.writes.filter((item) => {
      if (now - item.since > this.ttlMs) return false;
      const spool = byId.get(item.id);
      if (!spool) return item.patch.archived !== true;
      return !confirmed(spool, item.patch);
    });
  }
}

function confirmed(spool: Spool, patch: SpoolPatch): boolean {
  return (Object.keys(patch) as (keyof SpoolPatch)[]).every((key) => {
    const expected = patch[key];
    const actual = spool[key];
    if (typeof expected === "number" && typeof actual === "number") {
      return Math.abs(expected - actual) <= WEIGHT_TOLERANCE;
    }
    return expected === actual;
  });
}

export const patches = {
  location: (location: string | null): SpoolPatch => ({ location }),
  use: (spool: Spool, grams: number): SpoolPatch => ({
    usedWeight: spool.usedWeight + grams,
    ...(spool.remainingWeight === null ? {} : { remainingWeight: spool.remainingWeight - grams }),
  }),
  remaining: (grams: number): SpoolPatch => ({ remainingWeight: grams }),
  archive: (): SpoolPatch => ({ archived: true, location: null }),
};
