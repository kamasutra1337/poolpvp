# RIFTBORNE — Performance & Optimization Plan

**Document:** 08-PERFORMANCE
**Scope:** 60 FPS mobile RTS on Aethel. Unity 6 (6000.x), URP, Addressables, Photon Fusion.
**Owner:** Tech / Phase 7 (Mobile optimization).

---

## 1. Target Frame Budget

Frame budget is the master constraint. At 60 FPS the whole frame must fit in **16.6 ms**; we hold a **2 ms safety margin** for thermal headroom and GC spikes, so the working budget is **14.6 ms**.

| Subsystem | CPU budget (ms) | Owner assembly |
|---|---|---|
| Rendering submit (URP) | 4.0 | Riftborne.App |
| Unit movement / steering | 3.0 | Riftborne.Units |
| Pathfinding (amortized) | 2.0 | Riftborne.Units |
| AI think (sliced) | 1.5 | Riftborne.Gameplay |
| Selection / input / gestures | 1.0 | Riftborne.Gameplay |
| Fusion netcode (tick + interp) | 1.5 | Riftborne.Core |
| EventBus + UI | 1.0 | Riftborne.Core |
| Reserve | 0.6 | — |

These per-system budgets are asserted in a `FrameBudgetProfiler` (Phase 7) using `ProfilerRecorder` markers; a CI scene that spawns 200 units logs a violation if any system exceeds budget for >5 frames.

---

## 2. Device Tiers

A `DeviceTierService` (in Riftborne.Core) runs at bootstrap, reads `SystemInfo` (GPU family, RAM, `processorCount`, GLES/Vulkan), and resolves a tier. Tier drives a `QualityProfile` ScriptableObject applied via `QualitySettings.SetQualityLevel` + URP asset swap.

| Tier | Reference devices | Max units on screen | Draw calls | Tris/frame | RAM budget |
|---|---|---|---|---|---|
| **Low** | Snapdragon 6xx, A11, 3 GB | 80 | ≤ 250 | ≤ 350k | 900 MB |
| **Mid** | Snapdragon 7xx, A13, 4 GB | 150 | ≤ 450 | ≤ 700k | 1.4 GB |
| **High** | Snapdragon 8xx, A15+, 6 GB+ | 250 | ≤ 700 | ≤ 1.2M | 2.0 GB |

Population `Food` cap is tuned per tier so the gameplay max unit count never exceeds the rendering budget.

---

## 3. Object Pooling Strategy

All transient GameObjects flow through the central pool in **Riftborne.Core** (`IObjectPool<T>` / `PoolService`). **No runtime `Instantiate`/`Destroy`** in steady state — both trigger GC and main-thread stalls.

Pooled categories and pre-warm counts (per tier × multiplier):

| Pool | Pre-warm (Mid) | Notes |
|---|---|---|
| Unit views | 150 | Keyed by `UnitDefinition.PoolKey` |
| Projectiles (arrow, bolt, blight) | 64 | Faction-specific prefabs |
| Hit/death VFX | 48 | Auto-return via `PooledParticle.OnStopped` |
| Damage/heal floaters | 40 | UI canvas, no per-frame alloc |
| Selection rings / waypoints | 64 | Reused on re-issue |
| Audio one-shots | 24 | Pooled `AudioSource` voices |

Rules:
- Pools are pre-warmed during the loading screen so first combat never allocates.
- Spawning routes through `UnitFactory` → `PoolService.Get(poolKey)`; the factory resets state (HP, owner, faction tint via `MaterialPropertyBlock`).
- Return on death/expiry, never `Destroy`. A leak detector in the editor logs any pooled object alive > expected lifetime.
- Pools are `Addressables`-aware: prefabs are loaded by `AssetReferenceGameObject` and the pool holds the handle so unloading is reference-counted.

---

## 4. Units: GPU Instancing & Rendering

Units are the dominant draw-call source. Three escalating strategies:

1. **SRP Batcher** (always on) — all unit/building materials use URP shaders compatible with the SRP Batcher. This collapses set-pass calls without merging meshes.
2. **GPU Instancing** — unit materials have `Enable GPU Instancing` on. Per-unit color (faction tint, selection state, damage flash) is driven via `MaterialPropertyBlock` so instancing is preserved (per-renderer property override, not per-material).
3. **`Graphics.RenderMeshInstanced`** for crowds — on High tier, the LOD2 (lowest) representation of identical unit types is drawn with a single instanced call per (mesh, material, faction) batch instead of individual renderers. Animation at this LOD uses vertex-shader-baked animation textures (no `Animator` / `SkinnedMeshRenderer`), removing skinning cost for distant troops.

Animation strategy by distance:
- **Near:** full `SkinnedMeshRenderer` + Animator (capped: only selected/closest N units use the full controller).
- **Mid:** GPU skinning, simplified controller, no IK.
- **Far:** baked vertex-animation (VAT), instanced, no Animator.

`AnimationLODController` (Riftborne.Units) reassigns units between these buckets each frame based on camera distance, with hysteresis to avoid popping.

---

## 5. LOD Setup

Every unit and building prefab ships with an `LODGroup`:

| LOD | Screen-relative height | Geometry | Animation |
|---|---|---|---|
| LOD0 | > 50% | Full mesh, ~3–6k tris | Full skinned |
| LOD1 | 20–50% | ~1.5k tris, merged submeshes | GPU skinned |
| LOD2 | 8–20% | ~400 tris | Baked VAT, instanced |
| Culled | < 8% | — | Off |

- Buildings get LOD0/LOD1 + a baked impostor for the far shard view.
- Terrain shards use Unity terrain with `Pixel Error` raised to **8–12** on Low tier (fewer terrain draw calls) and detail-distance clamped.
- `maximumLODLevel` is forced to LOD1 on Low tier to skip the heaviest meshes entirely.

---

## 6. Addressables Content Layout & Memory Budget

Content is grouped for streaming so we never hold all four factions' assets resident at once.

**Group layout:**
- `core_shared` — UI, shaders, common SFX, pooling prefabs. Local, loaded at boot, never unloaded.
- `faction_valebright`, `faction_ironmaw`, `faction_hollowcourt`, `faction_thornweald` — units, buildings, VFX, voice per faction. Loaded only for factions present in the match.
- `campaign_<chapterId>` — per-mission terrain, scripted props, cutscene assets. Loaded on mission enter, released on exit.
- `audio_music` — streamed, compressed (Vorbis), `Load In Background`.

**Loading rules:**
- Bundles built **LZ4** (chunk-based) for fast partial decompression on mobile, not LZMA.
- Match bootstrap loads only the factions in play: a 1v1 loads 2 faction groups + core, not 4.
- All loads are reference-counted via `Addressables.LoadAssetAsync` handles held by the pool/registry; `Addressables.Release` on mission/match teardown.
- Texture import: ASTC 6x6 (color) / 4x4 (UI) on both platforms, mipmaps on for world assets, off for UI; max texture size 1024 for units, 2048 for terrain on High only.
- Audio: streamed music, compressed-in-memory SFX, decompress-on-load only for tiny high-frequency one-shots.

**Memory budget (Mid tier, 1.4 GB app footprint):**

| Category | Budget |
|---|---|
| Textures | 480 MB |
| Meshes + animation | 200 MB |
| Audio (resident) | 120 MB |
| Addressables runtime + bundles | 220 MB |
| Managed heap (steady) | 150 MB |
| Native / engine / Fusion | 230 MB |

A `MemoryWatchdog` polls `Profiler.GetTotalAllocatedMemoryLong` each 2 s and triggers defensive bundle release + texture-quality step-down before the OS memory-pressure callback fires.

---

## 7. Occlusion Culling & Frustum Culling

- **Frustum culling** is automatic; the top-down RTS camera sees a bounded footprint, so we tighten the **far plane** to the playable shard radius and rely on a tuned camera frustum rather than rendering the whole map.
- **Occlusion culling** is baked for campaign maps where shard topology and large buildings create real occluders. For the open-ish top-down view, the win is modest, so on Low tier we **disable runtime occlusion queries** (their CPU cost can exceed the savings) and lean on aggressive distance culling + LOD-culled ranges.
- **Layer-based culling distances** (`Camera.layerCullDistances`): VFX and small props cull far closer than units; ground decals cull closest. This removes a large share of small-object draw calls cheaply.
- Off-screen units still simulate (authority is logical, not view-bound) but their views are pool-returned when culled, decoupling simulation count from render count.

---

## 8. Draw-Call & Batching Targets

| Lever | Target |
|---|---|
| SRP Batcher | On for 100% of world materials |
| Set-pass calls (Mid) | ≤ 90 |
| Draw calls (Mid) | ≤ 450 |
| Unique materials per faction | ≤ 12 |
| Dynamic batching | Off (SRP Batcher + instancing supersede it) |
| Static batching | On for non-moving shard geometry/props |
| Texture atlases | One per faction unit set + one shared UI atlas |
| UI canvases | Split static vs. dynamic; combat floaters on a separate canvas to avoid full-canvas rebuilds |

Material discipline: a shared URP Lit/SimpleLit base, faction differences expressed through atlas regions + `MaterialPropertyBlock`, keeping the SRP Batcher's per-material compatibility intact.

---

## 9. URP Settings for Mobile

Per-tier URP assets (`URP_Low`, `URP_Mid`, `URP_High`) swapped by `DeviceTierService`.

| Setting | Low | Mid | High |
|---|---|---|---|
| Render scale | 0.8 | 0.9 | 1.0 |
| MSAA | Off | 2x | 4x |
| Main-light shadows | Off | Hard, 1 cascade | Hard, 2 cascades |
| Shadow resolution | — | 1024 | 2048 |
| Shadow distance | 25 m | 40 m | 60 m |
| Additional lights | Off (vertex baked) | Per-pixel, max 2 | Per-pixel, max 4 |
| HDR | Off | Off | On |
| Post-processing | None | Bloom (light) | Bloom + vignette + color grading LUT |
| Depth/opaque texture | Off | Off | On (only if a feature needs it) |
| Renderer | Forward | Forward | Forward+ |

Additional mobile rules:
- **Single Renderer Feature** budget — no stacked full-screen passes on Low/Mid.
- Soft shadows, screen-space shadows, and SSAO are **High-only**.
- Bake lighting wherever static; real-time only for the main directional ("the rift glow") light.
- `Application.targetFrameRate = 60`; `QualitySettings.vSyncCount = 0` so we control pacing and can drop to a 30 FPS cap under thermal stress without tearing artifacts.

---

## 10. DOTS / Burst Candidates

We stay GameObject/MonoBehaviour-first for gameplay clarity (Clean Architecture, testable systems) but offload the two genuinely data-parallel hot paths to **Burst-compiled Jobs** working over `NativeArray` snapshots. Full ECS conversion is **out of scope**; targeted Jobs give most of the win without the architectural tax.

1. **Pathfinding & flow fields** — group-move requests build a flow field over the shard grid in an `IJobParallelFor` (Burst). Per-unit path following reads the field instead of running A* each. This collapses N independent A* searches into one shared field for a moved squad — the single biggest CPU saving at high unit counts.
2. **Steering / local avoidance** — boids-style separation, alignment, and obstacle avoidance over all moving units in a Burst `IJobParallelForTransform`, writing desired velocities consumed by NavMeshAgent or a lightweight custom mover.
3. **Spatial queries** — a Burst-built uniform grid / KD-structure rebuilt each tick for "units in radius" (AoE abilities like Hollow Court blight, target acquisition). Replaces `Physics.OverlapSphere` churn.
4. **Projectile integration** — pooled projectiles advanced in a Burst job, with results applied on the main thread.

Each candidate has a non-Burst fallback path (correctness reference) guarded behind a feature flag, and a benchmark scene proving the Burst path is faster before it ships.

---

## 11. Thermal & Battery Considerations

Sustained mobile performance is thermal-bound, not peak-bound. A 5-minute RTS match will throttle if we run the GPU flat-out.

- **Adaptive frame cap:** `ThermalManager` reads `Sustained Performance Mode` / iOS `ProcessInfo.thermalState`. On `Serious`/`Critical` it steps render scale down (0.9→0.8→0.7), then caps to 30 FPS, then disables shadows — recovering before the OS forces a hard throttle.
- **Adaptive Performance package** (Unity) drives these step-downs declaratively where the SoC supports it.
- **Idle throttling:** when the player is on a menu, paused, or fully zoomed-in on static base-building with no combat, cap to 30 FPS to save battery and heat.
- **Avoid wakeups:** no per-frame `Update` polling where an event suffices — the EventBus pushes state changes; AI and economy tick on **sliced schedulers** (e.g., AI groups updated round-robin across frames, not all every frame).
- **Network efficiency:** Fusion tick rate tuned (e.g., 20–30 Hz sim, client interpolation) to limit radio wakeups; batch state and avoid chatty per-unit RPCs.
- **Backgrounding:** on focus loss, drop to the lowest tick, release transient VFX pools, and lower `targetFrameRate` to reduce drain in lobby/spectate states.

---

## 12. Profiling Checklist & Acceptance Budgets

Run on physical reference devices for each tier (not just the editor), in a **200-unit stress scene** and a **real campaign mission**, using Unity Profiler + Memory Profiler + Frame Debugger and platform tools (Android GPU Inspector, Xcode Instruments).

**Per-tier acceptance budgets:**

| Metric | Low | Mid | High |
|---|---|---|---|
| Frame time (avg) | ≤ 16.6 ms | ≤ 16.6 ms | ≤ 16.6 ms |
| Frame time (99th pct) | ≤ 22 ms | ≤ 20 ms | ≤ 18 ms |
| CPU main thread | ≤ 12 ms | ≤ 11 ms | ≤ 10 ms |
| Render thread | ≤ 8 ms | ≤ 7 ms | ≤ 6 ms |
| Draw calls | ≤ 250 | ≤ 450 | ≤ 700 |
| Set-pass calls | ≤ 60 | ≤ 90 | ≤ 130 |
| Tris/frame | ≤ 350k | ≤ 700k | ≤ 1.2M |
| GC alloc/frame (steady) | 0 KB | 0 KB | 0 KB |
| Total memory | ≤ 900 MB | ≤ 1.4 GB | ≤ 2.0 GB |
| Battery drain (10 min match) | ≤ 9% | ≤ 11% | ≤ 13% |
| Peak SoC temp class | ≤ Fair | ≤ Fair | ≤ Serious |

**Checklist (gate before each milestone build):**
- [ ] No runtime `Instantiate`/`Destroy` in steady combat (Profiler GC track flat).
- [ ] Zero per-frame managed allocations in the 200-unit scene.
- [ ] SRP Batcher engaged on 100% of world draws (Frame Debugger confirms).
- [ ] Instancing batches confirmed for crowd units; faction tint via `MaterialPropertyBlock`, not material clones.
- [ ] LODGroups present and transitioning on every unit/building.
- [ ] Addressables: only in-play faction groups resident; handles released on teardown (Memory Profiler diff after match shows no leak).
- [ ] URP tier asset matches resolved `DeviceTierService` tier on each device.
- [ ] Burst jobs compiled (no managed fallback) and faster than reference in the benchmark scene.
- [ ] Thermal step-down verified: forced thermal state triggers render-scale/FPS reduction and recovery.
- [ ] 30-minute soak test holds target FPS without unbounded memory growth or hard throttle.

Performance budgets are treated as **build-blocking**: a milestone build that violates a tier budget on its reference device does not ship until profiled and fixed.
