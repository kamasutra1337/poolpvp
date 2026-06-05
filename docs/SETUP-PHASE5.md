# Scene Setup — Phase 5 (Campaign & Missions)

Builds on Phases 1–4. Turns a skirmish scene into a scripted PvE mission with objectives,
lose conditions, scripted waves/dialogue, win/lose resolution, and saved progress.

## 1. ScriptableObjects

Create via `Assets → Create → Riftborne/Campaign → …`:

- **Dialogue** (optional, for scripted beats): add `lines` — each `speaker` + `text` +
  `autoAdvanceSeconds` (0 = wait for tap).
- **Mission**:
  - `missionId`, `title`, `briefing`, `missionType` (scoring/UI hint).
  - Start state: `startGold/Wood/FoodCap` (topped up onto the player at start — does not reset
    the Food cap from pre-placed buildings).
  - **objectives[]** — set `kind` + the fields it uses:
    - `Survive` → `durationSeconds`
    - `CollectGold` → `goldAmount`
    - `ReachLocation` → `location`, `radius`, `heroOnly` (escort)
    - `DestroyAllEnemies` → `targetOwnerId` (1 = enemy)
    - mark `optional` for bonus objectives.
  - **loseConditions[]** — `PlayerEliminated`, `HeroDied`, or `TimeLimit` (`timeLimitSeconds`).
  - **triggers[]** — `condition` (`OnStart` / `OnTimer timeSeconds` / `OnObjectiveComplete objectiveIndex`)
    → `action`:
    - `SpawnWave` → `spawnUnit`, `spawnCount`, `spawnPosition`, `spawnOwnerId` (1 = raiders, 0 = reinforcements)
    - `ShowDialogue` → `dialogue`
    - `GrantResources` → `grantGold`, `grantWood`
    - `EndMissionVictory` / `EndMissionDefeat`
  - `parTimeSeconds` (3-star scoring), `rewardUnlock`.
- **Campaign** (optional): ordered `missions[]`.

## 2. Wire the mission scene

Start from a working skirmish scene (player base + units, enemies and/or an `AiBootstrapper`,
resource nodes). Then add three objects (each auto-injected by the bootstrap):

1. **`MissionRunner`** — on an empty `Mission` GameObject. Assign its `mission`. It starts in
   `Start()` (after the bootstrap's full injection pass), so the HUD/dialogue are wired first.
2. **`MissionHud`** — anywhere; shows the objective tracker, timer, and the win/lose banner.
3. **`DialoguePresenter`** — anywhere; shows dialogue beats (tap to advance).

## 3. Example mission (build → defend)

- objectives: `[CollectGold 400 (bonus)]`, `[Survive 180]` (primary).
- loseConditions: `[PlayerEliminated]`.
- triggers:
  - `OnStart` → `ShowDialogue` (briefing).
  - `OnTimer 30` → `SpawnWave` raider ×4 at the east anchor (owner 1).
  - `OnTimer 90` → `SpawnWave` raider ×6 (owner 1) + `OnTimer 95 ShowDialogue` ("hold!").
  - `OnObjectiveComplete 1` (the Survive objective) is implicit win; or `OnTimer 175 → GrantResources`.
- Win when the primary `Survive` completes; lose if the base is wiped.

## 4. Verify (acceptance criteria)

- [ ] Objectives appear in the HUD at start and tick to complete; the timer runs.
- [ ] Scripted waves/dialogue fire on their triggers (each once).
- [ ] Win when all primary objectives complete; lose on a lose condition; banner shows stars/time.
- [ ] Progress persists: after a win, restart Play — `CampaignProgressService` reports the mission complete.

## Notes / refinements (documented next steps)

- **Cutscenes** use IMGUI dialogue for the slice; Timeline (`PlayableDirector`) + a `DialogueTrack`,
  letterbox, camera shots, and a Skip-safe fast-forward are the next step.
- **Addressable scene loading** + a mission-select shard map + briefing/debrief flow controller are deferred.
- **Mid-mission snapshot save** (resume on app suspend: units/hero/timers/fired-triggers + RNG seed) is
  deferred; the slice persists campaign meta-progress only (completion, stars, best time).
- **Localization** (LocalizedString tables) — the slice uses literal strings.
- **Marker registry** (named anchors) — triggers use raw `Vector3` spawn positions for now.
- Objective evaluation is low-cadence polling (0.25 s); the fully event-driven `ObjectiveTracker`
  (subscribe per condition) is a refinement.

## Authoring gotchas

- **Lose is checked before win.** Don't pair a `Survive N` objective with a `TimeLimit N` lose
  condition at the same duration — they resolve on the same tick and the mission always loses.
  Set any `TimeLimit` strictly greater than every `Survive` duration.
- **`CollectGold` is a threshold, not a delta** ("reach X gold reserve"). If `goldAmount <=` the
  mission's `startGold`, it completes on the first tick. Set `goldAmount` above `startGold`.
- A **Failed required objective** now ends the mission in defeat automatically.
