# Scene Setup — Phase 1

This wires the implemented systems into a playable test scene where you can
select units (tap / drag-box), pan and pinch-zoom the camera, and issue move orders.

## 0. Project prerequisites

1. **Unity 6** (6000.x) with the **URP** template (or add URP via Package Manager).
2. Let Unity resolve packages from `Packages/manifest.json` (URP, AI Navigation,
   Input System, Addressables, Cinemachine, Burst, Mathematics).
3. **Edit → Project Settings → Player → Active Input Handling → `Both`**
   *(Phase 1 input uses the legacy Input API, isolated in `TouchInputService`.)*
4. **Edit → Project Settings → Tags and Layers** — add two layers:
   - `Ground`
   - `Selectable`

## 1. Ground

1. `GameObject → 3D Object → Plane`, name it **Ground**, scale `(12, 1, 12)`.
2. Set its **Layer = Ground**.
3. It already has a `MeshCollider` — good (raycasts need a collider).

## 2. Camera rig

```
CameraRig            (empty GameObject at origin)  ← RtsCameraController
└── Main Camera      (child, the actual Camera)
```

1. Create empty **CameraRig** at `(0,0,0)`.
2. Drag the **Main Camera** to be a child of CameraRig.
3. Add **`RtsCameraController`** to **CameraRig**.
4. Create a **CameraSettings** asset: `Assets → Create → Riftborne → Camera Settings`.
   Assign it to the controller's `Settings` field.
5. On the controller: leave `Pivot` empty (defaults to the rig) and set
   `Target Camera` = the child Main Camera (or leave empty to auto-find).
6. Tag the child camera **MainCamera** so `Camera.main` resolves.

## 3. A test unit prefab

1. `GameObject → 3D Object → Capsule`, name it **Soldier**.
2. Set **Layer = Selectable** (its `CapsuleCollider` is the pick target).
3. Add **one** movement component:
   - `SteeringUnitMovement` — works immediately, **no NavMesh needed** (recommended first), **or**
   - `NavMeshUnitMovement` — needs a baked NavMesh (`Window → AI → Navigation`, then Bake).
4. Add **`Unit`**.
   - Create a **UnitDefinition**: `Assets → Create → Riftborne → Unit Definition`,
     set `moveSpeed`, stats, etc. Assign it to the Unit's `Definition`.
   - Set `Owner Id = 0` (the local player → box-selectable).
   - *(Optional)* add a child quad/decal under the capsule and assign it to
     `Selection Indicator` to get a visible selection ring.
5. Drag **Soldier** into `Assets/Prefabs/` to make it a prefab, then place a few
   copies in the scene.

## 4. Bootstrap

1. Create an empty GameObject named **Bootstrap**.
2. Add **`GameBootstrap`**. Assign `World Camera` = the child Main Camera
   (or leave empty → uses `Camera.main`).

That's it — `GameBootstrap` builds the DI container on Awake and injects every
`IInjectable` in the scene (camera controller, interaction controller, units…).

## 5. Interaction + selection box

1. On the **Bootstrap** object (or any scene object), add:
   - **`WorldInteractionController`** — routes taps/drags to selection & commands.
   - **`SelectionBoxView`** — draws the drag rectangle.

## 6. Press Play

| Input (editor) | Input (device) | Result |
|----------------|----------------|--------|
| Left-click a unit | Tap a unit | Select it |
| Left-drag on ground | One-finger drag | Box-select your units |
| Click ground (units selected) | Tap ground | Move order (formation) |
| Click empty ground (none selected) | Tap ground | Clear selection |
| Mouse to screen edge | — | Edge-pan camera |
| — | Two-finger drag | Pan camera |
| — | Two-finger pinch | Zoom camera |

> Mouse pan/zoom in the editor: the gesture system is touch-first (pan/zoom are
> two-finger). For desktop testing use **edge-pan** for movement; use the
> **Device Simulator** (`Window → General → Device Simulator`) with touch to
> exercise two-finger pan/pinch.

## Troubleshooting

- **Tap selects nothing** → unit collider not on `Selectable`, or layer names misspelled.
- **Move order does nothing** → ground not on `Ground` layer, or no movement component on the unit.
- **`No registration for ...`** → a service is resolved before it's registered; check `GameInstaller`.
- **Camera doesn't move** → `CameraSettings` not assigned, or `Camera.main` missing (tag the camera MainCamera).
