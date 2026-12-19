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
  initialWeight: number | null;
  spoolWeight: number | null;
  archived: boolean;
}

const HEX_COLOR = /^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const firstNumber = (...values: unknown[]): number | null =>
  values.map(number).find((value) => value !== null) ?? null;

export function isSpoolEntity(entity: HassEntity): boolean {
  const a = entity.attributes;
  return (
    entity.entity_id.startsWith("sensor.") &&
    number(a.id) !== null &&
    a.filament_id !== undefined &&
    "remaining_weight" in a
  );
}

export function readSpool(entity: HassEntity): Spool {
  const a = entity.attributes;
  const color = text(a.filament_color_hex);
  return {
    entityId: entity.entity_id,
    id: number(a.id) as number,
    name: text(a.filament_name),
    material: text(a.filament_material),
    vendor: text(a.filament_vendor_name),
    colorHex: HEX_COLOR.test(color) ? color : "FFFFFF",
    location: text(a.location) || null,
    remainingWeight: number(a.remaining_weight),
    usedWeight: number(a.used_weight) ?? 0,
    initialWeight: firstNumber(a.initial_weight, a.filament_weight),
    spoolWeight: firstNumber(a.spool_weight, a.filament_spool_weight, a.filament_vendor_empty_spool_weight),
    archived: a.archived === true,
  };
}

export function readSpools(states: Record<string, HassEntity>): Spool[] {
  return Object.values(states)
    .filter(isSpoolEntity)
    .map(readSpool)
    .sort((a, b) => a.id - b.id);
}

export function spoolsBySlot(spools: Spool[], slots: string[]): Map<string, Spool | undefined> {
  const active = spools.filter((spool) => !spool.archived && spool.location);
  return new Map(slots.map((slot) => [slot, active.find((spool) => spool.location === slot)]));
}
