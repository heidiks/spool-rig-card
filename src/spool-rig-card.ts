import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { patches, PendingOverlay, type SpoolPatch } from "./pending";
import { loadChanges, pickerOptions, spoolLabel } from "./slots";
import { createSource, errorMessage, SOURCE_KINDS, type HomeAssistant, type SourceKind, type SpoolSource } from "./source";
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

type Sheet = { kind: "picker"; slot: string } | { kind: "spool"; spoolId: number };

const STUB_GROUPS: SlotGroup[] = [{ name: "Printer", slots: ["Slot 1", "Slot 2", "Slot 3", "Slot 4"] }];
const PENDING_TTL_MS = 30_000;

const grams = (spool: Spool) => (spool.remainingWeight === null ? "" : `${Math.round(spool.remainingWeight)} g`);
const details = (spool: Spool) => [`#${spool.id}`, spool.material, spool.vendor].filter(Boolean).join(" · ");

export class SpoolRigCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    config: { state: true },
    sheet: { state: true },
    query: { state: true },
  };

  hass?: HomeAssistant;
  config?: SpoolRigCardConfig;
  sheet: Sheet | null = null;
  query = "";
  private source?: SpoolSource;
  private readonly pending = new PendingOverlay(undefined, PENDING_TTL_MS);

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

  private get cardSlots(): string[] {
    return this.config?.groups.flatMap((group) => group.slots) ?? [];
  }

  private currentSpools(): Spool[] {
    if (!this.hass || !this.source) return [];
    this.source.update(this.hass);
    return this.pending.apply(this.source.spools());
  }

  protected updated(changed: PropertyValues<this>): void {
    if (!changed.has("sheet")) return;
    const dialog = this.renderRoot.querySelector("dialog");
    if (!dialog) return;
    if (this.sheet && !dialog.open) dialog.showModal();
    if (!this.sheet && dialog.open) dialog.close();
  }

  render() {
    if (!this.config || !this.hass || !this.source) return nothing;
    const spools = this.currentSpools();
    const bySlot = spoolsBySlot(spools, this.cardSlots);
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
      <dialog @close=${this.onDialogClose} @click=${this.onDialogClick}>${this.renderSheet(spools)}</dialog>
    `;
  }

  private renderSlot(slot: string, spool: Spool | undefined) {
    const open = () => (this.sheet = spool ? { kind: "spool", spoolId: spool.id } : { kind: "picker", slot });
    const label = spool ? `${slot}: ${spoolLabel(spool)}, ${grams(spool) || "weight unknown"}` : `${slot}: empty, load a spool`;
    return html`
      <button class="slot ${spool ? "" : "empty"}" aria-label=${label} @click=${open}>
        ${this.renderSwatch(spool)}
        <span class="slot-name">${slot}</span>
        ${spool
          ? html`<span class="spool">${spoolLabel(spool)}</span><span class="weight">${grams(spool)}</span>`
          : html`<span class="spool">empty</span>`}
        ${spool && this.pending.isPending(spool.id) ? html`<span class="saving">saving</span>` : nothing}
      </button>
    `;
  }

  private renderSwatch(spool: Spool | undefined) {
    return html`<span class="swatch" style=${styleMap(spool ? { background: `#${spool.colorHex}` } : {})}></span>`;
  }

  private renderSheet(spools: Spool[]) {
    if (!this.sheet) return nothing;
    if (this.sheet.kind === "picker") return this.renderPicker(spools, this.sheet.slot);
    const spoolId = this.sheet.spoolId;
    const spool = spools.find((item) => item.id === spoolId && !item.archived);
    return spool ? this.renderSpool(spool) : this.renderMissing();
  }

  private renderPicker(spools: Spool[], slot: string) {
    const options = pickerOptions(spools, slot, this.cardSlots, this.query);
    return html`
      <header>
        <h2>Load into ${slot}</h2>
        <button class="close" aria-label="Close" @click=${this.closeSheet}>×</button>
      </header>
      <input
        type="search"
        placeholder="Search material, name, vendor"
        aria-label="Search spools"
        .value=${this.query}
        @input=${(event: Event) => (this.query = (event.target as HTMLInputElement).value)}
      />
      <ul class="options">
        ${options.length === 0
          ? html`<li class="none">No spools to load.</li>`
          : options.map(
              (spool) => html`
                <li>
                  <button class="option" @click=${() => this.load(spools, spool.id, slot)}>
                    ${this.renderSwatch(spool)}
                    <span class="option-text">
                      <span class="spool">${spoolLabel(spool)}</span>
                      <span class="meta">${[details(spool), spool.location ? `in ${spool.location}` : ""].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span class="weight">${grams(spool)}</span>
                  </button>
                </li>
              `,
            )}
      </ul>
    `;
  }

  private renderSpool(spool: Spool) {
    const slot = spool.location;
    return html`
      <header>
        ${this.renderSwatch(spool)}
        <div class="title">
          <h2>${spoolLabel(spool)}</h2>
          <span class="meta">${[details(spool), slot].filter(Boolean).join(" · ")}</span>
        </div>
        <button class="close" aria-label="Close" @click=${this.closeSheet}>×</button>
      </header>
      <dl>
        <div><dt>Remaining</dt><dd>${grams(spool) || "unknown"}</dd></div>
        <div><dt>Used</dt><dd>${Math.round(spool.usedWeight)} g</dd></div>
      </dl>
      <div class="actions">
        ${slot ? html`<button @click=${() => this.openPicker(slot)}>Swap spool</button>` : nothing}
        ${slot ? html`<button @click=${() => this.unload(spool)}>Unload</button>` : nothing}
      </div>
    `;
  }

  private renderMissing() {
    return html`
      <header>
        <h2>Spool not found</h2>
        <button class="close" aria-label="Close" @click=${this.closeSheet}>×</button>
      </header>
    `;
  }

  private openPicker(slot: string) {
    this.query = "";
    this.sheet = { kind: "picker", slot };
  }

  private closeSheet = () => {
    this.sheet = null;
  };

  private onDialogClose = () => {
    this.sheet = null;
    this.query = "";
  };

  private onDialogClick = (event: MouseEvent) => {
    if (event.target === event.currentTarget) this.closeSheet();
  };

  private load(spools: Spool[], spoolId: number, slot: string) {
    const source = this.source;
    if (!source) return;
    const changes = loadChanges(spools, spoolId, slot);
    this.closeSheet();
    void changes.reduce<Promise<boolean>>(
      (previous, change) =>
        previous.then(
          (ok) =>
            ok &&
            this.write(change.spool.id, patches.location(change.location), () =>
              source.setLocation(change.spool.id, change.location),
            ),
        ),
      Promise.resolve(true),
    );
  }

  private unload(spool: Spool) {
    const source = this.source;
    if (!source) return;
    this.closeSheet();
    void this.write(spool.id, patches.location(null), () => source.setLocation(spool.id, null));
  }

  private async write(spoolId: number, patch: SpoolPatch, call: () => Promise<void>): Promise<boolean> {
    const tracked = this.pending.track(spoolId, patch, call);
    this.requestUpdate();
    window.setTimeout(() => this.requestUpdate(), PENDING_TTL_MS + 100);
    try {
      await tracked;
      return true;
    } catch (error) {
      this.notify(`Could not save: ${errorMessage(error)}`);
      return false;
    } finally {
      this.requestUpdate();
    }
  }

  private notify(message: string) {
    this.dispatchEvent(new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true }));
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
    button {
      font: inherit;
      color: inherit;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    .slot:active,
    .option:active,
    .actions button:active {
      background: var(--secondary-background-color);
    }
    .slots {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 8px;
    }
    .slot {
      position: relative;
      display: grid;
      gap: 4px;
      justify-items: start;
      text-align: start;
      padding: 10px;
      min-height: 44px;
      border-radius: var(--ha-card-border-radius, 12px);
      border: 1px solid var(--divider-color);
      background: none;
    }
    .slot.empty {
      border-style: dashed;
      color: var(--secondary-text-color);
    }
    .slot:focus-visible,
    .option:focus-visible,
    .actions button:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
    .swatch {
      flex: none;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 1px solid var(--divider-color);
    }
    .slot-name,
    .meta {
      font-size: 0.8rem;
      color: var(--secondary-text-color);
    }
    .weight {
      font-variant-numeric: tabular-nums;
    }
    .saving {
      position: absolute;
      top: 8px;
      right: 8px;
      font-size: 0.7rem;
      color: var(--secondary-text-color);
    }
    dialog {
      width: min(480px, 100vw);
      max-height: min(80vh, 640px);
      margin: auto auto 0;
      padding: 16px;
      box-sizing: border-box;
      border: none;
      border-radius: 16px 16px 0 0;
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
    }
    @media (min-width: 600px) {
      dialog {
        margin: auto;
        border-radius: 16px;
      }
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 40%);
    }
    header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    header h2 {
      flex: 1;
      margin: 0;
      font-size: 1.1rem;
      font-weight: 500;
    }
    .title {
      flex: 1;
      display: grid;
    }
    .close {
      width: 44px;
      height: 44px;
      border: none;
      background: none;
      font-size: 1.5rem;
    }
    input[type="search"] {
      width: 100%;
      box-sizing: border-box;
      min-height: 44px;
      padding: 0 12px;
      margin-bottom: 8px;
      font: inherit;
      color: inherit;
      background: none;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
    }
    .options {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 4px;
    }
    .option {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 56px;
      padding: 8px;
      text-align: start;
      border: none;
      border-radius: 8px;
      background: none;
    }
    .option:hover {
      background: var(--secondary-background-color);
    }
    .option-text {
      flex: 1;
      display: grid;
    }
    .none {
      padding: 16px 8px;
      color: var(--secondary-text-color);
    }
    dl {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin: 0 0 16px;
    }
    dt {
      font-size: 0.8rem;
      color: var(--secondary-text-color);
    }
    dd {
      margin: 0;
      font-size: 1.2rem;
      font-variant-numeric: tabular-nums;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .actions button {
      min-height: 44px;
      border-radius: 8px;
      border: 1px solid var(--divider-color);
      background: none;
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
