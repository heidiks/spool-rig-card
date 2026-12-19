export const HA_URL = "http://localhost:8123";
export const SPOOLMAN_URL = "http://localhost:7912";
export const DEV_USER = "dev";
export const DEV_PASSWORD = "spool-rig-card-dev";

export interface SpoolmanSpool {
  id: number;
  location?: string;
  archived: boolean;
  remaining_weight: number;
  used_weight: number;
  filament: { name: string };
}

export async function haToken(): Promise<string> {
  const clientId = `${HA_URL}/`;
  const flow = await post("/auth/login_flow", { client_id: clientId, handler: ["homeassistant", null], redirect_uri: clientId });
  const login = await post(`/auth/login_flow/${flow.flow_id}`, { client_id: clientId, username: DEV_USER, password: DEV_PASSWORD });
  const response = await fetch(`${HA_URL}/auth/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "authorization_code", code: login.result, client_id: clientId }),
  });
  return (await response.json()).access_token;
}

export async function reloadSpoolmanIntegration(token: string): Promise<void> {
  const headers = { Authorization: `Bearer ${token}` };
  const entries: { entry_id: string; domain: string }[] = await (
    await fetch(`${HA_URL}/api/config/config_entries/entry`, { headers })
  ).json();
  const entry = entries.find((item) => item.domain === "spoolman");
  if (!entry) throw new Error("The Spoolman integration is not set up. Run dev/setup.sh first.");
  await fetch(`${HA_URL}/api/config/config_entries/entry/${entry.entry_id}/reload`, { method: "POST", headers });
}

export async function haSpoolLocations(token: string): Promise<string[]> {
  const states: { attributes: Record<string, unknown> }[] = await (
    await fetch(`${HA_URL}/api/states`, { headers: { Authorization: `Bearer ${token}` } })
  ).json();
  return states
    .filter((state) => typeof state.attributes.id === "number" && "filament_id" in state.attributes)
    .map((state) => String(state.attributes.location ?? ""));
}

export async function spoolmanSpools(): Promise<SpoolmanSpool[]> {
  return (await fetch(`${SPOOLMAN_URL}/api/v1/spool?allow_archived=true`)).json();
}

export async function spoolNamed(name: string, location?: string): Promise<SpoolmanSpool> {
  const spool = (await spoolmanSpools()).find(
    (item) => item.filament.name === name && (location === undefined || (item.location ?? "") === location),
  );
  if (!spool) throw new Error(`No spool "${name}" in Spoolman`);
  return spool;
}

async function post(path: string, body: unknown) {
  const response = await fetch(`${HA_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return response.json();
}
