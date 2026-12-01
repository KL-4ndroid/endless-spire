# Saves
Single-player, local-first Dexie/IndexedDB. No login/remote DB in V0. Data may be lost if browser storage cleared; provide JSON export/import and backup.
Envelope: schemaVersion, contentVersion, revision, profileId, profile, optional runCheckpoint, rewardLedger. Profile holds level, XP, talents, inventory/stash, equipment, gems, currency, highestClearedFloor, completedMilestones. Run holds seed, currentFloor, tick, RNG states, temporary modifiers, active encounter checkpoint as supported. No derived stats persisted as authoritative.
Save transactions on reward pickup/XP, talent/gear/craft, floor clear, death, checkpoint; atomic profile+run+ledger. Acknowledge commit before presenting durable reward; if storage fails pause progression, show retry/export; never silently pretend saved. Serialize writes per profile; prevent multi-tab concurrent mutation (lock or revision compare). Stable transaction/reward IDs ensure idempotence.
Death transaction retains all committed profile progress, resets run to 1F-ready state. Closing/reloading cannot grant duplicate reward; save checkpoint rules in tower spec. Export versioned plain data; validate schema, size, IDs, finite bounds and references; show summary and confirmation before replacement; preserve previous backup. Migrations sequential, tested old fixtures, never silently delete unknown content. No anti-cheat promises for local saves.

## Encounter checkpoint implementation (LOG-0008)
Core CombatWorld now supports JSON export/restore at committed tick boundaries, schemaVersion 1 and exact encounter/content-version matching against caller-supplied trusted original definitions. Includes resource values, deterministic RNG, event IDs, cooldowns, ailments/ancestry, freeze recovery and scheduler state. Restoration returns a new world or rejects, never overwrites a live world. Maximum serialized text 2,000,000 characters and tick 1,000,000,000. This is an encounter-level format, not the future full profile envelope. No IndexedDB transaction, backup/import UI, profile migrations, tower or reward ledger implemented. No cryptographic authenticity or anti-cheat guarantee. Future storage adapter must preserve original definitions/content version and protect older saves with migration or explicit compatibility error, never silently reset.

## LOG-0032 — survival persistence (approved, pending)
See [SURVIVAL_SYSTEM](SURVIVAL_SYSTEM.md): versioned death statistics/mastery IDs, streak frontier, replay cursor, encounter identity and extraction state, atomically committed with reward ledger; migration and recovery must preserve prior permanent progress.

## LOG-0033 — four logical save components (approved design)
Profile, Survival State, Run and Ledger are distinct lifecycle components under the same versioned atomic envelope. Survival State lives across retreat and resets only on death, stores cycle identity and qualifying frontier/count with tier derived. Run is replaced on retreat/death; profile remains. Store consistent revision and stable encounter/reward IDs; never independently acknowledge persistence of components. Physical IndexedDB table layout TBD. See PROGRESSION_PLAN_V2.md; implementation pending.

## LOG-0034 — tower checkpoint boundary (planned)
P04-02a first restores the in-memory tower wrapper from trusted same-floor compiled Build plus generated content and nested PackArena checkpoint. No derived-build trust from imported text, no claim of durable profile or reward settlement. See TOWER_SYSTEM.md validation matrix. P04-02b/P04-03 later integrate profile and survival state with versioned atomic persistence.

## LOG-0038 — tower checkpoint core available
P04-02a implements a versioned tower wrapper around arena checkpoints; restores into a new TowerRun, with caller-supplied trusted same-floor compiled Build. 9 new tests and full 274/274 regression in GitHub Actions. P04-02b must provide trusted profile-to-build resolution, stable encounter and kill reward IDs, unified revision and atomic candidate transactions; subsequent P05-02 provides IndexedDB and migration/durable retries. Tower checkpoint alone is not a permanent profile or a reward ledger.

## LOG-0039 — profile foundation candidate (not active source)
ProfileSave schema1 contains permanent profile, reserved survival cycle/frontier, TowerRun checkpoint and ledger under one revision. Trusted content supplies tree/catalog/gem definitions/base; existing validators compile a build, never trust imported compiled stats. Active kill IDs derive from actual owner events scoped by profile/run/floor/target; compact retired count on advance/restart; first-clear receipt IDs correlate to permanent record. Pure prepareProfileTransaction returns a candidate and receipts, never mutates the base; caller must atomically compare and store revision before exposing any durable reward. No XP/loot payout, storage, mastery or replay state yet. Full validation per command is a correctness prototype, not performance evidence. Ten candidate tests pending.

## LOG-0040 — profile reference core implemented
Schema1 ProfileSave and prepareProfileTransaction implemented as tested internal module. Core owner kill/first-clear/death receipts, trusted profile-derived Build, candidate revision and detached restore; 10 new tests, full284/284. No user-provided reward events accepted. Candidate is not durable: external atomic compare/store/ack required; active IDs retire to aggregate count; no historical-authenticity guarantee. Full per-command restore/validation is a reference path, not realtime benchmark. P04-02b remains DOING; next transaction acknowledgement/retry and repeat-ascent/terminal checks, later P05-02 IndexedDB.

## LOG-0041 — candidate atomic journal boundary
Independent journal schema1 stores complete ProfileSave and last committed revision/canonical action/receipt IDs atomically under trusted exact-text CAS. Reference MemoryProfileStore is not persistent. A throw may mean pre-write failure or lost acknowledgement; retry exact same revision/action, return historical acknowledgement as already-committed, never regrant. Only most recent acknowledgement retained; stale commands reject, reload current state; caller must pause on error. No automatic rebase or external arbitrary payout. Candidate test gate pending; IndexedDB, migration and cross-tab actual adapter remain P05-02.

## LOG-0042 — atomic journal reference available
ProfileAtomicStore defines trusted synchronous exact-record compareAndSwap; MemoryProfileStore provides the reference. commitProfileAction commits ProfileSave plus last revision/action/receipt acknowledgement together; a same-command latest-revision retry after ack loss returns already-committed and historical IDs, never a fresh grant. Older revisions reject without rebasing; caller must pause and retry original command or reload. Ten new tests cover real kill/clear/death faults, competition, detached values, malformed journal and repeat ascent with distinct kill identities. Full294/294 passed. Actual durable adapter, cross-tab behavior, migrations, XP/loot and realtime performance remain open; no historical authenticity guarantee.

## LOG-0043 — candidate configuration and reward boundary
Preparation-only edits via explicit typed commands; after a floor clear advance before editing, since retained arena uses the prior build. Existing talent and equipment validators plus intrinsic asset conservation; explicit offhand return confirmation when equipping a two-handed weapon. Same-step settlementFacts derived only from real owner kills and first clears, pre-reward context; not an external claim API or persisted acknowledgement, no grant in this batch. Future trusted P05 policy must settle inside the same candidate before CAS and preserve the encounter's frozen build during combat; actual XP/loot rules and durable storage pending. Full reference per-tick validation remains correctness-first; measure before realtime use.

## LOG-0044 — configuration and settlement facts implemented
Preparation-only explicit talent/equipment/socket commands through pure candidate and journal CAS, explicit offhand return confirmation, intrinsic asset conservation; full306/306. Clear then advance before edits because terminal arena is bound to old Build. Same-step facts are derived inside the reference transaction from real owned kill/first-clear events; future P05 trusted rules must consume them within the same atomic candidate, not via external claims or historical acknowledgement. Facts not persisted, no payout in this batch. Active combat build must stay frozen when permanent XP/level changes later. Reference 120 idle-tick diagnostic: direct p95 0.122ms vs prepare transaction p95 3.944ms, equal snapshots, 13105 checkpoint chars/18755 profile chars. Not full CAS/storage or FPS; avoid per-tick full revalidation/serialization in real-time path. Trusted live simulation, atomic settlement/checkpoint boundaries, pause on failure, deterministic replay, no dropped events, and real browser/large-pack/device tests remain mandatory. Journal/profile schema unchanged; next P04-03 explicit compatible version evolution.

## LOG-0045 — candidate v2 survival migration
Profile/journal v2 retains four components and last acknowledgement, with explicit v1 migration from verified current ascent (not permanent record); zero on defeated. Pure conversion, original input not overwritten; durable backup/import still P05-02. Tower checkpoint shape unchanged. Safe retreat atomically changes run identity and retires active kill IDs, with one historical retreat receipt. Pending full regression.

## LOG-0046 — survival schema v2 implemented
Profile/journal v2 with validated v1 conversion (reserved frontier zero, derive only current ascent, zero on defeated), preserving revision, assets, run, ledger and latest acknowledgement. Safe retreat atomically retires active kills, creates new run at 1F and one old-run receipt; CAS fault/retry verified. 318/318 regression. Pure conversion/reference store only, actual durable migration/backup and cross-tab persistence remain P05-02. Tower checkpoint shape unchanged; extraction/replay need explicit version evolution.

## LOG-0047 — candidate extraction checkpoint
Tower v2 stores extractionStartedTick; v1 accepted with null, phase/tick bounds validated. Outer profile/journal v2 unchanged shape, expanded action/receipt validation. Successful final tick retires old encounter including real owned kills with old-run IDs; acknowledgement scope checks prior run/generated enemy/floor, not historical authenticity. No wall-clock progress or actual persistent migration yet.

## LOG-0049 — extraction checkpoint implemented
Tower v2 nullable extractionStartedTick with v1 null conversion; validated phase, tick and counter bounds, no wall-clock progress. Outer profile/journal v2 unchanged shape, new begin/cancel and step-retreat acknowledgement. Completion retires old arena and all owned kills, including final-tick kills, with old-run generated floor scope validation. Actual CAS fault/retry and latest acknowledgement verified, 331/331. No historical authenticity guarantee or durable browser persistence; replay next.

## LOG-0050 — candidate tower v3
Tower v3 adds ascentCleared/replay/replaySerial, restores v1/v2 as nonreplay with inferred ascent, preserves old encounter identity and v2 channel. Outer profile/journal v2 unchanged; replay kill IDs add /replay-N/, settlement facts include serial/seed/replay, CAS backtrack and final-tick replay kill validation. No actual reward grants or durable storage yet.

## LOG-0051 — tower v3 replay implemented
Current-ascent frontier/replay cursor/serial, deterministic replay seed, legacy normal identities and v1/v2 conversion. Profile/journal v2 shape unchanged, replay kill IDs and settlement facts include encounter scope. Full343/343; actual durability/migration backup and economic payout remain P05. Add cross-test for final replay tick kill acknowledgement before lifecycle acceptance.

## LOG-0054 — candidate growth boundary
Pure XP policy and frozen level/earned input helper only. No profile/journal schema change or actual payout yet. Next store verified encounter growth inputs with checkpoint, recompile from trusted content and preserve active build across permanent level/point increases; apply XP within same candidate and CAS, not from historical ack. Future in-combat gem growth requires extending frozen inputs. Legacy arbitrary growth counters must not be silently discarded.

## LOG-0055 — growth policy verified
358/358. No active profile payout yet; frozen encounter state and actual atomic reward transaction next.

## LOG-0056 — candidate v3 growth persistence boundary
Enabled profile/journal v3 stores rule identity and frozen encounter level/earned/base mode, null in preparation. Recompile trusted frozen Build; v1/v2 conversion preserves legal growth and old arena through legacy base mode, no historical kill grant, no silent truncation of incompatible legacy XP. CAS commits XP/profile/ledger/checkpoint together, historical acknowledgement is not new payout. Legacy mode remains v2 without trusted enablement; durable backup and migration policy still P05-02. Pending CI.

## LOG-0057 — actual XP v3 boundary verified
XP, ledger and checkpoint commit together; latest acknowledgement is historical, not a new grant. Frozen encounter growth preserves active/terminal Build. Explicit trusted rule selection, legal legacy conversion and fail-closed incompatible legacy XP. Full368/368; durable storage, backup and lossless handling of out-of-range legacy XP remain open.

## LOG-0059 — XP cross-lifecycle accepted
374/374 verified; same-candidate XP including final extraction tick and owned summons, cap/frozen build and legacy acknowledgement. No new runtime/schema changes in this closeout. P05-01b must separate generated drops from owned assets and commit deterministic reward identity with run/ledger; P05-01c pickup/overflow integration and P05-02 durable storage remain open.
