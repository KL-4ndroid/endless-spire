# Endless Spire — AI development contract

Read this file, docs/DEVELOPMENT_STATE.md, docs/ROADMAP.md and relevant design specs before editing. Respond to the project owner in Traditional Chinese; code identifiers in English.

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
5. Update docs/DEVELOPMENT_STATE.md, CHANGELOG.md and affected specs. Record design changes with rationale; unresolved decisions remain explicitly provisional.
6. Open PR with scope, testing evidence, risks and follow-up. No force push or destructive migration. Do not merge unreviewed major changes unless explicitly authorized.

## Test gates after tooling is established
npm run lint; npm run typecheck; npm run test; npm run build; npm run test:e2e.
These are target script names, not commands that currently exist. Do not invent test output.
