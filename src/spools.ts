export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
}

export interface Spool {
  entityId: string;
  id: number;
  name: string;
  material: string;
  vendor: string;
  colorHex: string;
  location: string | null;
  remainingWeight: number | null;
  usedWeight: number;
  archived: boolean;
}

const SPOOL_ENTITY = /^sensor\.spoolman_spool_\d+$/;
const HEX_COLOR = /^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function readSpools(states: Record<string, HassEntity>): Spool[] {
  return Object.values(states)
    .filter((entity) => SPOOL_ENTITY.test(entity.entity_id))
    .map((entity) => {
      const a = entity.attributes;
      return {
        entityId: entity.entity_id,
        id: number(a.id) ?? Number(entity.entity_id.split("_").pop()),
        name: text(a.filament_name),
        material: text(a.filament_material),
        vendor: text(a.filament_vendor_name),
        colorHex: HEX_COLOR.test(text(a.filament_color_hex)) ? text(a.filament_color_hex) : "FFFFFF",
        location: text(a.location) || null,
        remainingWeight: number(a.remaining_weight),
        usedWeight: number(a.used_weight) ?? 0,
        archived: a.archived === true,
      };
    });
}

export function spoolsBySlot(spools: Spool[], slots: string[]): Map<string, Spool | undefined> {
  const active = spools.filter((spool) => !spool.archived && spool.location);
  return new Map(slots.map((slot) => [slot, active.find((spool) => spool.location === slot)]));
}
