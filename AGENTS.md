# Endless Spire — AI development contract

## GOV-01 bootstrap (owner authorized 2026-12-07)
Start every new session with HANDOVER.md, GAME_CONSTITUTION.md and PROJECT_STATE.json at the governance authority ref (initially feature/v0.5-inventory / PR #5); then TASK_REGISTRY and relevant contracts, current plan/log and live refs/CI. Respect current task and role; no V18.2 before GOV-01 accepted. Update PROJECT_STATE atomically with mandatory plan/log/changelog on each adopted-branch push. Run the read-only governance check plus all original gates; review cadence and evidence per ACCEPTANCE_MATRIX. This adds safeguards, does not change gameplay or authorize main/PLAY changes. Other branches may read the governance ref but adoption/merge is separately coordinated. Preserve all rules below.

Read this file, DEVELOPMENT_PLAN.md, latest entries in DEVELOPMENT_LOG.md, docs/DEVELOPMENT_STATE.md, docs/ROADMAP.md and relevant design specs before editing. Respond to the project owner in Traditional Chinese; code identifiers in English.

## Non-negotiable
- Single-player Web ARPG. No mandatory quests, exploration, online account, repeated farming gate, or paid progression.
- Every death returns the character to floor 1; retain committed XP, level, allocated/unspent talent points, inventory, equipped items, gems, currency and highest cleared floor. Do not add floor skipping as a workaround.
- Phaser is presentation/input only. Pure TypeScript core is sole authority for stats, movement/collision, damage, RNG, events, loot, tower and progression. React UI reads snapshots and dispatches validated commands; neither UI nor renderer computes authoritative damage.
- Use strict TypeScript; stable IDs; data-driven content with schema validation. No arbitrary eval or content scripts. Pure core must not import React, Phaser, DOM, IndexedDB or platform globals.
- Seeded RNG, fixed simulation ticks, stable event order and bounded triggers. No Math.random or Date.now inside simulation.
- Never destroy or silently reset existing saves. Versioned migrations; validate imports and preserve backup before replacement. No secrets in source.
- Preserve player agency: no silently changing build, deleting loot, spending resources, or allocating talent points.
- Use original assets or appropriately licensed assets; track provenance. Do not copy POE names, artwork or tree layout.

## Workflow
1. Read specs and current branch; do not overwrite unrelated changes. State assumptions and scope.
2. Keep changes small and on a feature branch. Add tests for rules, seeded regression and save compatibility.
3. Check official Phaser docs for exact installed version; pin dependencies and commit lockfile. Do not mix Phaser 3/4 APIs. Validate browser/mobile smoke before finalizing engine.
4. Run applicable lint/typecheck/unit/build/e2e checks; report commands and actual results, including failures. Never claim unrun tests pass.
5. Follow the mandatory push documentation protocol below; update docs/DEVELOPMENT_STATE.md, CHANGELOG.md and affected specs. Record design changes with rationale; unresolved decisions remain explicitly provisional.
6. Open PR with scope, testing evidence, risks and follow-up. No force push or destructive migration. Do not merge unreviewed major changes unless explicitly authorized.

## Test gates after tooling is established
npm run lint; npm run typecheck; npm run test; npm run build; npm run test:e2e.
These are target script names, not commands that currently exist. Do not invent test output.

## Mandatory push documentation protocol (owner requirement)
- Before every push, including documentation-only, fixes, incomplete work, or failed experiments, append a substantive new entry to root DEVELOPMENT_LOG.md and update root DEVELOPMENT_PLAN.md (revision, date, task IDs/status, actual progress, next task, risks). Both must be in the same pushed range. Never push a code batch and plan to document it later.
- Read the latest plan/log and Git branch/head at every new session; reconcile stale plans with the real repo. Resume the next actionable task; do not reconstruct the roadmap from chat memory or silently restart.
- Log actual changes, decisions, tests/commands/results (including failures and unrun checks), blockers, and reproducible handoff. Preserve historical entries. Use log ID and base SHA; do not try to write the current commit's own SHA into its content.
- Verify both files have substantive changes in the outgoing diff before updating remote refs; with GitHub API use an atomic tree/commit where possible. No bypass without explicit owner approval. No claiming automated enforcement exists until configured and verified.
- V0.1 must implement CI push-range validation and local pre-push check for these two files, documenting installation, limitations and test evidence. CI detects after a remote push; local hooks only enforce where installed. Never promise absolute prevention across all clients.
- If a push cannot include both files, stop and report the blocker. After push, verify remote head and both documents; report links/actual SHA to owner.

## Owner-approved execution order (LOG-0008)
Continue dependency-free pure TypeScript core before installing the browser stack. Core tasks for V0.2–V0.6 may begin as their logical prerequisites are available; keep original milestone acceptance criteria and record incomplete V0.1 tasks. Every core push still runs applicable strict typecheck and Node tests. Do not repeatedly block independent work on npm DNS. Defer Phaser/React/Vite, lockfile, full CI/Vitest/Playwright and browser/device benchmarks until integration; complete these before declaring browser readiness or final release. Dependency-free Git documentation checks (P01-03a) can and should proceed now. Do not reinterpret deferral as cancellation, or claim a version has passed unrun gates.

## Local push guard (LOG-0010)
P01-03a implementation is available: scripts/check-push-docs.mjs and executable .githooks/pre-push. Follow docs/PUSH_GUARD.md; inspect existing hooks before per-clone installation, and run node --test scripts/check-push-docs.test.mjs. Verify existing branch ranges with --range <old-full-sha> <new-full-sha>. For API ref updates, manually perform equivalent net diff/log-prefix/revision/latest-ID/body validation before changing refs; local hooks cannot intercept API updates. No server-side enforcement until P01-03b CI and protection are actually configured. Retain original testing obligations; report unavailable checkout/regressions honestly.

## Owner-approved combat-first design (LOG-0012)
Owner-approved (LOG-0012): killing monsters is the purpose; Build is the means; loot is the feedback; the tower is the challenge. Prioritize fast pack clearing, qualitative skill transformations, visible growth and frontier challenges. Normal monsters provide satisfying mass kills; elites/bosses provide meaningful danger, not merely HP inflation. Reward powerful discovered synergies in this single-player game; bound engine work and prevent infinite loops, data loss and progression exploits without flattening all builds. Maintain original no-skip/death/persistent progression rules.
Every major feature should improve at least one of clear feel, build identity, visible growth or challenge. Do not substitute passing numeric tests for combat feel; distinguish compiled behavior contracts from working arena mechanics. Require at least two qualitative behavior changes per major prototype archetype, tested in packs and later playtested with readable VFX/audio. No promise of fun until player tests.

## Dense-pack performance requirement (LOG-0017)
Owner-confirmed (LOG-0017): dense-pack smoothness is a release requirement. Proposed device-specific targets: 100 enemies at 60 FPS where supported, 300 at desktop 60/mobile 30–60, 500 at 60 on capable hardware; 1,000-projectile stress and 10-minute memory soak remain mandatory planned benchmarks. Measure p95/p99 frame and sim-tick time, long frames, input latency and sustained memory on named real devices, not averages alone. Preserve original 100-enemy mobile p95 <=33ms acceptance floor. These targets are proposals, not measured device support. Prefer reducing cosmetic particles, redundant damage text, screen shake, animation detail and offscreen presentation before reducing gameplay complexity; never silently discard authoritative hits, rewards, enemies or alter simulation time based on frame rate. If still over budget, optimize core or explicitly tune encounter density with owner review.

## Full core regression baseline (LOG-0025)
Owner requested clearing the 52 outstanding early regressions before further feature work. The full current dependency-free suite has been restored and verified: 204 core tests in 13 files, 10 push-guard tests, and strict typecheck of all 14 core TS sources. For subsequent core batches, verify all current source/test files are present and match the intended base, run npm run typecheck, npm run test, and npm run test:push-docs before push; compare the executed count to the expected inventory including any new tests. Do not accumulate omitted early regressions or continue dependent feature work on a failed/incomplete baseline without explicit owner review. Record exact results and blockers. This is a workflow requirement, not CI enforcement or evidence of browser readiness; all original gates remain.

## Owner-approved survival progression (LOG-0032)
Implement SURVIVAL_SYSTEM.md after checkpoint/profile/ledger foundation. Death resets run/streak to 1F and retains committed permanent growth and unlocked mastery; voluntary safe retreat preserves streak, backtracking cannot skip floors, inflate streak or duplicate milestone rewards. No historical death penalty, idle-time rewards or forced farming. Pure core authority, atomic persistence, full regression required.

## Owner-approved progression plan 2.0 (LOG-0033)
Read docs/PROGRESSION_PLAN_V2.md before P04/P05 work. Follow eleven work packages in DEVELOPMENT_PLAN; retain parent task gates. Four logical save components Profile/Survival State/Run/Ledger update atomically. Separate rarity, quantity, item level and eligibility; validate economy in actual simulated resources per minute. Preserve no-skip, combat-first, no mandatory grind and all existing regressions/device gates. Numerical examples remain provisional.

## Verified remote core recovery (LOG-0038)
When local DNS or checkout is unavailable, use the repository's read-only GitHub Actions core-recovery workflow to run all three core gates on the exact baseline and isolated candidate patch before integrating code. Verify actual test counts, exact checkout and all touched blob SHAs from logs, and reject incomplete or failed results; never trust a patch name or green status alone. Preserve source archives in the private repository (7-day retention), not as an alternative source of truth. Remove temporary patch validation when integrated. This is not full release CI, required branch protection or browser readiness; original gates remain.

## GOV-01b.2 policy candidate (LOG-0173)
Run governance policy tests and immutable history/prior run metadata checks on the CORE governance branch. Constitution blob locked; separate owner-approved amendment required. Record role, batchKind and review counters in state. Structured REVIEW evidence is not proof of independence or authorization: verify actual report, exact SHA/CI logs and producer confirmation. Never relax original gates or claim branch protection; GOV-01c remains mandatory.

## LOG-0180 authorized integration routing
INT-01 uses integration/v0.5-core-play until verified fast-forward main; then read main as canonical governance ref and develop from exact accepted main on feature/v0.5-continuation. Do not write original source branches. No feature development while integration/main CI pending. Exact one approved two-parent integration edge is checked in history; ordinary linear role/constitution/cadence guards remain. Retain all gates and both source histories.
