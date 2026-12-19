import { readSpools, type HassEntity, type Spool } from "./spools";

export interface HomeAssistant {
  states: Record<string, HassEntity>;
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
}

export type SourceKind = "integration";

export const SOURCE_KINDS: readonly SourceKind[] = ["integration"];

export class IntegrationSource implements SpoolSource {
  readonly capabilities: SourceCapabilities = {
    nativeMeasure: false,
    editFilament: false,
    archivedSpools: false,
  };

  private states?: Record<string, HassEntity>;
  private cached: Spool[] = [];

  update(hass: HomeAssistant): void {
    if (hass.states === this.states) return;
    this.states = hass.states;
    this.cached = readSpools(hass.states);
  }

  spools(): Spool[] {
    return this.cached;
  }
}

export function createSource(kind: SourceKind = "integration"): SpoolSource {
  switch (kind) {
    case "integration":
      return new IntegrationSource();
  }
}
