import json
import sys
import urllib.request

BASE = sys.argv[1].rstrip("/") + "/api/v1"
RESET = "--reset" in sys.argv[2:]


def call(method, path, body=None):
    request = urllib.request.Request(
        f"{BASE}/{path}",
        data=None if body is None else json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method=method,
    )
    with urllib.request.urlopen(request) as response:
        payload = response.read()
        return json.loads(payload) if payload else None


def reset():
    for kind, query in [("spool", "?allow_archived=true"), ("filament", ""), ("vendor", "")]:
        for item in call("GET", f"{kind}{query}"):
            call("DELETE", f"{kind}/{item['id']}")


if RESET:
    reset()

vendors = {
    name: call("POST", "vendor", {"name": name, "empty_spool_weight": weight})["id"]
    for name, weight in [("Sunlu", 189), ("eSun", 250), ("Generic", 200)]
}

filaments = [
    ("Sunlu", "PLA Matte Black", "PLA", "1A1A1A", 1.24),
    ("Sunlu", "PLA Silk Gold", "PLA", "D4A72C", 1.24),
    ("eSun", "PETG White", "PETG", "F2F2F2", 1.27),
    ("eSun", "PLA+ Red", "PLA", "C62828", 1.24),
    ("Generic", "TPU Blue", "TPU", "1E5AA8", 1.21),
    ("Generic", "PLA Green", "PLA", "2E7D32", 1.24),
]
filament_ids = {}
for vendor, name, material, color, density in filaments:
    filament_ids[name] = call("POST", "filament", {
        "name": name,
        "vendor_id": vendors[vendor],
        "material": material,
        "color_hex": color,
        "density": density,
        "diameter": 1.75,
        "weight": 1000,
    })["id"]

spools = [
    ("PLA Matte Black", "Slot 1", 120),
    ("PETG White", "Slot 2", 640),
    ("PLA Silk Gold", "Hub 1", 300),
    ("PLA+ Red", "Hub 2", 905),
    ("TPU Blue", "Shelf", 410),
    ("PLA Green", None, 0),
    ("PLA Matte Black", None, 0),
]
for name, location, used in spools:
    body = {"filament_id": filament_ids[name], "used_weight": used}
    if location:
        body["location"] = location
    call("POST", "spool", body)

print(f"{len(spools)} spools, {len(filaments)} filaments, {len(vendors)} vendors")
