# JARVIS Cortex

Full-screen workspace-graph visualizer for JARVIS OS: scans the GEEKOM
workspace (`scan.js`), serves an interactive rings/orbit canvas
(`public/`, `server.js` on `127.0.0.1:5210`), embedded as an iframe in the
JARVIS dashboard ("Open Cortex"). `brain.js` is the fast store/recall CLI
for the file-based memory.

## Setup

Before running the server, copy all template configuration files in `config/` to `.json` format:

```bash
# On Windows (PowerShell)
Get-ChildItem config/*.example | ForEach-Object { Copy-Item $_.FullName $_.FullName.Replace(".example", "") }

# On Linux/macOS
cp config/workspace.json.example config/workspace.json
cp config/departments.json.example config/departments.json
cp config/apps.json.example config/apps.json
cp config/routines.json.example config/routines.json
cp config/access-overrides.json.example config/access-overrides.json
cp config/agents.json.example config/agents.json
cp config/tweaks.json.example config/tweaks.json
```

Then, customize `config/workspace.json` and `config/departments.json` with the folder structure and rules of your own PC.

## Run

```bash
node server.js          # http://127.0.0.1:5210
```

Prod: systemd user service `jarvis-cortex.service`.

## Layout

- `server.js` — Node server: static files + API (`/api/graph|expand|search|file|open|rescan`)
- `scan.js` — workspace walker/classifier
- `public/` — canvas engine (`_core.js`), theme (`_core.css`), icons, flows
- `config/*.json` — departments, apps, routines, workspace root, access overrides
- `brain.js` — memory store CLI (`node brain.js store "fact" --type project --name slug`)

## Attribution

The visual engine is a derivative of the "Second Brain" visualizer by
Jay E / RoboNuggets, CC BY 4.0 — see `NOTICE` and `LICENSE`.
