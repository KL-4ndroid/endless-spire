# P05-01c｜拾取、背包與溢出倉庫 — 正式階段交接
日期：2026-12-02
Rev.113 / LOG-0114；feature/v0.5-rewards；draft PR #4；main 5210948171861e544ed292171ff0b71bfd9b57c8。
最近正式驗收程式基底：96e3578eaa2ee2597e66af187d78f24cc0dd9c48；Actions 46822394289，565 core +10 guard=575/575，strict typecheck，zero fail/cancelled/skipped/todo。
結案文件Commit為本文件所屬HEAD；先核對遠端分支最新SHA及其CI，確認核心與測試blob未變，再開發。不可把此基底SHA當作結案文件commit SHA。
Official Actions 46822394289/job143259079603 exact 96e3578eaa2ee2597e66af187d78f24cc0dd9c48 success: strict typecheck, 565 core +10 guard=575/575, zero fail/cancelled/skipped/todo; exact lifecycle-journal blob 7559537b7fb4c090925d59a573819a479aef2a4f, private archive15576831798. All 79 logged blobs in workflow's selected tracked paths match immutable tree 3f5c848c7f12bad8a5d3bf319536fc0939fe2914 (28 core TS, 44 test files including guard); 103 total tracked blobs, remaining 24 docs/workflow not individually listed in CI. No candidate files. b.5d actual retreat ordinary20/retained1/conflictAttempts1/retryWrites0; competing CAS attempts1/winningReceipts1/losingCandidateReceipts1/revision22; corruption active8/archived6/writes0. PR #4 at tested head 25 commits ahead, 0 behind main, 24 changed files (6 core, 7 tests +1435 lines/zero deletions, 10 docs, 1 workflow adding branch eligibility only). Reviewed six changed reward modules, including V5 decode/activation/commit path (scope and targeted static review, not independent external security audit). b.5a–e staged core acceptance complete; P05-01b DONE only in pure-core staged scope, P05-01 parent stays DOING; no main merge or ready-for-review change. b.5b actual legacy 1–20F 1596 owned kills + independent V5 20F boss/first-clear (not full enabled ascent); b.5c natural90 ticks/91 reloads and continuous V5 lifecycle; b.5d memory CAS not IndexedDB. P05-01c must add explicit ownership/claim coverage, overflow and full enabled ascent before replacing ordinary pending guard. No reactivation, no silent loss, no coordinated historical tamper proof. P05-01d–f, P05-02 durable storage, P05-03 economy and all original device/browser/build/lint/e2e/release gates remain. Local checkout unavailable per LOG-0038. Documentation-only closeout; verify new HEAD CI and unchanged core/test blobs before c implementation. New handoff docs/HANDOFF_P05_01C.md; proposed c.1–c.6 subdivision, decisions remain provisional.

## 1. 既有契約與實際介面
- docs/ITEM_SYSTEM.md：地面未拾取掉落與永久資產分離；清場自動拾取或主動拾取；背包滿載轉入 persistent overflow stash；未拾取普通掉落死亡可失效。不得靜默銷毀已提交資產。
- docs/SAVE_SYSTEM.md：profile/run/ledger 一次原子提交；確認成功後才呈現永久資產；故障停止前推、可重試/匯出；多分頁由鎖或 revision CAS 保護。
- profile.ts blob 27318d75b7e11193455511db6bf4fa5cdf749c6c：PermanentProfile 含 equipment/gems/resources、XP、talents、highest、deathCount/masteryIds；ProfileSave v2|3；RewardLedger = activeKillIds, retiredKills, firstClearIds；Receipt kind 目前 kill|first-clear|death|retreat。不可把擊殺/XP receipt 當作拾取 receipt。
- equipment.ts blob 614c3dafc4c5ab8b4460174c4551d089881ff2db：EquipmentState = items, bag, equipped；EquipmentInventory 要求 item partition 完整、bag capacity、唯一 item/socket gem、合法 slot/level/two-hand。尚無 stash 欄位，不能把 stash item 直接塞入既有 items 卻不分配位置。
- encounter-rewards.ts blob 8a190831d118243402880cdcaf5242a4c87d6cd9：EncounterRewards v1 的 pending 必須精確覆蓋 allowedReceiptIds 減 activation exclusions；exclusions 不代表已拾取，不能用 reinitialize 或擴張 exclusions 隱藏消耗。
- first-clear-retention.ts blob 5d4e0a00d15f6b9ff7a4b4c815e5f7690e908968：active/archive 覆蓋所有啟用後首次突破；legacyThroughFloor 不代表已領取，不得變動以迴避 coverage。
- profile-transaction.ts Journal V5：Profile V3 + pending + retention + death/retreat disposition + last ack；安全前進/回溯/終局重啟目前阻擋普通未拾取。記憶體 CAS 非瀏覽器持久化保證。

## 2. 建議實作拆分（待後續 owner/設計確認；不代表已實作）
| 批次 | 建議範圍 | 必須驗收 |
|---|---|---|
| c.1 | 所有權與庫存分區、倉庫/溢出、容量策略、穩定 item/gem IDs | bag/equipped/stash 互斥且完備；全域 gem 引用唯一；舊存檔無損；full bag 不銷毀；容量上限失敗不寫入 |
| c.2 | 純拾取候選、完整獎勵組消耗、claim 身分及權威來源 | 只從已驗證 pending/retention 讀入；完整 equipment/gem/resource 計入；合法安全整數；重複/越界/陌生 ID 拒絕；不得重擲或重給 XP |
| c.3 | 版本化原子 journal、持久化 claim 覆蓋、CAS/ack | 每個可領 receipt 唯一分區 pending/claimed/合法 historical exclusion；first-clear earned 與 claimed 分開；原子移除待領及寫入所有權；讀取即驗證；舊版顯式一次遷移；重試一致且零重複寫入 |
| c.4 | 真實清場/主動拾取/滿包溢出、死亡撤退與安全轉移 | 在同一交易解決未領普通獎勵，才可替換 staged guard；明確同 tick 事件順序；死亡保留已領與首次突破 entitlement，普通未領依規則失效；自然撤離保持既有優先序 |
| c.5 | 安全倉庫移轉、換裝、插槽及 Build 重編譯 | 戰鬥中不得隱式重編 frozen encounter build；兩手武器與滿包 fail closed；插槽 gem 不遺失、不重複；只有裝備中物品生效 |
| c.6 | 真正 V5 後繼 reward-enabled 1–20F 全流程及重啟 | 不使用歷史 activation/直接編輯 checkpoint/取消 guard 捷徑；逐層實際擊殺→拾取→前進；Boss 與 milestone 一次性；全程資產守恆/重載/故障測試，最終 staged 結案 |

## 3. 需明確設計的決策
- 優先評估以整個 receipt bundle 原子領取，而非部分消耗；保留既有 reward/drop IDs。單項拾取若必要，須有精確逐項 coverage 和不可重播證據。不要在沒有設計驗收前鎖死公開 API。
- stash 物件及其 gems 必須納入全域 ownership collision 檢查；決定擴充 EquipmentState 還是獨立 versioned partition，並維持舊入口相容。容量與超上限策略尚未定案；有限安全上限應拒絕交易且完整保留 pending，不能 silent loss。
- 現有 exact-field validators/legacy receipt union 使新領取欄位與 ack 必須顯式版本化；不要悄悄修改 V5 或既有 exclusion 語意。claim ledger 的長期壓縮必須保留防重與可核對性，避免無界成長。
- 首次突破 retention 領取後仍需保有 earned/claimed 的可驗證證據；不得將 archive 直接刪除後放寬 coverage。
- 區分 explicit pickup 的合法 phase、清場自動拾取與同 tick 死亡/撤離。保留 tower.ts 現有 death > clear > damage > input > completed extraction 優先序；所有 ownership 提交以同一原子 candidate 為準。
- P05-02 負責真正 IndexedDB transaction、migration、backup/import、multi-tab、durability；P05-01c 的 memory CAS 不宣稱達成該關卡。P05-03 平衡與原本裝置/瀏覽器/build/lint/e2e/release gate 保留。

## 4. 驗收帳本（建議）
每次操作核對：
1. 起始已擁有集合 + 本次成功領取集合 = 終止已擁有集合（此階段無分解/交易）；設備移轉僅改位置。
2. 每個新生成普通 receipt = pending 或 claimed 或合法 expiry，互斥；activation exclusions 僅舊歷史；retires 與 ledger 一致。
3. 每個首次突破 receipt = active entitlement 或 archived entitlement 或 claimed（舊 history 單獨區分）；不得重發。
4. 資源依穩定 ID/數量累加，無負值/溢位；已提交 XP/talent/level 不因 claim 增加或死亡倒退。
5. 失敗前後 canonical bytes 一致；lost ack retry 回傳原確認；stale/競爭/異常資料零非法寫入。驗收需使用實際 battle facts 而非只依賴人工 bundle。

## 5. 工作流程
正式 b.5e 階段驗收已通過；結案文件Commit的CI及owner是否要求先合併main需先核對，再開始c.1。先取 AGENTS、DEVELOPMENT_PLAN、DEVELOPMENT_LOG、DEVELOPMENT_STATE、ITEM_SYSTEM、SAVE_SYSTEM、PROGRESSION_PLAN_V2、SURVIVAL_SYSTEM 與正式 handoff。核對最終 immutable head、主分支、PR、CI、所有 touched blobs；純核心優先；每次 push 計畫/日誌同步，CI 完整回歸。不得取消既有 guard 或重新啟用已啟用 journal。無 owner 授權不合併 main。
