# 架構地圖｜目前實際路徑，不是重構提案
基準見 PROJECT_STATE.json。既有 [ARCHITECTURE](docs/ARCHITECTURE.md) 的多 package 規劃仍為目標；現有純 TS 模組大多在 packages/core/src，不能把未建立的 package 當成已實作。
| 區塊 | 實際主要檔案 | 依賴方向/限制 |
|---|---|---|
| 戰鬥底層 | index.ts, damage.ts, events.ts, ailments.ts, world.ts, checkpoint.ts | RNG/固定 tick/傷害/事件；不依賴 UI、DOM、時間或隨機全域 |
| Build | talents.ts, talent-content.ts, prototype-talents.ts, keystones.ts, gems.ts, equipment.ts, build.ts, legendary.ts | 使用底層契約；編譯可信 Build、凍結戰鬥配置 |
| 空間戰鬥/高塔 | arena.ts, tower.ts | 消耗 Build、底層事件；清怪、波次、實體、死亡/樓層權威 |
| 角色與生命週期 | profile.ts, profile-config.ts, experience.ts, survival.ts, profile-transaction.ts | Profile/Survival/Run/Ledger；不可由 UI 注入成長 |
| 掉落/資產 | loot.ts, equipment-drop.ts, socket-drop.ts, additional-rewards.ts, encounter-rewards.ts, pending-rewards.ts, inventory.ts, reward-claim.ts | 可信結算事實→權利→確定性資產；計畫非發放 |
| 交易/歷史 | claim-journal.ts, claim-coverage.ts, claim-rebase.ts, claim-transaction.ts, native-claim.ts, explicit-pickup.ts, first-clear-retention.ts, death-claim.ts, restart-claim.ts, cross-scope-claim.ts, second-retirement.ts, third-scope-claim.ts, retirement-evidence.ts, safe-retreat.ts, combat-extraction.ts, resume-extraction.ts, retirement-continuation.ts, continuation-publication.ts, fourth-combat-start.ts, fourth-combat-publication.ts, fourth-combat-replay.ts, fourth-combat-save.ts, multi-run-assets.ts | schema 17/18 特化、V18.1 通用同遭遇投影，仍非通用持久化權威；歷史來源須驗證 |
| PLAY LAB（另一分支） | apps/web/src/core/adapter.ts, runtime/, main.tsx, build-panel.tsx | pinned TowerRun snapshot/command，Phaser 只呈現；session-only，未接上最新持久化 |
| 工具/驗收 | packages/core/tests, scripts, .github/workflows/core-recovery.yml；PLAY 專用 workflow | 完整測試、純核心與實機 gate 分開，不把候選當正式 |
資料流：玩家命令 → 可信 Build/Run → 核心 tick/事件 → settlement facts → 待領權利 → 原子交易 → 永久帳本/存檔 → readonly snapshot → UI。存檔重載驗證同一權威，不重新發獎。此圖是索引，不是逐 import graph 的形式證明。改邊界前須查實際程式與 [SYSTEM_CONTRACTS](SYSTEM_CONTRACTS.md)；禁止無理由平行權威與複製舊架構。

LOG-0176: multi-run-migration.ts (candidate) depends on fourth-combat-save/publication, multi-run-assets, checkpoint and ProfileAtomicStore. It verifies canonical old history and projects assets, then explicitly migrates to a flat schema 19 anchor. No gameplay command writer or new payout authority; not durable browser storage.

LOG-0179: multi-run-retirement.ts is the internal generic retirement/next-run projection kernel consuming trusted MultiRunProjection and actual local retirement evidence. It does not accept untrusted historical balances or persist any record; caller reachability and atomic publication pending V18.3b.


LOG-0183: multi-run-continuation.ts candidate depends on multi-run-migration, native-claim, multi-run-assets and multi-run-retirement. Reconstructs legacy anchor and resets only after proven terminal; internal detached command bridge, not a second storage or reward authority.


LOG-0184: multi-run-continuation adds detached extraction rebase via existing claim-rebase and claim-transaction, then native activation at exact same-encounter end. No alternate payout or storage authority.


LOG-0187: internal trusted replay channel cursor -> existing retirement evidence/kernel -> next unclaimed native encounter anchor. Ordinary projection still rejects active extraction. No additional payout authority, new persisted schema, public writer or history-cap relaxation. Candidate full CI and independent architecture review pending.


LOG-0189: V18.3b.3 schema20 atomic save candidate. G05 closure verified at exact LOG-0188 (906/906, 491/491). One exact CAS per nonempty batch; ordered ACK replay, exact-byte retry, schema19 read/explicit legacy migration, no caller asset authority. 805 core +10 guard +28 governance +57 web +15 browser =915 expected; full CI pending. G05-001/002/004/006 remain open pending acceptance, G05-003 lifecycle and G05-005 V18.4/V19 deferred. V18.4+ blocked; main/PLAY/constitution unchanged.


LOG-0190: LOG-0189 V18.3b.3 candidate-verified 915/915 and 495/495; V18.3b.4 preparation/pickup/start feature candidate. Optional prepareOnly:true on actual terminal retirement/extraction, explicit legal start, old auto-start history unchanged, schema20 unchanged; existing pickup entitlement/phase rules retained. 808 core +10 guard +28 governance +57 web +15 browser =918 expected; full CI pending. G05-001/002/006 verified at LOG-0189; G05-003 pending public lifecycle test; G05-004 negative/boundary and final-tick kernel coverage verified, public reachable same-tick coverage remains open; G05-005 deferred. V18.4+ blocked; main/PLAY/constitution unchanged.
