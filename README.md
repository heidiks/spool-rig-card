# spool-rig-card

A Home Assistant dashboard card for [Spoolman](https://github.com/Donkie/Spoolman) users whose 3D printer has no integration: see which spool sits in each slot of the printer and its multi-material unit, load and unload spools with a tap, and log filament usage by slicer grams or by weighing the spool.

It reads and writes Spoolman through the [Spoolman integration for Home Assistant](https://github.com/Disane87/spoolman-homeassistant), so Spoolman never has to be exposed to the browser.

Work in progress. What works today:

- Tap an empty slot to load a spool, or a loaded slot to swap or unload it.
- Log usage in the spool panel, by the grams your slicer reports or by weighing the spool. The empty spool weight comes from Spoolman (spool, filament or vendor) or from `empty_spool_weights` in the card settings; if none is known, the panel asks for it.
- Mark a spool as finished to archive it.
- The "Opened" list shows spools with usage logged that are not in a slot, least remaining first, so you can log usage or finish them without loading them.

Changes show right away and are confirmed when the integration refreshes.

<img src="images/slots-mobile.png" alt="Card on a phone showing two direct slots, a four-slot multi-material hub and the opened spools" width="320"> <img src="images/weigh-mobile.png" alt="Spool panel logging the weight read on a scale, with the empty spool weight from Spoolman" width="320">

## Requirements

- Home Assistant with the [Spoolman integration](https://github.com/Disane87/spoolman-homeassistant) set up.
- Slot names in the card match the `location` of the spools in Spoolman.
- Spools are found by their attributes, so renamed spool sensors still work.

## Installation

Until the card is in the default catalog, add it as a custom repository: in Home Assistant, open HACS (or Settings > Marketplace), choose "Custom repositories", add `https://github.com/heidiks/spool-rig-card` with the type "Dashboard", then download it.

Manual install: download `spool-rig-card.js` from the latest release into `config/www/`, then add `/local/spool-rig-card.js` as a JavaScript module resource in Settings > Dashboards > Resources.

## Configuration

```yaml
type: custom:spool-rig-card
title: My printer
groups:
  - name: Direct
    slots: [Slot 1, Slot 2]
  - name: Multi-material hub
    slots: [Hub 1, Hub 2, Hub 3, Hub 4]
```

| Option | Required | Description |
|---|---|---|
| `title` | no | Card header |
| `source` | no | Where spools come from. `integration` (default) reads the sensors of the Spoolman integration |
| `groups` | yes | Slot groups, each with a `name` and a list of `slots` |
| `groups[].slots` | yes | Slot names, equal to the spool `location` in Spoolman |
| `empty_spool_weights` | no | Empty spool weight by vendor, used when Spoolman has none, for example `[{vendor: Sunlu, grams: 189}]` |

## Development

Requires Node.js 22 and Docker.

```bash
npm install
npm test
npm run build
./dev/setup.sh
```

`dev/setup.sh` starts Home Assistant and Spoolman on `localhost`, installs the Spoolman integration, seeds sample spools and opens a dashboard with the card at `http://localhost:8123/lovelace/spools` (user `dev`, password `spool-rig-card-dev`). The built `dist/` folder is mounted into Home Assistant, so `npm run watch` plus a browser reload picks up changes.

With that environment running, `npm run e2e` builds the card and runs the end-to-end test on a phone-sized browser: it resets the sample spools, then loads, swaps and unloads spools, logs usage by grams and by weight, archives a spool, and checks each change in Spoolman. Run `npx playwright install chromium` once before the first run. `UPDATE_SCREENSHOTS=1 npm run e2e` also refreshes the images in this README.

## License

MIT
