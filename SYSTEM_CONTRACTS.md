# 系統契約索引 1.0
權威細節留在原規格及程式；下列是必守責任、信任邊界與整合 gate。GOV 不改 API 或存檔格式。
| 契約 | 輸入 → 輸出 / 權威 | 必守條件 / 原規格 |
|---|---|---|
| C01 Build | 可信內容、角色預算、裝備/技能石 → compiled Build | 安全階段合法配置、唯一 ID/插槽/連線、能力檢查；[Talent](docs/TALENT_SYSTEM.md)、[Skill](docs/SKILL_SYSTEM.md)、[Item](docs/ITEM_SYSTEM.md) |
| C02 Combat | compiled Build、seed、tick、合法命令 → 事件/快照 | 30Hz、確定性、傷害及觸發去重、上限；[Combat](docs/COMBAT_RULES.md) |
| C03 Tower | 可信戰鬥結果、樓層命令 → run phase | 真實清場、不跳層、死回 1F；[Tower](docs/TOWER_SYSTEM.md) |
| C04 Growth | settlement fact、可信前狀態 → XP/等級/天賦與生存狀態 | 不重複、無閒置進度，生存與永久分離；[Survival](docs/SURVIVAL_SYSTEM.md)、[Progression](docs/PROGRESSION_PLAN_V2.md) |
| C05 Loot | 已驗證事實、seed、規則 → 待領 bundle | 資格、稀有度、量與 ilvl 分開；未領/已領/過期/里程碑互斥；[Item](docs/ITEM_SYSTEM.md) |
| C06 Ownership | 可信歷史與有序領取 → inventory/resources/claims | 不接受任意 caller 餘額；滿包保護、領取一次、守恆，V18.1 只證明同遭遇資產投影，呼叫者須證明可達性；[Save](docs/SAVE_SYSTEM.md) |
| C07 Persistence | 版本化 bytes、revision、合法命令 → 一次 CAS/ack 或拒絕 | 失敗保留原資料、重試不重複，原始備份、遷移不靜默重設；memory CAS 不是 IndexedDB，原 gate 不變 |
| C08 Presentation | readonly snapshot/事件 → 畫面；玩家輸入 → 合法命令 | UI/Phaser 不另算傷害/獎勵、不丟 tick；PLAY 現用舊 pinned core，升級需明確驗證；[UI](docs/UI_UX.md) |
| C09 Balance | 同核心/內容版本/seed/策略 → 指標 | 不用 DPS 或通過率代替遊戲樂趣；[Balance](docs/BALANCE_RULES.md) |
跨契約改動：先列相依、版本/遷移影響、舊呼叫者相容性及測試；由對應角色與 REVIEW LAB 審查。只讀分析不需要修改權；超出已授權範圍需製作人裁決。候選不得自行接入正式寫入或 PLAY。

LOG-0176 C06/C07 candidate: validateLegacyHistory accepts only canonical schema 17/18 bytes; migration reconstructs validated replay and independently compares generic ownership projection. Schema 19 flat fields (schemaVersion, legacySchema, source, request, commands) recover exact original canonical legacy bytes; no caller balances. Explicit whole-record CAS/retry only; separate real backup and IndexedDB gates remain; no new runtime writer or relaxed replay bounds.

LOG-0179 C06/C07: generic retirement projection consumes trusted reachable prior only, verifies local actual terminal proof and rights, derives restart/start through existing core and retains global ownership. No direct native snapshot authorization or external CAS; V18.3b must bind validated history and exact atomic writer before gameplay activation.


LOG-0183 C06/C07: detached continuation from canonical schema19 reuses native command authority and encounter projection; explicit terminal command delegates to V18.3a kernel. No external publication, no persisted schema change, no extraction/floor change; bounded replay and exact migration proof retained. Actual terminal and writer acceptance still pending.


LOG-0184 C06/C07: bounded same-encounter channel sequence reuses actual V5/V6 rebase and existing V7 activation, global projection/rights parity; nested actions count against original replay bound. Terminal channel, persisted intermediate state and public writer not enabled.


LOG-0187 C06/C07: bounded extraction command optionally carries explicit restartSeed only on actual lethal terminal tick; terminal only at final tick, derive from rebuilt validated pre-tick V6/native cursor, re-execute retirement proof and compare lifecycle, preserve global/local claims and receipts. Terminal reset of encounter anchor only; ordinary interrupted channel unchanged. No persistence publication or new trusted caller inputs; full CI and review required.


LOG-0189: V18.3b.3 schema20 atomic save candidate. G05 closure verified at exact LOG-0188 (906/906, 491/491). One exact CAS per nonempty batch; ordered ACK replay, exact-byte retry, schema19 read/explicit legacy migration, no caller asset authority. 805 core +10 guard +28 governance +57 web +15 browser =915 expected; full CI pending. G05-001/002/004/006 remain open pending acceptance, G05-003 lifecycle and G05-005 V18.4/V19 deferred. V18.4+ blocked; main/PLAY/constitution unchanged.


LOG-0190: LOG-0189 V18.3b.3 candidate-verified 915/915 and 495/495; V18.3b.4 preparation/pickup/start feature candidate. Optional prepareOnly:true on actual terminal retirement/extraction, explicit legal start, old auto-start history unchanged, schema20 unchanged; existing pickup entitlement/phase rules retained. 808 core +10 guard +28 governance +57 web +15 browser =918 expected; full CI pending. G05-001/002/006 verified at LOG-0189; G05-003 pending public lifecycle test; G05-004 negative/boundary and final-tick kernel coverage verified, public reachable same-tick coverage remains open; G05-005 deferred. V18.4+ blocked; main/PLAY/constitution unchanged.
