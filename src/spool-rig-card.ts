import { LitElement, css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { createSource, SOURCE_KINDS, type HomeAssistant, type SourceKind, type SpoolSource } from "./source";
import { spoolsBySlot, type Spool } from "./spools";

interface SlotGroup {
  name: string;
  slots: string[];
}

export interface SpoolRigCardConfig {
  type: string;
  title?: string;
  source?: SourceKind;
  groups: SlotGroup[];
}

const STUB_GROUPS: SlotGroup[] = [{ name: "Printer", slots: ["Slot 1", "Slot 2", "Slot 3", "Slot 4"] }];

export class SpoolRigCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    config: { state: true },
  };

  hass?: HomeAssistant;
  config?: SpoolRigCardConfig;
  private source?: SpoolSource;

  static getStubConfig(): Omit<SpoolRigCardConfig, "type"> {
    return { groups: STUB_GROUPS };
  }

  setConfig(config: SpoolRigCardConfig): void {
    if (config.source !== undefined && !SOURCE_KINDS.includes(config.source)) {
      throw new Error(`Unknown source "${config.source}". Use one of: ${SOURCE_KINDS.join(", ")}.`);
    }
    if (!Array.isArray(config.groups) || config.groups.length === 0) {
      throw new Error("Define at least one group of slots in `groups`.");
    }
    for (const group of config.groups) {
      if (!group.name || !Array.isArray(group.slots) || group.slots.length === 0) {
        throw new Error("Each group needs a `name` and a non-empty list of `slots`.");
      }
    }
    this.config = config;
    this.source = createSource(config.source);
  }

  getCardSize(): number {
    return 2 + (this.config?.groups.length ?? 1) * 2;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  render() {
    if (!this.config || !this.hass || !this.source) return nothing;
    this.source.update(this.hass);
    const spools = this.source.spools();
    const allSlots = this.config.groups.flatMap((group) => group.slots);
    const bySlot = spoolsBySlot(spools, allSlots);
    return html`
      <ha-card .header=${this.config.title}>
        <div class="groups">
          ${this.config.groups.map(
            (group) => html`
              <section>
                <h3>${group.name}</h3>
                <div class="slots">${group.slots.map((slot) => this.renderSlot(slot, bySlot.get(slot)))}</div>
              </section>
            `,
          )}
        </div>
      </ha-card>
    `;
  }

  private renderSlot(slot: string, spool: Spool | undefined) {
    return html`
      <div class="slot ${spool ? "" : "empty"}">
        <span class="swatch" style=${styleMap(spool ? { background: `#${spool.colorHex}` } : {})}></span>
        <span class="slot-name">${slot}</span>
        ${spool
          ? html`<span class="spool">${spool.name || spool.material}</span>
              <span class="weight">${spool.remainingWeight === null ? "" : `${Math.round(spool.remainingWeight)} g`}</span>`
          : html`<span class="spool">empty</span>`}
      </div>
    `;
  }

  static styles = css`
    .groups {
      display: grid;
      gap: 16px;
      padding: 0 16px 16px;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 0.9rem;
      font-weight: 500;
      color: var(--secondary-text-color);
    }
    .slots {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 8px;
    }
    .slot {
      display: grid;
      gap: 4px;
      padding: 10px;
      border-radius: var(--ha-card-border-radius, 12px);
      border: 1px solid var(--divider-color);
    }
    .slot.empty {
      border-style: dashed;
      color: var(--secondary-text-color);
    }
    .swatch {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 1px solid var(--divider-color);
    }
    .slot-name {
      font-size: 0.8rem;
      color: var(--secondary-text-color);
    }
    .weight {
      font-variant-numeric: tabular-nums;
    }
  `;
}

if (!customElements.get("spool-rig-card")) {
  customElements.define("spool-rig-card", SpoolRigCard);
}

declare global {
  interface Window {
    customCards?: { type: string; name: string; description: string; preview?: boolean }[];
  }
}

window.customCards = window.customCards ?? [];
window.customCards.push({
  type: "spool-rig-card",
  name: "Spool Rig Card",
  description: "Spoolman spools by printer slot",
  preview: false,
});
