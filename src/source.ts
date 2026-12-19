import { readSpools, type HassEntity, type Spool } from "./spools";

export interface HomeAssistant {
  states: Record<string, HassEntity>;
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: Record<string, unknown>,
    notifyOnError?: boolean,
  ): Promise<unknown>;
}

export interface SourceCapabilities {
  nativeMeasure: boolean;
  editFilament: boolean;
  archivedSpools: boolean;
}

export interface SpoolSource {
  readonly capabilities: SourceCapabilities;
  update(hass: HomeAssistant): void;
  spools(): Spool[];
  setLocation(id: number, location: string | null): Promise<void>;
  useWeight(id: number, grams: number): Promise<void>;
  setRemaining(id: number, grams: number): Promise<void>;
  archive(id: number): Promise<void>;
}

export type SourceKind = "integration";

export const SOURCE_KINDS: readonly SourceKind[] = ["integration"];

export class IntegrationSource implements SpoolSource {
  readonly capabilities: SourceCapabilities = {
    nativeMeasure: false,
    editFilament: false,
    archivedSpools: false,
  };

  private hass?: HomeAssistant;
  private states?: Record<string, HassEntity>;
  private cached: Spool[] = [];

  update(hass: HomeAssistant): void {
    this.hass = hass;
    if (hass.states === this.states) return;
    this.states = hass.states;
    this.cached = readSpools(hass.states);
  }

  spools(): Spool[] {
    return this.cached;
  }

  setLocation(id: number, location: string | null): Promise<void> {
    return this.patchSpool(id, { location: location ?? "" });
  }

  async useWeight(id: number, grams: number): Promise<void> {
    assertGrams(grams, { allowZero: false });
    return this.call("use_spool_filament", { id, use_weight: grams });
  }

  async setRemaining(id: number, grams: number): Promise<void> {
    assertGrams(grams, { allowZero: true });
    return this.patchSpool(id, { remaining_weight: grams });
  }

  archive(id: number): Promise<void> {
    return this.patchSpool(id, { archived: true, location: "" });
  }

  private patchSpool(id: number, data: Record<string, unknown>): Promise<void> {
    return this.call("patch_spool", { id, ...data });
  }

  private async call(service: string, data: Record<string, unknown>): Promise<void> {
    if (!this.hass) throw new Error("Home Assistant is not connected yet.");
    try {
      await this.hass.callService("spoolman", service, data, undefined, false);
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && typeof (error as { message?: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return String(error);
}

function assertGrams(grams: number, { allowZero }: { allowZero: boolean }): void {
  if (!Number.isFinite(grams) || grams < 0 || (!allowZero && grams === 0)) {
    throw new Error(`Invalid weight: ${grams} g.`);
  }
}

export function createSource(kind: SourceKind = "integration"): SpoolSource {
  switch (kind) {
    case "integration":
      return new IntegrationSource();
  }
}
