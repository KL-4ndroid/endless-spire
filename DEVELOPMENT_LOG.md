# 無盡之塔｜開發日誌 DEVELOPMENT_LOG

> 永久交接紀錄。按時間順序追加，不覆蓋或刪除歷史；修正舊紀錄時另立更正項。每次 Git push 前新增本次紀錄，包含未完成、失敗與純文件更新。以 Git 歷史核對，不在同一 commit 內預填自身 SHA。

## 2026-12-01｜V0.0 / LOG-0001｜專案設計基礎
- 分支：foundation/v0.0；已知提交：3187057e7bffc20874a278c54b68fd2b2b5b9c78；PR #1（當時尚未合併）。
- 目標：建立單機 Web ARPG 規格、獨立 Build Engine、AI 協作基礎。
- 已完成：README、AGENTS、GDD、架構、戰鬥、技能、天賦、裝備、高塔、存檔、平衡、UI、路線圖、狀態、CHANGELOG、gitignore，共 16 檔案。
- 已確認方向：死亡回 1F 且保留永久成長；每次升級獲天賦點；怪物掉落技能石與裝備；裝備插槽連線；高塔機制複雜度提升；不跑圖、不解任務、不強制刷副本。
- 驗證：GitHub commit 清單核對。無可執行程式、未跑測試、未安裝 Phaser、未部署。
- 未決：Phaser 4 實機相容性；精確數值；各版本內容規模；低層輾壓與改造保底等提案。
- 下一步：V0.1 引擎相容性 spike、workspace 與核心 RNG/屬性計算。

## 2026-12-01｜V0.0 / LOG-0002｜永久交接與推送紀律
- 分支：foundation/v0.0；基底：3187057；PR #1。此項提交的 SHA 由 Git 歷史取得。
- 目標：依使用者要求，每次推送同步更新開發日誌及計畫，防止對話上下文中斷。
- 變更：新增根目錄 DEVELOPMENT_LOG.md、DEVELOPMENT_PLAN.md；同步調整 AGENTS、README、開發狀態、路線圖、CHANGELOG。
- 規則：同批推送包含兩份文件的實質更新；未完成也要記錄；每次開始先讀 AGENTS、計畫、最新日誌及 Git 狀態；不得擅自偏離已確認目標。
- 驗證：文件結構與內容檢查；遠端寫入結果以 GitHub commit 為準。尚無 runtime 測試，未設定 CI 強制檢查。
- 風險：AGENTS 屬開發約束，並非伺服器端阻擋推送。後續 V0.1 加入 CI 檢查與本地 pre-push 驗證，並記錄實際啟用狀態。
- 下一步：確認 PR #1 合併狀態；依 PLAN 的 P01-01 開始，不重做 V0.0。

## 每次推送的追加格式
### YYYY-MM-DD｜版本 / LOG-xxxx｜任務名稱
- 分支 / PR / 基底 commit：
- 對應計畫任務 ID：
- 本次目標：
- 已完成與修改路徑：
- 遊戲規則或架構決策（含理由／是否獲確認）：
- 驗證：實際命令、結果、測試數、未執行項目：
- 已知問題、風險、阻塞：
- 下一步（可執行的最小任務）：
- 交接注意（環境、存檔、依賴、部署、未提交事項）：

不得將預計工作寫成完成；不得把沒有執行的測試標為通過。不需要記錄秘密或私人資料。

## 2026-12-01｜V0.1 / LOG-0003｜合併設計基礎、獨立核心第一批
- 分支：feature/v0.1-core；基底 c71c9e2f5e34404197c8806a0a46085950c541e6。PR #1 已合併，main 已核對。
- 任務：P00-03 完成；P01-01/02 部分完成但 npm DNS 阻塞；P01-05/06 進行中。
- 新增 package.json、packages/core/{package.json,tsconfig.json,src/index.ts,tests/core.test.mjs}、docs/adr/0001-phaser-selection.md；更新雙交接文件、README、開發狀態、CHANGELOG。
- 實作 Mulberry32 RNG snapshot/restore、30Hz 固定步進、時間轉 tick、flat/increased/more 與標籤篩選、穩定 modifier ID 排序與錯誤檢查。尚缺 entity ID allocator、完整戰鬥 replay、傷害轉換/抗性/爆擊/事件及觸發佇列。
- 本地 Node 22.16.0 / npm 10.9.2 / 全域 TypeScript 5.8.3：npm run typecheck 成功；npm test（Node strip-types）8 pass、0 fail。strip-types 有實驗功能警告。尚未跑 lint/build/e2e/Vitest/CI/benchmark。
- 官方確認 Phaser 4.2.1 候選；npm view phaser@4.2.1 version --fetch-retries=0 --fetch-timeout=6000 失敗 EAI_AGAIN，無法安裝、建立 lockfile 或驗證瀏覽器。首次 GitHub 批次提交超過工具呼叫上限，改用既有 blob SHA 保留其他文件並原子提交。
- 下一步：可連 npm 環境完成 P01-01/02，核對 exports、建立 React/Vite 最小場景與 lockfile、瀏覽器 smoke；P01-03 CI/pre-push/Vitest；完成 P01-05/06 剩餘功能。未部署，無可玩遊戲或實際存檔。

## 2026-12-01｜V0.1 / LOG-0004｜純 TS 單次命中傷害核心
- 分支：feature/v0.1-core；PR #2 draft；基底 42778b103cad2ae18cff7c327ec7ded7740d20b8。任務 P01-06 進行中、P01-05 部分驗證。
- 新增 packages/core/src/damage.ts、packages/core/tests/damage.test.mjs；更新 tsconfig、COMBAT_RULES、狀態、README、CHANGELOG、雙交接文件。
- 五類傷害、附加傷害效用、單次轉換、轉換循環/超過100%拒絕、來源與目標標籤、爆擊、護甲、抗性/穿透、護盾優先或繞過、生命/溢傷、hit/critical/damage/kill 基礎事件。純函式回傳結算結果；不直接變更目標。
- 決策：flat damage 由每類 added vector 傳入，避免轉換後重複加值；目前命中率固定100%，爆擊預設0、倍率1.5；轉換僅作用原始來源，不鏈式轉換。數值仍待平衡測試。
- 實際驗證：Node 22.16.0/npm 10.9.2/全域 tsc 5.8.3；npm run typecheck 通過；npm test 17 pass、0 fail（原8+新增9）。新增測試含轉換、爆擊順序、防禦、護盾、死亡/溢傷、非法參數保留 RNG、30次 seeded hits replay。Node strip-types 仍有實驗警告。尚未執行 lint/build/e2e/Vitest/CI/實機 benchmark。
- npm view phaser@4.2.1 version --fetch-retries=0 --fetch-timeout=3000 重試仍 EAI_AGAIN。無 lockfile/browser runtime。
- 限制：尚無 cast 資源/冷卻、entity ID、完整事件上下文及佇列、世界狀態原子提交、異常/DOT、完整戰鬥 replay；轉換總和浮點邊界待加強；防禦與 modifiers 仍需 content schema 驗證。不得標記 P01-05/06/07 完成。無可玩遊戲。
- 下一步：P01-05 穩定 ID/事件排序，P01-06 完整命中事件上下文與整合，P01-07 有界觸發佇列/冷卻/根事件與每 tick 上限；P01-01/02 npm 安裝仍需可連線環境。保留原規格，CI/pre-push 未啟用。

## 2026-12-01｜V0.1 / LOG-0005｜事件上下文、穩定 ID 與技能觸發排程
- 分支 feature/v0.1-core；PR #2 draft；基底 18e3a4ae12a4bba51f30e60eaba2cb61f671f0ec。P01-05/06/07 進行中，尚未完成完整里程碑。
- 新增 packages/core/src/events.ts、packages/core/tests/events.test.mjs；core package exports 公開 ./damage、./events 子路徑；更新 COMBAT_RULES、狀態、README、CHANGELOG、雙交接文件。
- StableIds 提供單調數字 ID、snapshot/restore 與溢位保護。contextualizeEvents 將 resolveHit 輸出加上 tick、rootCastId、sourceId、targetId、skillId、cause、tags、rulePath、depth、事件 ID。
- TriggerScheduler：事件 ID 升序、規則 priority 升序再 ID；依事件種類/擁有者/標籤匹配；每規則實例最短冷卻6 tick（0.2s），跨 root；預設禁止由觸發技能再觸發，明確前置規則 allowlist 才允許，祖先重複仍拒絕；深度4、每 root 64、每 tick 256 intents / 1024 輸入事件、最多1024個活躍 root、512規則。重複/過期事件與超量輸入拒絕，記錄各類抑制原因。DOT 不可發 hit/critical，damage/kill 須明確 allowDot。
- 驗證：Node 22.16.0 / npm 10.9.2 / 全域 tsc 5.8.3；npm run typecheck PASS；npm test 29 pass、0 fail（原17+12）。新增測試覆蓋 ID 還原/溢位、resolveHit 事件上下文、規則排序/篩選、chain policy/循環/深度、冷卻邊界、root/tick 預算、事件重複/過期、DOT 政策、無效規則與輸入預算。package exports 更新後重新跑完整測試仍通過。Node strip-types 實驗警告仍在。
- npm view phaser@4.2.1 version --fetch-retries=0 --fetch-timeout=3000 再次失敗 EAI_AGAIN。未跑 lint/build/e2e/Vitest/CI/benchmark，沒有 lockfile、Phaser runtime 或可玩版本。
- 設計界線：排程只產生 TriggerIntent，不直接施法，不遞迴呼叫；冷卻/預算於接受 intent 時消耗，尚未定案失效施法補償政策。規則 ID 必須是全局唯一的來源實例 ID；事件來源/祖先由可信世界模組產生，非外部任意輸入。呼叫端負責實際技能 tags、目標與資源驗證、世界狀態原子提交、root 終止、跨批次事件 ID 單調。未實作 scheduler 完整 snapshot、延遲排程、異常狀態/DOT 傷害、擊殺去重於世界層、完整 replay、轉換浮點邊界修正、content schema；不得將 P01-05/06/07 全部標完成。
- 下一步：實作最小 headless combat world（實體狀態/技能成本/冷卻/命中原子提交、iterative intent queue、合法 root 生命週期與同 seed replay），補 scheduler checkpoint 及轉換浮點測試；再加入 ailments/DOT、CI/pre-push；P01-01/02 仍需可連 npm 環境。

## 2026-12-01｜V0.1 / LOG-0006｜最小無畫面戰鬥世界
- 分支 feature/v0.1-core；PR #2 draft；基底 b5cf5137c3f24fabdc4a66a6d6004579f6e6fa30。任務 P01-05/06/07 進行中。
- 新增 packages/core/src/world.ts、packages/core/tests/world.test.mjs；events.ts 加 fork/snapshot；core package exports 加 ./world；更新 COMBAT_RULES、狀態、README、CHANGELOG 與雙交接文件。
- CombatWorld 整合 seeded RNG、穩定 ID、實體狀態、技能持有、隊伍、單體命中、魔力、施法冷卻與 FIFO 觸發 intent 消費；玩家和怪物共用規則。每次 step 進一 tick，按輸入順序執行直接施法與其連鎖，結束後關閉 root。死亡目標不可再擊殺；錯誤施法不扣資源。每 tick 複製實體、技能冷卻、RNG、IDs、scheduler，全部結算成功才提交；引擎例外回滾整個 tick，普通拒絕為正常結果。
- 暫定決策：每 tick 最多16直接施法、240觸發 intents，為最多4個事件/施法的1024事件上限預留空間；觸發技能也支付自身魔力與冷卻；已接受但後來因死亡/魔力/冷卻失效的 intent 不退觸發規則的預算/冷卻，不扣實際技能資源。不自動轉換死亡目標。內容為可信開發資料，尚非完整 schema。現為單體即時結算，無移動/AI/時間延遲/恢復/多目標。
- 實際驗證：Node 22.16.0 / npm 10.9.2 / 全域 tsc 5.8.3；npm run typecheck PASS；npm test 40 pass、0 fail（原29項重新執行＋11新項）；原始核心3檔與既有3測試檔以 git hash-object 核對 GitHub blob。新增測試涵蓋爆擊→冰霜實際傷害與雙成本、技能/觸發冷卻、無效施法不消耗 RNG/ID、魔力不足觸發、死亡去重、怪物施法、同 seed/命令重播、資料隔離、無效內容、超量命令與中途例外回滾、scheduler fork。雷電30傷害＋冰霜15，敵人10盾消失、100生命降65、玩家100魔力降85。Node strip-types 實驗警告仍存在。
- 本地重試 npm view phaser@4.2.1 version --fetch-retries=0 --fetch-timeout=2500 失敗 EAI_AGAIN。未跑 lint/build/e2e/Vitest/CI/benchmark；未產生 lockfile/Phaser runtime/可玩網頁，未部署。
- 限制：snapshot 僅觀察用途與 in-memory fork，不是持久化存檔/restore；世界使用每 tick 完整複製，尚無效能基準。沒有延遲事件、多目標/擊殺後新目標、異常狀態/DOT、生命/魔力恢復、完整技能條件、轉換浮點邊界或通用 content schema。實體 ID 由呼叫端提供且唯一，並非動態生成。P01-05/06/07 仍 DOING，不宣稱完整引擎通過 gates。
- 下一步：最小異常狀態/DOT 與資源恢復，補轉換浮點邊界及 checkpoint/restore 契約；並行 P01-03 無依賴的 Git pre-push/CI 雙文件檢查；P01-01/02 npm/Phaser 安裝仍受阻，之後依計畫 P01-04 效能驗證。
