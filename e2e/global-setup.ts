import { execFileSync } from "node:child_process";
import { haSpoolLocations, haToken, reloadSpoolmanIntegration, SPOOLMAN_URL } from "./ha";

export default async function globalSetup() {
  execFileSync("python3", ["dev/seed_spoolman.py", SPOOLMAN_URL, "--reset"], { stdio: "inherit" });
  const token = await haToken();
  await reloadSpoolmanIntegration(token);
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const locations = await haSpoolLocations(token);
    if (locations.length === 7 && locations.includes("Slot 1") && locations.includes("Shelf")) return;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error("Home Assistant did not pick up the seeded spools in time.");
}
