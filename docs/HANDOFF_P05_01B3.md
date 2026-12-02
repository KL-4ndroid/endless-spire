# 無盡之塔｜第二階段結案與 P05-01b.3 交接

2026-12-02 · Rev.88 / LOG-0089

Main merge 5210948171861e544ed292171ff0b71bfd9b57c8 (PR #3 merged), Actions 46782448144/job 143123832387 exact head, 476 core + 10 guard = 486/486, strict typecheck, zero fail/cancelled/skipped/todo; equipment acceptance blob 77d74cb24e088a5cc35649481a97bb4ffc41d003 unchanged. New feature/v0.5-rewards starts directly from verified main. Stage b.3a detached additional-rewards-v1 and shared loot fact validator candidate, 10 new tests, expected 486 core + 10 guard = 496. No runtime settlement, ownership, schema or equipment RNG changes. Existing main/feature history preserved. Isolated CI baseline and candidate required; local checkout not run this batch. b.3b actual player/minion/first-clear facts and pre-tick threshold/replay validation remains; b.4/b.5 and original gates retained.

## b.3a 暫定規則
Provisional: independent gem count normal/elite/boss 3/25/100% (one maximum), uniform sorted trusted expandedGems pool filtered by monster level >= definition minLevel; level1 XP0 quality0, compact profile-scoped gem IDs; shard chance 10/50/100%, one normal/elite or two boss, resource craft-shard; gold max(1,floor((floor+2)*rankFactor(1/3/6)*levelEfficiencyPercent/100)). Every first-clear fixed 10*floor gold; 5/10/15/20F shards 1/2/3/4; fixed milestone gems at 1/5/10/15/20F storm-bolt/scatter/chain/venom/summon-wisp. First-clear rewards ignore seed/run/level/tier; no replay clears. Survival rarity applies only to existing equipment weights; no extra gem/shard/gold multiplier, no changes to equipment rates. All numeric choices provisional pending P05-03; no historical entitlement, grant or persistent duplicate prevention; b.4 must consume authoritative same-candidate facts and handle occupied IDs/CAS, P05-01c pickup/overflow.

## 接續順序
先核對新PR head與兩輪CI、三個候選blob及496/496，成功後原樣整合，移除候選及專屬CI步驟並重新驗證。再以實際profile tick產生的player/minion/first-clear事實驗證分配、pre-tick threshold、replay/restart及不重發；不得將fixture當作歷史領取。b.4實際同candidate/CAS、run drops與永久資產，b.5生命週期，P05-01c拾取/滿包/倉庫、P05-01d成長、P05-01e工坊、P05-01f精通、P05-02耐久儲存、P05-03經濟及原實機/release gate均保留。不擅自合併main。
