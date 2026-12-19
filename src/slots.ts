import type { Spool } from "./spools";

export interface LocationChange {
  spool: Spool;
  location: string | null;
}

export function isEmpty(spool: Spool): boolean {
  return spool.remainingWeight !== null && spool.remainingWeight <= 0;
}

export function spoolLabel(spool: Spool): string {
  return spool.name || spool.material || `Spool ${spool.id}`;
}

export function pickerOptions(spools: Spool[], slot: string, cardSlots: string[], query = ""): Spool[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const inCard = (spool: Spool) => spool.location !== null && cardSlots.includes(spool.location);
  return spools
    .filter((spool) => !spool.archived && !isEmpty(spool) && spool.location !== slot)
    .filter((spool) => {
      const haystack = [spool.name, spool.material, spool.vendor, spool.location ?? ""].join(" ").toLowerCase();
      return terms.every((term) => haystack.includes(term));
    })
    .sort(
      (a, b) =>
        Number(inCard(a)) - Number(inCard(b)) ||
        Number(b.usedWeight > 0) - Number(a.usedWeight > 0) ||
        a.material.localeCompare(b.material) ||
        spoolLabel(a).localeCompare(spoolLabel(b)) ||
        a.id - b.id,
    );
}

export function loadChanges(spools: Spool[], spoolId: number, slot: string): LocationChange[] {
  const chosen = spools.find((spool) => spool.id === spoolId);
  if (!chosen || chosen.location === slot) return [];
  const occupants = spools.filter((spool) => spool.id !== spoolId && !spool.archived && spool.location === slot);
  return [
    ...occupants.map((spool) => ({ spool, location: null })),
    { spool: chosen, location: slot },
  ];
}

export function openedSpools(spools: Spool[], cardSlots: string[]): Spool[] {
  return spools
    .filter(
      (spool) =>
        !spool.archived &&
        !isEmpty(spool) &&
        spool.usedWeight > 0 &&
        !(spool.location !== null && cardSlots.includes(spool.location)),
    )
    .sort(
      (a, b) =>
        (a.remainingWeight ?? Number.POSITIVE_INFINITY) - (b.remainingWeight ?? Number.POSITIVE_INFINITY) || a.id - b.id,
    );
}
