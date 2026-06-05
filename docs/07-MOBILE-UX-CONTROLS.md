# RIFTBORNE — Mobile UX & Controls

> World: **Aethel**, sundered shards of a continent after **the Sundering**.
> Platforms: Android + iOS, **mobile-first**, touch-only, **portrait-locked-landscape**, 60 FPS on mid-tier devices.

This document defines the **touch control scheme**, **gesture map** (aligned to the implemented `GestureService`), **control groups**, **command card**, **minimap**, **HUD layout**, **safe-area/notch handling**, and **accessibility**. Companion docs cover core design (`01`), factions/units (`02`), and heroes (`03`). All UI is built on Unity **UI Toolkit** (UXML/USS) with a runtime `UIDocument` per screen, driven by data from the `EventBus`.

---

## 1. Design Pillars

1. **One-thumb reachability** — every match-critical action sits within a thumb arc from the bottom corners. No core verb requires a second hand.
2. **No precision pixel-hunting** — minimum touch target **44×44 pt** (Apple HIG) / **48×48 dp** (Material). Selection uses generous hit-radii, not exact taps.
3. **Glanceable state** — resources, population, and alerts are readable in <300 ms without zooming.
4. **Thermal/battery aware** — the HUD never animates continuously; idle elements are static, dirty-flagged, and repaint only on `EventBus` change events.
5. **Forgiving input** — destructive orders (attack-ground, delete building) require a confirm or hold; misfires are cheap to undo.

---

## 2. Gesture Map

The gesture vocabulary matches the implemented `Riftborne.Gameplay.Input.GestureService`, which classifies raw `UnityEngine.InputSystem.EnhancedTouch` events into discrete gesture events on the `EventBus`. The router distinguishes **world gestures** (over the play surface) from **UI gestures** (over a HUD element) by an early raycast against the UI `PanelRaycaster`; UI consumes the touch and suppresses world handling.

| Fingers | Gesture | World result | Emitted event / handler |
|---------|---------|--------------|-------------------------|
| 1 | **Tap** | Select unit/building under finger (hit-radius 28 px) | `TapSelectEvent` → `SelectionService.SelectAt` |
| 1 | **Tap** (on terrain, with selection) | Move/attack-move order to point | `IssueOrderEvent` → `CommandDispatcher` |
| 1 | **Drag** (started on terrain, empty) | **Box select** — marquee rectangle | `DragSelectEvent` → `SelectionService.SelectInRect` |
| 1 | **Drag** (started on own unit) | Begin order-preview line (ghost path) | `OrderPreviewEvent` |
| 1 | **Long-press** (≥350 ms) | Open **radial command wheel** at finger | `LongPressEvent` → `RadialCommandController` |
| 1 | **Double-tap** (unit) | Select all on-screen units of same type | `DoubleTapEvent` → `SelectionService.SelectSameType` |
| 1 | **Double-tap** (terrain) | Center camera + ping there | `PingEvent` |
| 2 | **Pan** (two-finger drag) | Scroll the camera (RTS pan) | `CameraPanEvent` → `CameraRig.Pan` |
| 2 | **Pinch** | Zoom camera in/out (clamped) | `CameraZoomEvent` → `CameraRig.Zoom` |
| 2 | **Twist** *(optional, off by default)* | Rotate camera yaw ±45° | `CameraRotateEvent` |

**Disambiguation thresholds** (tunable `ScriptableObject` `GestureConfig`):
- `tapMaxDuration = 200 ms`, `tapMaxTravel = 12 px`.
- `longPressDuration = 350 ms`, `longPressMaxTravel = 14 px`.
- `dragStartThreshold = 16 px` — below this we wait, preventing accidental box-select on a jittery tap.
- `doubleTapWindow = 250 ms`.
- Two-finger gestures lock on first-frame finger count; adding a third finger is ignored (palm-rejection).
- A single-finger drag that began while a second finger was already down is reclassified as two-finger **pan**, never box-select.

**Order resolution (single tap with active selection):** the tap raycasts via `WorldRaycaster`. If it hits an enemy/destructible → **attack**; an own/ally unit → **follow/heal/repair** (context); a resource node with a worker selected → **gather**; otherwise → **move**. Smart-cast: holding an ability button then tapping the world casts at the tap point (release-to-cast).

---

## 3. Control Groups

Control groups let players bind army segments for instant recall — adapted to touch via a persistent, collapsible **group rail** on the left edge (replaces keyboard 1–9).

- **Bind:** select units, then **tap-and-hold an empty rail slot** (≥350 ms) → assigns the current selection. A short flash + slot icon (unit portrait + count badge) confirms.
- **Recall:** single-tap a slot → selects the group. **Double-tap** → selects **and** centers camera on the group's centroid.
- **Append:** drag the current selection's "+" handle onto a slot to add without overwriting.
- **Max 6 slots** (mobile-tuned, fewer than PC's 10) — `ControlGroupService` stores `Dictionary<int, List<UnitId>>`, prunes dead `UnitId`s each tick, and rebroadcasts counts to the rail via `ControlGroupChangedEvent`.
- Empty slots are dimmed and collapse the rail width to keep the play field clear.

---

## 4. Command Card & Ability Buttons

The **command card** is the bottom-right action cluster, contextual to the current selection (driven by the selected unit's `UnitDefinition` / `HeroDefinition`).

- **Layout:** a **3×2 grid** of 64×64 dp buttons. Selecting a building shows production options (train/research/rally); selecting a unit shows orders (Move, Stop, Hold, Attack-Move, Patrol, special).
- **Ability buttons (Hero):** four prominent **80×80 dp** ability buttons sit above the command card — `Q1 Active`, `Q2 Active`, `Passive` (indicator only, non-tappable), `Ultimate`. Each shows:
  - Cooldown **radial sweep** overlay (fill 0→1 over `Ability.cooldown`).
  - Mana cost badge; greyed + red outline when `Hero.Mana < cost`.
  - Level pips (1–3) reflecting `Ability.level` from `HeroProgressionService`.
  - Smart-cast: **tap-arms** the ability (button glows), then **tap-world casts**; tapping the button again cancels. Self/no-target abilities cast instantly on tap.
- **Queue chips:** for producing buildings, the active `ProductionQueue` renders up to 5 chips with progress; tap a chip to cancel-and-refund (per `EconomyService` refund rule).
- All buttons surface a **press → hold-to-tooltip** (250 ms) showing name, cost, cooldown, and effect summary, so new players learn without leaving the match.

---

## 5. Minimap

The minimap is the **bottom-left** anchor, a square `UIDocument` overlay rendered from a top-down `RenderTexture` (`MinimapCamera`, culling-masked to the terrain + a fog layer).

- **Tap-to-move-camera:** single-tap inside the minimap pans the main `CameraRig` to that world position (mapped via `MinimapProjector.ScreenToWorld`). Emits `MinimapTapEvent`.
- **Drag-scrub:** dragging across the minimap continuously repositions the camera (rapid scouting).
- **Order via minimap:** **long-press** the minimap with units selected issues a move/attack-move order to that world point — confirmed by a ripple ping.
- **Blips:** allies (Valebright blue, Ironmaw amber, Hollow violet, Thornweald green), enemies (red), resources (gold/wood dots), objectives (white diamonds), and a **camera viewport rectangle** showing current framing.
- **Alert pings:** "under attack" raises a red pulse + edge arrow toward off-screen threats; tapping the pulse jumps the camera there. Pings are pooled to avoid GC churn.

---

## 6. HUD Layout (Portrait-Locked-Landscape)

The match HUD is anchored to four zones, keeping the **center 70%** of the screen clear for the battlefield. All anchors respect the **safe-area inset** (Section 7).

- **Top bar (status):** resources (Gold, Wood), Food `current/cap`, Mana (hero), game clock, menu/pause.
- **Bottom-left:** minimap + alert stack.
- **Bottom-right:** selection portrait(s) + command card + hero ability bar.
- **Left edge:** collapsible control-group rail.
- **Right edge:** quick-access (idle-worker, town-bell/rally-all, camera-home).

### 6.1 Wireframe — Match HUD

```
┌──────────────────────────────────────────────────────────────┐
│ [☰] ⛁1240  ⛀ 860   🍖 42/60   ✦Mana 70/100      ⏱ 09:32      │  ← top status bar (safe-area top)
├──────────────────────────────────────────────────────────────┤
│ ▢                                                          ▣  │
│ ▢ ← control                                       quick →  ▣  │
│ ▢   group rail                                    actions  ▣  │
│ ▢                                                          ▣  │
│                                                              │
│                     ( B A T T L E F I E L D )                 │
│                                                              │
│ ┌────────────┐                            ┌──Q1─┐┌──Q2─┐     │
│ │            │                            │  ◔  ││  ●  │     │  ← hero ability bar
│ │  MINIMAP   │                            └─────┘└──Ult┘     │
│ │  ▣ blips   │              ┌──────┐  ┌─────────────────┐    │
│ │  ┌─view─┐  │              │PORTR.│  │ ▣ ▣ ▣  command  │    │
│ │  └──────┘  │              │ ⚔ x12│  │ ▣ ▣ ▣   card    │    │
│ └────────────┘              └──────┘  └─────────────────┘    │
└──────────────────────────────────────────────────────────────┘
  (bottom safe-area inset reserved below this line)
```

### 6.2 Wireframe — Main Menu

```
┌──────────────────────────────────────────────────────────────┐
│                                                       [⚙][?]  │
│                                                              │
│              R I F T B O R N E                               │
│              ── shards of Aethel ──                          │
│                                                              │
│        ┌──────────────────────────────┐                      │
│        │           ▶  PLAY            │   ← primary CTA       │
│        └──────────────────────────────┘                      │
│        ┌────────────┐  ┌────────────┐                        │
│        │  CAMPAIGN  │  │  SKIRMISH  │                        │
│        └────────────┘  └────────────┘                        │
│        ┌────────────┐  ┌────────────┐                        │
│        │ MULTIPLAYER│  │ HEROES /   │                        │
│        │ (Fusion)   │  │ COLLECTION │                        │
│        └────────────┘  └────────────┘                        │
│                                                              │
│  v0.1.0          [Faction crest carousel ◀ Valebright ▶]     │
└──────────────────────────────────────────────────────────────┘
```

### 6.3 Wireframe — Hero Panel

```
┌──────────────────────────────────────────────────────────────┐
│ ◀ Back            H E R O   —   Lv 6  (XP ███████░░ 72%)      │
├──────────────────────────────────────────────────────────────┤
│ ┌──────────┐   STR 24  ●●●●●●●○○○                            │
│ │  HERO    │   AGI 18  ●●●●●○○○○○        Mana  70 / 100      │
│ │ PORTRAIT │   INT 31  ●●●●●●●●○○        HP   540 / 540      │
│ └──────────┘   ──────────────────────────────────────       │
│  Abilities:                                                  │
│   ┌──Q1──┐ ┌──Q2──┐ ┌─Pass─┐ ┌─ULT──┐   [ + Skill Point ]   │
│   │ ◔ 12s│ │ ● rdy│ │  ▲   │ │ ◑ 90s│                       │
│   └──────┘ └──────┘ └──────┘ └──────┘                       │
│  Inventory (6 slots):  see Inventory panel ▶                 │
└──────────────────────────────────────────────────────────────┘
```

### 6.4 Wireframe — Inventory (6-slot)

```
┌──────────────────────────────────────────────────────────────┐
│ ◀ Hero            I N V E N T O R Y                          │
├──────────────────────────────────────────────────────────────┤
│   ┌─────┐ ┌─────┐ ┌─────┐      drag item → slot, or          │
│   │ 🜂  │ │ 🛡  │ │  +  │      long-press → use / drop        │
│   │Ember│ │Aegis│ │empty│                                    │
│   └─────┘ └─────┘ └─────┘                                    │
│   ┌─────┐ ┌─────┐ ┌─────┐    Selected: "Ember Sigil"         │
│   │  +  │ │  +  │ │  +  │    +6 STR, on-hit burn 8/s (3s)    │
│   │empty│ │empty│ │empty│    [ USE ] [ DROP ] [ STASH ]      │
│   └─────┘ └─────┘ └─────┘                                    │
│  Gold ⛁ 1240    (tap a shop crate on map to buy)            │
└──────────────────────────────────────────────────────────────┘
```

### 6.5 Wireframe — Settings

```
┌──────────────────────────────────────────────────────────────┐
│ ◀ Back               S E T T I N G S                         │
├──────────────────────────────────────────────────────────────┤
│  GRAPHICS    ◐ Quality   [ Low | Med | High | Auto ]         │
│              ◐ Frame cap  [ 30 | 60 ]   ◐ Battery saver [▢]   │
│  AUDIO       Master  ▮▮▮▮▮▮▯▯▯    SFX ▮▮▮▮▮▯▯   Music ▮▮▮▯▯   │
│  CONTROLS    Edge-pan [▣]  Invert pinch [▢]  Cam rotate [▢]   │
│              Left-handed HUD mirror [▢]                      │
│  ACCESSIBILITY  Colorblind [Off|Deut|Prot|Trit]              │
│              UI scale ▮▮▮▮▯▯  Reduce motion [▣]  Haptics [▣]  │
│              Hold-to-confirm destructive [▣]                 │
│  ACCOUNT     Sign in · Cloud save · Language                 │
└──────────────────────────────────────────────────────────────┘
```

---

## 7. Safe Areas, Notches & Orientation

- **Orientation:** locked landscape (`UnityEngine.Screen.orientation = LandscapeLeft|Right`, auto-rotate between the two). Player can choose preferred side so the notch sits on the non-dominant edge.
- **Safe area:** all root `UIDocument`s read `Screen.safeArea` each `OnRectChanged` and apply insets to a `#safe-area-root` element. The top bar and bottom clusters never enter the notch/home-indicator zone. A `SafeAreaController` (MonoBehaviour) recomputes on rotation and on `Application.onBeforeRender` resolution changes.
- **Gesture exclusion:** the **bottom 24 dp** and **outer 12 dp** strips are treated as system-gesture zones (iOS home-swipe, Android back/edge). World gestures starting there are ignored to avoid conflict; HUD controls are inset clear of them.
- **Notch/cutout:** dynamic-island and punch-hole cutouts use `Screen.cutouts`; the status bar contracts so no resource counter hides behind a cutout.
- **Aspect range:** layouts validated from **16:9 → 21:9** (and 19.5:9 iPhone). Anchored flex layout (UI Toolkit `flex-grow`) absorbs the variance; the battlefield viewport letterboxes nothing — only the HUD reflows.

---

## 8. Accessibility

- **Colorblind modes:** Deuteranopia/Protanopia/Tritanopia palettes swap faction/ally/enemy hues for high-contrast, distinct sets; blips additionally carry **shape** (ally circle, enemy triangle) so color is never the sole signal.
- **UI scale:** 0.8×–1.4× slider scales `rem`-based USS sizing; touch targets clamp to the 44 pt floor at every scale.
- **Reduce motion:** disables non-essential VFX flourishes, camera shake, and HUD bounce; cooldown sweeps switch to a numeric countdown.
- **Haptics:** `Handheld.Vibrate` / Taptic feedback on order-confirm, ability-ready, and under-attack; fully toggleable.
- **Hold-to-confirm:** destructive actions (delete building, abandon match) require a 600 ms hold with a fill ring; prevents fat-finger loss.
- **Left-handed mirror:** swaps minimap and command-card clusters horizontally for left-thumb dominance.
- **Audio cues:** distinct stingers for "resource full", "unit lost", "ability ready", "under attack" — supports low-vision and eyes-off-screen play.
- **Captioning:** campaign dialogue and tutorial prompts are fully captioned with adjustable text size.

---

## 9. Implementation Notes

- All HUD widgets subscribe to typed `EventBus` events (`ResourcesChangedEvent`, `SelectionChangedEvent`, `AbilityStateChangedEvent`, `MinimapAlertEvent`) and repaint only on change — no per-frame polling, protecting frame budget and battery.
- `GestureService` runs in `Update` reading `EnhancedTouch.Touch.activeTouches`, emits classified gesture events, and never directly mutates game state — it dispatches through `CommandDispatcher` for Photon Fusion authority compatibility.
- Pooled UI elements (pings, queue chips, blips) come from `Riftborne.Core` `ObjectPool<T>` to keep GC allocations near zero during combat.
- Wireframes here are the contract for the UXML hierarchy; USS uses design tokens (`--color-faction-*`, `--space-hud-*`, `--target-min`) so themes and accessibility scaling stay centralized.
