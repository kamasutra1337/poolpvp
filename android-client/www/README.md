# Riftborne — 3D prototype

Real-time **3D** RTS slice (Three.js + WebGL). This is the start of the move from the
single-file Canvas2D prototype toward a Warcraft-3-style 3D game with proper terrain,
lighting, shadows, 3D buildings/units, and an RTS camera.

## Run

ES modules don't load from `file://`, so serve the folder over http:

```bash
cd 3d-prototype
python3 -m http.server 8754
# then open http://localhost:8754/
```

…or just **double-click `run.command`** (macOS) — it starts the server and opens the browser.

## Controls

- **W A S D** / arrow keys / screen edges — pan the camera
- **Q / E** — rotate the camera (real 3D — orbit the battlefield)
- **mouse wheel** — zoom
- **Left-click / left-drag** — select units (box-select)
- **Right-click** — move the selected units
- **H** — hide/show the command panel

## What's in this slice

- 3D rolling-hill terrain with vertex-coloured grass and water
- Directional sun + soft shadows, hemisphere fill light, sky fog
- Stone + blue-roof kingdom buildings: keep, towers, barracks, arcane spire (glowing crystal)
- Stylised 3D units (worker / soldier / knight / mage), faction-coloured, with gold trim
- RTS camera rig, raycast selection & movement, selection rings, move-order ping
- Clean HUD: top resource bar, minimap, collapsible command panel

## What's next (roadmap toward the WC3 look)

1. Swap stylised primitive meshes for proper **GLTF models** (bought / commissioned / AI-generated)
   — this is what closes the gap to the reference renders.
2. Port the proven game systems from the 2D prototype (economy, combat, abilities, AI, tech tree).
3. Animations (skeletal), unit/building selection polish, particles, post-processing (bloom/SSAO).
4. Asset pipeline + build step (Vite) once it outgrows the no-build single page.

The Three.js library is vendored locally in `lib/three.module.js` (no internet needed at runtime).
