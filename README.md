# RIFTBORNE — Mobile RTS (Unity 6)

An original real-time strategy game for **Android & iOS**, inspired by the classic
hero-RTS genre but with its own world (**Aethel**), factions, units, and lore — legally
distinct from any existing franchise.

> **Status:** Phase 1 (Core RTS Framework) implemented. Phases 2–7 are specced in `docs/`.

---

## ▶️ Quick start — the ACTIVE game (STRATEGY-ONLINE, web, no build step)

The game under active development is **`3d-prototype/`** — a Three.js 3D RTS that runs
straight in a browser (vanilla ES modules, THREE vendored in `lib/`, **no build, no npm install** for the game itself):

```bash
git clone <this-repo-url>
cd riftborne/3d-prototype
python3 -m http.server 8000          # any static server works (or: npx serve .)
# then open  http://localhost:8000/index.html  in Chrome
```

Debug shortcuts: `?hero=warden` skips the menu, `?showcase=orc|elf|human` lines up every unit,
`?test=300` runs the headless self-test (writes results to the page title).

**Optional — online / accounts server** (Node + WebSocket):

```bash
cd 3d-prototype/server && npm install && npm start     # http + ws on :8090
```

**Optional — Android APK** (Capacitor + Android Studio / JDK 17):

```bash
cd android-client && npx cap copy android
cd android && ./gradlew assembleDebug                  # → app/build/outputs/apk/debug/app-debug.apk
```

Live build: https://strategy-online-production.up.railway.app/game/

> The Unity project documented below (`Assets/`, `Riftborne.*` assemblies) is the earlier
> mobile-RTS codebase. The actively-developed game is the `3d-prototype/` web build above.

---

## Tech stack

- **Unity 6** (6000.x) · **C#** · **URP** (mobile-first)
- Lightweight **Dependency Injection** + **Clean Architecture** + **SOLID**
- **ScriptableObject**-driven data · **Addressables**-ready
- **Object pooling**, NavMesh movement
- **Photon Fusion** for authoritative multiplayer *(Phase 6)*

## Assembly layout (dependency direction)

```
Riftborne.App      ──►  Riftborne.Gameplay  ──►  Riftborne.Core
   (bootstrap)     └─►  Riftborne.Units     ──►  Riftborne.Core
```

`Core` has no game dependencies (DI, EventBus, pooling, contracts, UnitRegistry).
`Gameplay` and `Units` depend only on `Core`'s contracts — never on each other.
`App` is the composition root that wires everything together.

## What Phase 1 ships

| System | Files |
|--------|-------|
| DI container + lifecycle | `Core/DI/*`, `Core/Lifecycle/*` |
| Event bus + signals | `Core/Events/*` |
| Object pool | `Core/Pooling/*` |
| Contracts (selectable, movement, input, command) | `Core/Contracts/*` |
| Unit registry | `Core/Units/UnitRegistry.cs` |
| Touch input + gesture recognition | `Gameplay/Input/*` |
| RTS camera (pan / pinch-zoom / edge-pan) | `Gameplay/Camera/*` |
| Selection (tap + drag-box) | `Gameplay/Selection/*` |
| Move command (with formation) | `Gameplay/Commands/*` |
| Screen→world raycasting + interaction | `Gameplay/World/*` |
| Unit data, runtime stats, movement, factory | `Units/*` |
| Composition root + installer | `App/*` |

## Getting started

See **`docs/SETUP.md`** for the exact scene-wiring steps. Quick version:

1. Open the folder as a project in **Unity 6** (URP). Let it resolve packages.
2. Player Settings → **Active Input Handling = Both**.
3. Create layers **`Ground`** and **`Selectable`**.
4. Build the bootstrap scene per `docs/SETUP.md` (GameBootstrap, camera rig, ground
   plane, a test unit prefab) and press Play.

## Design blueprint

The full design + technical spec for all 7 phases lives in `docs/`:

| Doc | Topic |
|-----|-------|
| `00-IP-BIBLE.md` | World, lore, 4 factions (original IP) |
| `01-GAME-DESIGN.md` | Core loop, economy, victory, pacing |
| `02-FACTIONS-AND-UNITS.md` | Full unit rosters + damage/armor matrix |
| `03-HEROES-ABILITIES-ITEMS.md` | Heroes, abilities, items, inventory |
| `04-AI-DESIGN.md` | RTS AI architecture + difficulty |
| `05-CAMPAIGN.md` | Missions, triggers, cutscenes, saves |
| `06-MULTIPLAYER-NETCODE.md` | Photon Fusion authoritative design |
| `07-MOBILE-UX-CONTROLS.md` | Touch controls, HUD, wireframes |
| `08-PERFORMANCE.md` | 60-FPS mobile optimization plan |
| `09-ARCHITECTURE.md` | Layers, DI, data flow, file map |
| `10-ROADMAP.md` | Phase-by-phase build plan |

## Legal note

All names, lore, factions, units, and art direction are original to this project.
Game *mechanics and formulas* (e.g. diminishing-returns armor) are not copyrightable;
*expression* (names, story, assets) is — and is original here. Do not import or
reference assets, names, or lore from existing commercial games.
