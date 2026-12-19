import type { Spool } from "./spools";

export interface EmptySpoolWeight {
  vendor: string;
  grams: number;
}

export interface EmptyWeight {
  grams: number;
  from: "spoolman" | "config";
}

export function parseGrams(text: string): number | null {
  const normalized = text.trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const grams = Number(normalized);
  return Number.isFinite(grams) ? grams : null;
}

export function emptySpoolWeight(spool: Spool, table: EmptySpoolWeight[] = []): EmptyWeight | null {
  if (spool.spoolWeight !== null) return { grams: spool.spoolWeight, from: "spoolman" };
  const vendor = spool.vendor.toLowerCase();
  const match = vendor ? table.find((entry) => entry.vendor.trim().toLowerCase() === vendor) : undefined;
  return match ? { grams: match.grams, from: "config" } : null;
}

export function remainingFromScale(measured: number, empty: number): number {
  return Math.max(0, Math.round((measured - empty) * 10) / 10);
}
