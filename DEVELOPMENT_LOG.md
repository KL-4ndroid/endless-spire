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

## 2026-12-01｜V0.1 / LOG-0007｜異常狀態、DOT、資源恢復
- 分支 feature/v0.1-core；PR #2；基底 4c2d2927f9de2d39ced6b386e85ee7d8a3a86da9。P01-05/06/07 仍 DOING。
- 新增 ailments.ts、ailments.test.mjs、./ailments export；更新 world.ts、damage.ts 及雙交接文件、README、CHANGELOG、COMBAT_RULES、DEVELOPMENT_STATE。
- 六種異常實際作用於同步戰鬥：ignite/bleed 最強單層，poison 每目標20層；chill 延長新施法冷卻，shock 提升後續承傷，freeze 禁止施法（Boss 轉 chill）。凍結時間最多15 tick，之後15 tick免疫窗口，防永久控制。DOT magnitude 是每 tick 基礎傷害，火/混沌抗性、護盾優先；流血不使用 hit armor；不產生 hit/critical。新施加效果從下一 tick 開始 DOT；控制立即生效。生命/魔力每秒恢復按30Hz結算，上限與死亡保護。
- DOT 脈衝產生新 root，保留來源 rulePath，防止自我/祖先反覆觸發，仍需 allowDot；非最終跨 tick root 契約。全局64異常上限，世界 tickTriggers 下調208，16 direct +208 trigger最多896 hit events，64 DOT最多128 events，總計1024。超額異常不新增（暫無診斷 UI）。固定 seed、tick 回滾包含異常與 freezeReady。轉換排序前置及1e-12容差/正規化修補浮點超額。
- 實測：Node22.16.0/npm10.9.2/全域tsc5.8.3；首次 typecheck 發現 readonly maxLife/maxMana，改成 MutableEntity 後通過；npm run typecheck PASS；npm test 52 pass / 0 fail（40舊+12新），Node strip-types 實驗警告。測試涵蓋精確DOT脈衝、抗性、護盾、死亡、疊層、冰凍與Boss、感電、恢復、DOT觸發祖先、上限、轉換容差、重播/回滾、防永久冰凍。npm view phaser@4.2.1 version --fetch-retries=0 --fetch-timeout=2500 仍 EAI_AGAIN。
- 暫定數值及限制：異常基礎傷害由 skill spec 設定，尚未從技能傷害與Build自動推導，無擴散/免疫詞綴、抗性穿透對DOT、移動冰緩、完整控制抗性、狀態套用事件、效能驗證；64全局上限可能限制群怪流派，後續需 profiling/分配策略。snapshot 非可還原存檔；未完成 npm lockfile、Phaser/React/Vite、CI/pre-push、lint/build/e2e/Vitest/benchmark。未部署。
- 下一步：P01-05/07 checkpoint/restore 與同 seed 跨還原重播，P01-03 先做不依賴 npm 的雙文件驗證；P01-01/02 仍待可連 npm 環境。P01-06 尚需正式技能條件、Build 編譯與完整狀態語義驗證。不得提前宣稱 V0.1 完成。

## 2026-12-01｜V0.1 / LOG-0008｜戰鬥檢查點還原、核心優先執行順序
- 分支 feature/v0.1-core；PR #2；基底 a0714e21eb6307de0863bb75412afd0f58eddd37。P01-05/06/07 仍 DOING。
- 使用者已確認：先推進純 TypeScript 程式，後續集中搭建 Phaser/React/Vite、npm 套件、完整瀏覽器測試環境。純 TS 型別及單元/整合測試每次持續執行，不降低最終驗收標準。計畫 Rev.7 調整執行依賴，不更改原本遊戲核心或長期版本目標。
- 新增 packages/core/src/checkpoint.ts、packages/core/tests/checkpoint.test.mjs；world.ts 提供 exportCheckpoint / static restoreCheckpoint；events.ts 提供 completed-tick scheduler restoreBoundary；package exports 新增 ./checkpoint。同步 AGENTS、雙交接文件、README、CHANGELOG、COMBAT_RULES、SAVE_SYSTEM、ROADMAP、DEVELOPMENT_STATE。
- 檢查點 schemaVersion=1，contentVersion 與 canonical encounter contentKey 必須匹配。保存 committed tick、實體資源、技能冷卻、RNG、nextId、scheduler/事件/觸發冷卻、異常/祖先路徑及 freezeReady。還原建構新 world，不變更既有 world；要求原始可信 encounter definitions，不接受檢查點覆寫靜態角色、技能及規則。
- 驗證有限數值/資源上限、ID/重複引用、技能所有權、冷卻區間、異常規格/持續時間/疊層/祖先、已關閉 roots 與事件編號；初始 tick 特別驗證。JSON 最大2,000,000字元，tick 上限1e9；非加密簽章、不是防作弊或跨版本 migration。可從損壞或不相容資料拒絕還原，不會覆蓋既有遊戲狀態。
- 實際驗證：Node 22.16.0 / npm 10.9.2 / 全域 tsc 5.8.3；本地重建上一版五份 TS 與五份測試，以 Git blob SHA 核對完全一致；npm run typecheck PASS；npm test 64 pass、0 fail（52原有+12新增；更新 package exports 後重跑）。新增測試涵蓋初始/戰鬥中 JSON round trip、40 tick 跨還原事件與狀態一致、還原隔離、錯誤版本/內容、損壞欄位、冷卻/異常/ID/祖先、已死亡來源DOT、例外回滾與 canonical key。Node strip-types 實驗警告仍存在。
- 未做 npm registry 重試、依賴安裝、lockfile、Phaser/React/Vite、CI/pre-push、lint/build/e2e/Vitest、瀏覽器 benchmark；依使用者要求延後環境工作，不宣稱驗收完成。純 TS 仍測試。
- 限制：只支援完整 tick 邊界（無未完成 root）；動態 entity lifecycle、延遲施法/多目標、正式 Build 編譯、永久角色/高塔/掉落 ledger、IndexedDB、匯入備份與 migration 待完成。checkpoint 內容比對非防篡改保證；有效範圍內的玩家數值修改仍可能通過。
- 下一步：P02-01 天賦圖核心，與 P01-03a 無依賴雙文件推送檢查並行；接 P02-02/03 技能石、插槽、裝備與 Build 編譯，再 P03/04/05/06 無畫面核心。尚欠 P01-05/06/07 的動態實體、延遲/多目標與正式技能條件在整合階段補齊。環境搭建與瀏覽器驗收獨立留在 P01-01～04，最遲於視覺整合前完成，不以 core 測試代替正式 release gate。

## 2026-12-01｜V0.2 / LOG-0009｜天賦圖核心第一批
- 分支 feature/v0.1-core；PR #2；基底 8e16497cf2e7be324fea425ea7116eb66ebbf2f0。P02-01 由 TODO 改 DOING；P01-03a 仍 TODO。本次專注天賦，其他工作不標為完成。
- 新增 packages/core/src/talents.ts、talent-content.ts、tests/talents.test.mjs；core exports 新增 ./talents 與 ./talent-content；同步雙交接文件、README、CHANGELOG、TALENT_SYSTEM、DEVELOPMENT_STATE。
- TalentTree 驗證節點 ID、座標、層級、對稱連線、全圖可達性、等級與前置節點、詞綴合法性；單點或批次配置/退點以最終配置可達性為準，原始狀態不變，點數守恆，禁止孤立節點。起點免費且不可配置；其餘每節點1點；預算由可信角色層傳入，不從天賦存檔讀取。允許安全階段免費重置，安全階段限制仍由未來遊戲層執行。
- starter-v1 19節點（1起點+6方向各3節點，共18可配置；minor/notable/core 各6），原創六方向力量/爆擊/敏捷/元素/召喚/防禦；核心節點暫需Lv3。技能標籤、加算乘算及資源詞綴使用既有 Modifier 格式，具命名空間 ID；尚未 Build 編譯至實際戰鬥，非所有 stat 已由世界消費。keystone 為層級型別，沒有實際規則改寫效果，不能宣稱已實作6關鍵天賦。
- schemaVersion 1、treeVersion、allocated JSON；以可信 level/earned 驗證還原，不會覆寫原配置；無跨版本遷移，內容修改必須提升 treeVersion。無完整角色存檔/升級授點/安全階段 UI。
- 實測：Node22.16.0 / 全域 tsc5.8.3。以 Git blob SHA 確認本地重建 index.ts 與遠端完全一致（c478bd7）；使用遠端相同 strict tsconfig，在本地只包含 index.ts 與新增2個 TS 檔的最小 workspace，tsc -p packages/core/tsconfig.json PASS；node --experimental-strip-types --test packages/core/tests/talents.test.mjs 12 pass / 0 fail。測試含六方向、連通、點數/等級、批次退點/換分支、詞綴代數、存檔、圖錯誤、前置循環、資料隔離。上批64項測試最後紀錄通過，本次因本地無完整 checkout 未重跑，不得宣稱76項全套已通過。Node strip-types 實驗警告。遠端檔案需比對本次已測 blob SHA 後才更新 ref。
- 依核心優先順序不重試 npm 或 Phaser；無完整 typecheck/regression、lint/build/e2e、browser/device/CI、pre-push guard。暫定數值/圖形/點數規則待整合與平衡，尚無60節點/6關鍵、正式 Build、天賦 UI；大圖效能尚未驗證。
- 下一步：P01-03a Git雙文件推送檢查與完整 checkout 回歸（64既有+12新增），再補天賦 keystone 設計/60節點內容與 P02-02 技能石/插槽/連線，P02-03 Build 編譯；保留原始驗收目標，環境延後未取消。

## 2026-12-01｜V0.2 / LOG-0010｜Git 推送雙文件檢查
- 分支 feature/v0.1-core；PR #2；基底 4763d0184091b12b8bc065934cb708c7aca9abac。P01-03a 本地檢查程式與測試完成；P01-03b CI 延後。P02-01 仍 DOING，未修改天賦/遊戲核心。
- 新增 scripts/check-push-docs.mjs、scripts/check-push-docs.test.mjs、可執行 .githooks/pre-push、docs/PUSH_GUARD.md；更新雙交接文件、AGENTS、ROADMAP、README、CHANGELOG、DEVELOPMENT_STATE。
- 使用 Git committed objects 檢查 outgoing old→new range；雙文件需存在且為普通 tracked file；日誌保留舊內容前綴、追加遞增 LOG ID 和有內容的條目；計畫 revision 增加、最新 LOG ID 一致、正文實質修改。不允許非 fast-forward、遺失基底、刪除分支或 tag 推送（後兩者需 owner 明確審查）；新分支比對 tip 的第一父提交，無父提交才允許初始兩文件；保守規則可能阻擋無新增紀錄的建分支。只檢查 net range，不是每個 commit；格式/長度檢查非語意真實性保證。
- 實測：Node 22.16.0 / tsc 5.8.3 / Git 2.47.3。node --test scripts/check-push-docs.test.mjs 首次 9 pass/1 fail（測試 fixture 對 untracked hook 用 git update-index --chmod，非 guard 規則錯誤）；改 chmod 與獨立 bare remote 後 10 pass/0 fail。含實際 Git push 到本地 bare repo 先拒絕缺雙文件，補齊後成功、驗證 remote HEAD。測試包括歷史改寫/重複 ID、缺失/刪除/symlink、計畫 header-only、錯誤編號、多 commit/新分支、多 ref、非快進、tag/刪除政策。
- 本地保留上一批 minimal workspace；git hash-object 比對 index.ts、talents.ts、talent-content.ts、talents.test.mjs、tsconfig.json 與 GitHub 一致。tsc -p packages/core/tsconfig.json 局部 PASS；node --experimental-strip-types --test packages/core/tests/talents.test.mjs 12 pass/0 fail（重跑）。本批22項實際通過（10 tooling+12 talent）。原64項核心測試最後於 LOG-0008 通過，完整 checkout 未取得，尚未重跑；累計86個測試案例不能標全套通過。未執行 npm/browser/CI gates。
- 本地 Hook 需每個 clone 安裝（先檢查既有 hooks，不擅自覆蓋），已於臨時倉庫驗證，不代表使用者電腦或 GitHub 已啟用。GitHub API ref 更新不執行本地 hook；本次以候選 commit 的 GitHub 檔案、雙文件差異、LOG/REV 及已測 blob SHA 手動核對。CI/P01-03b 尚未配置，不宣稱伺服器端強制。
- 下一步：P02-01 關鍵天賦/內容、P02-02 技能石/插槽/連線；完整 checkout 後重跑64既有+12天賦與10工具測試（86），不讓環境受阻妨礙獨立 core；原始 V0.1 gates 仍保留，P01-03a 程式/本地測試 DONE，P01-03b DEFERRED。

## 2026-12-01｜V0.2 / LOG-0011｜原型天賦內容與關鍵天賦政策
- 分支 feature/v0.1-core；PR #2；基底 39569f03488e447511ce44f6a269b18f91a23d30。P02-01 仍 DOING（內容目標與純函式政策已建立，實際戰鬥整合未完成）。
- 新增 packages/core/src/prototype-talents.ts、keystones.ts、tests/prototype-talents.test.mjs；core exports 新增 ./prototype-talents、./keystones。同步雙交接文件、TALENT_SYSTEM、DEVELOPMENT_STATE、README、CHANGELOG。
- 原型 prototype-v1 採60可配置節點（含6關鍵）＋免費起點，共61節點；在19節點舊圖新增42節點，六方向各10點、兩處菱形分岔、相鄰區域第6節點環狀橋接。第10節點需Lv10及第9節點；數值、名稱、等級暫定。保留 starter-v1 原始定義，不將舊配置靜默重置或視為新版；尚無跨版本遷移。
- compileKeystones 驗證配置、輸出六種政策及必要 capability；requireKeystoneCapabilities 在呼叫端檢查缺失能力並拒絕。純函式 transformKeystoneSkill：血之契約 manaCost 轉等額 lifeCost，canPay 拒絕致死成本；無相之力爆擊率0、已配置且非0機率異常改為100%（仍須符合命中、免疫等實際條件）；疾風之心 attack 冷卻除1.3向上取整，直接傷害 less20%；元素共鳴直接傷害 less35%、燃燒/中毒/流血 magnitude x1.5（不增加控制強度）；不滅壁壘最大生命約半轉等量最大護盾，最低1生命；亡魂餘燼僅明確 summon-death capability，不實作爆炸。可組合效果採既有詞綴乘算；技能轉換標記防重複。
- 實測：Node 22.16.0 / tsc 5.8.3；在保留的最小 workspace 執行 tsc -p packages/core/tsconfig.json PASS；node --experimental-strip-types --test packages/core/tests/*.test.mjs 24 pass / 0 fail（原12＋新增12）；node --test scripts/check-push-docs.test.mjs 10 pass / 0 fail。補上重複轉換與0機率異常測試斷言後重跑仍通過。本次34項通過；累計98個案例（88 core +10 tooling），原64戰鬥測試仍未取得完整 checkout 重跑。局部型別檢查不是完整 repo gate。Node strip-types 實驗警告仍存在。遠端新三檔比對已測 Git blob，並依雙文件規則核對候選 commit 後更新 ref。
- 重要限制：本次沒有修改 CombatWorld；5種純函式效果未接上正式 Build Compiler/資源扣除/技能冷卻/異常施加/護盾生成等戰鬥契約。召喚死亡尚需動態實體、範圍攻擊及事件保護。capability 檢查是提供給未來編譯/戰鬥整合的 API，尚非現有世界自動檢查；不可宣稱6關鍵天賦已可實際遊玩。普通詞綴中的移速/召喚等仍需未來系統消費。無平衡、全套回歸、UI、存檔遷移、npm/browser/CI。
- 下一步：P02-02 主動/輔助技能石、插槽圖及連線相容性，先2+3，P02-03 Build Compiler 接入天賦/關鍵天賦/技能石/裝備；P03-01 實作動態召喚與死亡爆炸、能力檢查及戰鬥驗證，完成 P02-01 剩餘驗收。取得完整 checkout 後重跑98項；環境 gates 依已確認順序延後。

## 2026-12-01｜V0.2 / LOG-0012｜殺怪爽感共識與技能石連線核心
- 分支 feature/v0.1-core；PR #2；基底 31e28f2acf6c2a4bba9d54d91badc80cbcb47f3d。P02-02 由 TODO 改 DOING，P02-01/03 與 V0.1 正式 gates 未提前完成。
- 使用者確認：殺怪是目的，Build 是手段，掉落是回饋，高塔是挑戰。高密度怪群、快速清場、技能質變、低層成長有感、精英/Boss 機制威脅；獎勵強力合法構築，不為單機數值齊平而扼殺爽感。防無限循環、進程漏洞、存檔損失及崩潰。正式記入 AGENTS、GDD、COMBAT_RULES、SKILL_SYSTEM、TOWER_SYSTEM、BALANCE_RULES、UI_UX、ROADMAP、雙交接文件；保留既有死亡/養成/無跳層規則與環境延後。
- 新增 packages/core/src/gems.ts、packages/core/tests/gems.test.mjs、./gems export。2主動 piercing-shot/storm-bolt 與3輔助 scatter(+2投射物)、pierce(+2穿透)、chain(+2跳躍)。每個技能輸出 required 能力、基礎傷害/成本及選擇/停用輔助；requireGemCapabilities 在整合呼叫端拒絕未支援效果。現有 CombatWorld 不修改，尚無真正投射物、命中多目標、爆炸、連鎖選目標或空間碰撞。
- 插槽圖無向 connected components，空插槽可連通，每物品暫限4插槽/6邊、最多9物品；跨物品禁止共享群組，gem instance 全局唯一鑲嵌。白 gem/socket 通配，顏色與角色等級驗證；同群多主動共用相容輔助，重複定義或同類行為按最高等級、ID 穩定擇一，停用原因可查。資料輸入不變，編譯拒絕無效配置。沒有實際裝備交換/鑲嵌交易/背包/存檔。
- 暫定 gem 等級1–20、品質0–20、XP門檻100*level，滿級 XP0；主動每級基礎傷害增加8%（相對Lv1）及每品質0.5%，輔助等級僅用於需求與擇優，品質尚未消費；成本與傷害倍率乘算、魔力向上取整一次。角色需求 minLevel+gemLevel-1。實際 XP/升級、屬性需求與正式數值待完成。
- 實測：本輪容器 /mnt/data 為空，沒有前次 checkout；Node v22.16.0、tsc5.8.3、Git2.47.3。在 /mnt/data/spire-gems 重建與先前同內容 strict tsconfig，tsc -p packages/core/tsconfig.json PASS（僅新 gems.ts），node --experimental-strip-types --test packages/core/tests/gems.test.mjs 12 pass/0 fail；git hash-object 新兩檔，遠端候選須與已測 SHA 一致。Node strip-types 實驗警告。本次未重跑原98項（88 core+10 tooling）；累計110項案例，不是全套通過。未做 npm/Phaser/瀏覽器/CI 或真實遊玩。
- 驗收補強：每主要原型流派至少2種可觀察質變，pack clear time、kills/cast、kills/s、distinct targets/cast、first-kill latency、chain length、資源、精英/Boss TTK、低層重返對照、p95 sim/frame；數值與密度只是暫定提案。先 headless 實際空間戰鬥，視覺環境後再驗證打擊感與可讀性；模擬不能證明好玩。
- 下一步 P02-02 裝備欄位/原子切換與詞綴、插槽保存，擴充行為支持與 P02-03 Build Compiler 整合天賦/技能/裝備/能力；P03-01 優先真實散射/穿透/連鎖與群怪、範圍/擊殺事件防重複、召喚。原8+16內容目標保留，逐步實作；完整 checkout 後重跑110項並修正回歸，所有延後 gate 保留。

## 2026-12-01｜V0.2 / LOG-0013｜裝備、原子交換與詞綴抽取
- 分支 feature/v0.1-core；PR #2；基底 8e4932dba1a8060e95d0a191003177b439eae878。P02-02 仍 DOING；P02-03 尚未開始統一 Build 編譯，未提前宣稱 V0.2 完成。
- 新增 packages/core/src/equipment.ts、packages/core/tests/equipment.test.mjs；./equipment export；更新雙交接文件、ITEM_SYSTEM、SKILL_SYSTEM、README、CHANGELOG、DEVELOPMENT_STATE。
- EquipmentCatalog 驗證 base/affix/rarity/ilvl/數值範圍/權重/詞綴群組；普通0、魔法1–2且前後綴各最多1、稀有3–6且前後綴各最多3。依物品種類、ilvl 過濾，互斥群組只取一個詞綴，抽取前以可行性過濾避免權重抽到必然無解組合。使用現有 SeededRng 私有實例，傳入 seed 回傳 nextSeed，不動外部 RNG；失敗不提交，詞綴依 ID 排序；數值為連續區間抽取，非最終掉落分布。starter catalog 9基底、12詞綴模板（含兩階 power）。輸出已裝備詞綴的 namespaced Modifier；裝備基底傷害/防禦與武器類型條件仍未實作。
- EquipmentInventory 驗證每 item 恰好位於 bag 或9欄之一、唯一 ID、欄位與等級、雙手互斥、飾品無插槽及全 inventory gem 引用唯一。equip/unequip/socket 不改動輸入，僅回傳已完整驗證的新狀態；雙手換裝需把舊武器與副手移入背包，容量不足全部拒絕。卸下裝備的技能石保留在原物品插槽，拔除或換石仍保留於傳入的 owned gem inventory；不得隱式移走別處 gem。Bag 裡的插槽驗證顏色與所有權但不受當前角色等級；實際穿戴則驗證角色等級。compile 僅消費已穿戴的 modifier 和 compiled skill，未穿戴不生效。未做跨物品一鍵移石、連線重鑄/改色、永久存檔/安全階段限制、實際掉落和溢出倉庫。現採整個 inventory 重複驗證，後續效能需改善；傳奇效果仍待開發。
- 實測：Node22.16.0、tsc5.8.3、Git2.47.3；/mnt/data/spire-gems 保留上一批 gems.ts、gems.test.mjs、tsconfig.json，重建 index.ts。git hash-object 比對四檔與遠端既知 SHA 完全一致（gems eee9774、測試 d740087、tsconfig fd9ccd8、index c478bd7）。tsc -p packages/core/tsconfig.json PASS（3個 TS 檔，非完整 repo）。node --experimental-strip-types --test packages/core/tests/*.test.mjs 首批24 pass/0 fail，新增插槽操作與初始內容後重跑27 pass/0 fail（15裝備+12技能石），Node strip-types 實驗警告。新兩檔 Git blob SHA 7fe4f4ab2c675382cb717f26224bc8d0f88af537 / 90d51b109ccd8562648f7d03ee93c4212f990267 須與遠端候選核對一致。其他98項未重跑，總計125案例，不宣稱全套通過。未做 npm/Phaser/CI/瀏覽器/效能 gate。
- 下一步：P02-03 統一 Build Compiler（天賦/關鍵政策/裝備/技能/能力及完整編譯），再 P03-01 實際散射、穿透、連鎖與群怪戰鬥；P02-02 尚欠傳奇、30詞綴、8主動16輔助、裝備基底/武器條件、鑲嵌交易持久化及平衡，分階段補齊。完整 checkout 後重跑125項；核心優先與殺怪爽感共識不變，完整瀏覽器驗收仍保留。

## 2026-12-01｜V0.2 / LOG-0014｜統一 Build Compiler 第一批
- 分支 feature/v0.1-core；PR #2；基底 a9dfc86c76633e3869b30de5668a28c3156f201d。P02-03 由 TODO 改 DOING；P02-01/02 仍 DOING，未提前宣稱 V0.2 完成。
- 新增 packages/core/src/build.ts、packages/core/tests/build.test.mjs、./build export；同步雙交接文件、ARCHITECTURE、COMBAT_RULES、DEVELOPMENT_STATE、README、CHANGELOG。
- compileBuild 使用同一可信 budget 驗證天賦與角色裝備等級，以 EquipmentInventory 驗證所有權/插槽並編譯已裝備技能；合併穩定命名空間詞綴，拒絕未知 stat、重複 ID、flat damage（須 typed added vector）、條件式全局屬性。角色生命、魔力、護盾、護甲、再生、移速與點數輸出；技能依攻擊/法術及傷害類型標籤計算 increased/more、爆擊率/倍率、攻擊速度冷卻，關鍵天賦轉換只執行一次。輸出 typed HitInput，已編譯 damage 不再附原始詞綴，防止 resolveHit 重複計算；保留 modifier provenance、gem instance ID、散射/穿透/連鎖及成本。compileEquippedBuild 純函式同時驗證候選換裝與編譯，失敗不變更原狀態，非持久交易。
- requireBuildCapabilities 於呼叫端檢查實際 runtime 能力：projectile/multi-projectile/pierce/chain、life-cost、summon-death、movement、dot-damage、minion-stats。尚未消費的 DOT/召喚詞綴明列 deferredModifierIds；目前2主動無異常定義，元素共鳴/召喚死亡等不能宣稱實際戰鬥已生效。呼叫端不得聲稱未實作的能力；目前 CombatWorld 沒有自動呼叫此 gate，下一階段 adapter 必須執行。無武器基底攻防、技能轉換/added damage、完整詞綴或永久存檔；僅輸出候選 Build，不提供角色資源回填或真實施法。
- 實測：Node22.16.0、tsc5.8.3、Git2.47.3。合併本地保留的 spire-gems / spire-talent workspace；重建 damage.ts，Git blob b397daec8c62bd29262ede3f1d4ed9c680bcb397 與遠端一致。核對 index/gems/equipment/talent/keystone 等7既有 TS、4測試與 tsconfig、2工具程式、hook 的 SHA 與既有遠端紀錄一致。tsc -p packages/core/tsconfig.json PASS（9 TS，局部）。node --experimental-strip-types --test packages/core/tests/*.test.mjs 先61通過，加真正 resolveHit 整合測試並用 HitInput 型別後重跑62 pass/0 fail（11新、51既有 Build/gems/equipment/talent）。node --test scripts/check-push-docs.test.mjs 10 pass/0 fail。本批72項實測通過，較早64個戰鬥/事件/檢查點測試尚未重跑，總案例136（126 core+10 tooling）。Node strip-types 實驗警告；完整 checkout、npm/Phaser/CI/browser/benchmark未做。已測新檔 SHA build.ts cdc72193d80b1a202761b0fd4a77a35394fb1bc1；build.test.mjs 68614b62caf45c4963f252566c35dbb8ecfe344b，候選提交須核對一致。
- 下一步：P03-01 第一個可實際跑的無畫面空間戰鬥工作包：建立位置/敵人與穩定選目標、單次施法成本與多目標命中、先 scatter/pierce/chain，實際以同一傷害核心計算；開始用固定 seed 比較單發與連線流派的 targets/cast、kills/cast、清怪時間。明確能力 gate、命中去重與有限事件/跨 Tick 規則，優先真實戰鬥而非增加數值內容。動態實體、召喚、DOT/生命成本與完整 Build/戰鬥整合仍待完成，P01-05/06/07、P02-01/02/03 全部剩餘驗收保留；完整 checkout 後重跑136項。環境延後不取消。

## 2026-12-01｜V0.3 / LOG-0015｜第一批空間戰鬥與群怪命中
- 分支 feature/v0.1-core；PR #2；基底 3145a3d86b192b9afe5de9f1acdcb8c4576e2e62。上一輪對話中斷後核對遠端 HEAD、LOG-0014/Rev.13、本地 build.ts/build.test.mjs SHA 與遠端完全一致，72項原測試紀錄仍在；本輪重新執行現存測試，無需重做 Build Compiler。未判定平台警告原因。P03-01 由 TODO 改 DOING；P01-05/06/07、P02-01/02/03 仍 DOING，非版本正式驗收。
- 新增 packages/core/src/arena.ts、tests/arena.test.mjs、./arena export；PackArena 接受可信 CompiledBuild、固定施法原點、靜態圓形敵人與 seed。呼叫 requireBuildCapabilities，只允許 projectile/multi-projectile/pierce/chain；不假稱 DOT/召喚/移動/生命成本已實作。現有 CombatWorld 保留不修改。
- 固定30Hz，每 tick 最多1個直接施放命令；先恢復生命/魔力，再驗證技能/瞄準/冷卻/成本/容量，單次扣費與 root cast ID；射出投射物，跨 tick 飛行、掃掠線段與圓形碰撞（避免小怪穿隧），最早交點優先、同距離按 ID；散射固定0/±20度、速度12單位/tick、射程240、連鎖半徑70。每發第一次命中可連鎖最多2次，依最近活敵及 ID 選擇；穿透額外最多2個目標。每個 cast 的所有投射物及連鎖共用 hitIds，單一敵人每 cast 最多命中一次（暫定，不是永久禁止霰彈機制）；不同 cast 可重新命中活敵。使用 resolveHit 實際套用已編譯傷害、護盾、抗性與爆擊，不重複詞綴。死亡目標不再命中；impact 包含 cast/skill/target/via/實際資源損失/critical/defeated。每 tick 複製狀態後提交；觀察 snapshot 包含 RNG/飛行中投射物及 cast 去重。無持久 restore。 
- 實測：Node22.16.0、tsc5.8.3、Git2.47.3。中斷前 /mnt/data/spire-gems 保留，核對本地18個既有 TS/測試/tsconfig/工具/hook blob 與遠端完全一致。新增 arena.ts 67e21363499d0211c51a3620b6982b0144590107、arena.test.mjs 1b99560b247c4b8212f820ab382d6900463cab42。tsc -p packages/core/tsconfig.json PASS（10 TS，局部）；先重跑62既有核心 PASS，新增12空間測試 PASS；最終 node --experimental-strip-types --test packages/core/tests/*.test.mjs 74 pass/0 fail（62+12），node --test scripts/check-push-docs.test.mjs 10 pass/0 fail。共84項本輪通過；原64項早期戰鬥/事件/檢查點因本地缺檔未重跑，累計148案例（138 core+10 tooling），非全套通過。Node strip-types 實驗警告。測試涵蓋跨 tick 碰撞、散射/穿透/連鎖、護盾/抗性、冷卻/成本、命中去重/射程、seed 重播、capability 拒絕、快照隔離。五個固定位置且10生命的敵人、crit=0、相同30個 seed 的單次施放測試：無連線每次1擊殺（共30），散射+穿透每次5（共150）；僅固定 fixture、額外輔助石且無隨機怪群，不是等資源平衡或通用5倍效率結論。
- 限制：靜態原點/敵人、無敵人攻擊/角色移動/AI/召喚/異常/觸發/生命成本/掉落/永久 checkpoint；PackArena 尚非完整 CombatWorld 的替代品，後續須統一狀態與事件契約，不能建立雙重權威。256活動投射物/1024敵人是防護上限，不是效能證據；全狀態 JSON 複製及逐投射物全敵人掃描，尚無空間索引/大型群怪 benchmark。單 cast 全域去重、射速/射程/角度等皆暫定；連鎖只從每發首個命中開始。無瀏覽器/Phaser/CI/完整 checkout，未完成清怪時間、真正隨機地圖或遊玩爽感驗收。
- 下一步 P03-01：角色移動、移動怪物與基礎攻擊 AI、空間索引及同一 tick 事件/資源契約；整合現有 CombatWorld 的 DOT、觸發、checkpoint 及動態實體，測試固定 seed 群怪多次施放/清怪時間、死亡去重及效能。再擴展範圍/擊殺爆炸與技能內容。完整 checkout 後回歸148案例，原核心優先及全部環境 gates 不取消。

## 2026-12-01｜V0.3 / LOG-0016｜角色移動、怪物追擊及攻擊前搖
- 分支 feature/v0.1-core；PR #2；基底 a8bfa4904296c0aee6828002b15d04bfa43e5382。確認 LOG-0015 遠端 HEAD 與本地 arena.ts/arena.test.mjs 原 blob（67e2136/1b99560）一致；P03-01 仍 DOING。
- 擴充 PackArena 與既有 arena.test.mjs，不新增第二個戰鬥權威或外部依賴。step(command?,movement?) 接受 -1..1 的兩軸輸入，依 compiled moveSpeed /30 移動，斜向正規化且保留低幅度類比輸入，座標限制 ±10000；移動後發射投射物。啟用 movement capability；生命成本、DOT、召喚仍拒絕。原靜態 fixture 不傳 movement/ai，保持相同規則。
- ArenaEnemy 可選 EnemyAI，驗證速度、中心距離攻擊範圍、物理傷害、前搖與冷卻。每 tick 固定順序：資源恢復、玩家移動、敵人追擊（前搖鎖定位置，不超越攻擊範圍）、玩家施法/投射物、存活敵人攻擊。攻擊前搖到期重新檢查範圍；離開範圍則 miss，仍進入冷卻；先被擊敗則取消攻擊。敵人按 ID 穩定順序；使用 resolveHit 套用玩家護甲/護盾，回傳 enemyActions（windup/hit/miss 及實際資源損失）；死亡立即停止其他敵人行動，清除在途投射物/前搖，之後 tick 不前進也不恢復生命。snapshot 加入玩家位置、護盾、敵人前搖及冷卻。
- 實測 Node22.16.0、tsc5.8.3、Git2.47.3。/mnt/data/spire-gems 已保留10份 TS 與6份核心測試；tsc -p packages/core/tsconfig.json PASS（局部）；node --experimental-strip-types --test packages/core/tests/*.test.mjs 84 pass/0 fail（74既有＋10新）；node --test scripts/check-push-docs.test.mjs 10 pass/0 fail。本輪94項通過。新測試含類比/斜向移動/界限/回滾、移動後瞄準、追擊/前搖、閃避/冷卻、護盾/護甲、擊敗中斷、死亡終止、90 tick移動怪群重播與無效 AI。新 arena.ts blob 168668f9635c4afb1eadaadf8b272a7963e3f780、arena.test.mjs bad881a0b080feb67c77cde9c0f1173884448ddd，候選提交須核對一致。較早64項戰鬥/事件/檢查點本地仍缺檔未重跑；累計158案例（148 core+10 tooling），不宣稱全套通過。Node strip-types 實驗警告。
- 限制：單一近戰追擊 AI，敵人可重疊且無障礙物、身體碰撞/避讓或導航；投射物以敵人本 tick 更新後位置作掃掠測試，未做同 tick 雙方連續運動碰撞。前搖、距離、速度、邊界與同 tick 玩家優先規則是暫定設計。敵人不具元素攻擊、遠程 AI 或多階段 Boss；玩家護盾無恢復，生命成本/召喚/異常/觸發與統一事件 ID、checkpoint restore 仍未整合。尚無空間索引、效能量測、完整多次施法清怪比較、永久養成/死亡回塔/掉落、瀏覽器或完整 CI 驗收。
- 下一步 P03-01：加入空間索引與等價性/密集群怪量測，消除全敵人掃描瓶頸；統一 CombatWorld 狀態與事件/觸發、DOT、checkpoint，再範圍/爆炸/召喚及怪物類型擴充。盡可能補齊完整 checkout 重跑158案例。原爽感共識、核心優先和所有延後 gate 保留，不提前標記 V0.3 DONE。

## 2026-12-01｜V0.3 / LOG-0017｜密集群怪效能與空間索引
- 分支 feature/v0.1-core；PR #2；基底 1290850a5e6b89bac8b2e69204a956bf28e100cb。使用者確認大量怪物時必須流暢、不能因卡頓破壞體驗；明列效能為 release gate，保留既有驗收。P03-01 仍 DOING，P01-04 瀏覽器/裝置 gate 仍 DEFERRED。
- PackArena 預設64單位格網，移動更新後對有在途投射物的 tick 建立存活敵人圓形 AABB 索引；掃掠與連鎖查詢先預篩，再沿用精確碰撞/距離與穩定 ID 排序，候選去重。加入 scan 參考模式；兩模式共用 cast Map、hit Set，保留 snapshot hitIds，不改變權威命中/傷害/成本。無任何自動降低遊戲規則。新增四項等價測試（負座標/大半徑/重疊/同距離、10 seed 移動100怪、500怪場景）。
- 本地原 arena.ts/arena.test.mjs git hash-object 與 LOG-0016 遠端一致。Node22.16.0、tsc5.8.3；tsc -p packages/core/tsconfig.json PASS（10 TS局部），node --experimental-strip-types --test packages/core/tests/*.test.mjs 88 pass/0 fail（84+4），node --test scripts/check-push-docs.test.mjs 10 pass/0 fail；本次98通過，較早64項核心未重跑，累計162案例（152 core+10 tooling），不宣稱完整回歸。Node strip-types 實驗警告。
- 新增 scripts/benchmark-arena.mjs，執行 node --experimental-strip-types scripts/benchmark-arena.mjs：固定seed42，靜態高生命敵人、高頻三重連鎖投射物（合成壓力設定，冷卻1），100 warmup＋600測量 ticks，每組 scan/grid 各一次。p95 ms：100怪1.145→0.428（231 impacts）；300怪1.806→0.926（3921）；500怪1.806→0.864（4689）。兩模式命中數一致，p50/p99/max 見 BALANCE_RULES；兩模式共用新 Map/Set，僅比較 broad phase，非與前提交完整效能對照。100與500怪 grid max 仍高於 scan；單次量測受JIT/GC/主機影響，不保證所有情況加速。
- 暫定目標：100怪以桌面/手機60FPS為目標（保留原手機100怪p95<=33ms最低驗收）；300怪桌面60/手機30–60，500怪高效裝置60；1,000投射物壓力及10分鐘記憶體 soak。實機需命名裝置及記錄 p95/p99 frame/sim、長幀、輸入延遲與記憶體。只可優先降低非權威視覺特效（粒子/文字/震動等），不得默默丟棄命中/掉落/怪物或按FPS改變模擬時間；密度調整需審查。目標非實測承諾。
- 限制：仍逐tick複製全狀態、格網重建、AI全掃描；極密集重疊或大怪可能降低收益；尚未整合 DOT/觸發/生命成本、完整事件/存檔，未做完整 checkout、渲染、手機、1,000投射物（目前256上限）或長時間記憶體測試。未重新驗證所有既有檔案；新 arena.ts SHA 9917830ff692175320df52a85bff46246d941ce6、arena.test.mjs 148c322ec86ac53c81cb4e5b38f5e4a036d5cbf3、benchmark-arena.mjs 1e023213540bea672f2c0d8b6ecf20fdd5fb68fe，候選提交須核對。
- 下一步 P03-01：統一 CombatWorld 事件/狀態與 checkpoint、DOT/觸發/生命成本，再範圍/爆炸與密集群怪多次施放；每次加入新機制重跑等價與壓力測試，後續補移動/集中群怪、長時間及真實裝置。完整 checkout 後重跑162案例，原核心優先與全部驗收保留。

## 2026-12-01｜V0.3 / LOG-0018｜共用戰鬥事件與生命施法
- 分支 feature/v0.1-core；PR #2；基底 9d4900317edd9cd35ebedc10b5befedb56bf391f。P03-01、P01-05/06/07、P02-01/02/03 仍 DOING。本批聚焦事件契約與生命成本，未完成統一 CombatWorld 狀態或實際觸發執行。
- PackArena 使用既有 events.ts 的 StableIds、contextualizeEvents 與 CombatEvent；每 tick 回傳實際 resolveHit 的 hit/critical/damage/kill，共用全局單調 root/event allocator，snapshot 新增 nextEventId 與在途 cast.rootId（原局部 castId 保留供相容）。同一施法的散射、穿透與連鎖共享 root，跨 tick 保留；敵人每次實際命中獨立 root，source/target 使用 player 與 enemy:ID 避免碰撞。前搖/落空不偽造命中事件；死亡後不再發出事件。所有事件隨候選 tick 提交，damage 是生命與護盾實際損失。尚未有動態生成、完整持久化或 arena restore；snapshot 結構已變，非正式存檔。
- 啟用 life-cost capability，使用既有 canPayKeystoneCost 驗證生命嚴格大於成本；單次成功施放扣生命與魔力一次，生命成本不扣護盾，不產生傷害/擊殺事件；不足拒絕且不耗用 cast/root ID。實際從 prototype-v1 血之契約編譯後進入 PackArena 測試。其他 DOT/召喚能力仍拒絕。
- 7項新增測試：事件順序與實際損失、跨 tick 共用 root/ID/擊殺唯一性、共享 TriggerScheduler 的 on-kill intent 相容性、敵人事件與死亡、實際血之契約、生命不足及事件資料隔離/格網等價。原 unsupported capability fixture 改用仍未支援的 dot-damage。排程測試由外部 harness 管理 root lifecycle 並得到兩次 intent，未在 PackArena 內執行觸發技能、未整合 scheduler 狀態；禁止宣稱擊殺爆炸已實作。
- 本地 /mnt/data/spire-gems 基底 arena.ts/arena.test.mjs/benchmark 雜湊與 LOG-0017 相符；重新取得既有 events.ts、checkpoint.ts、events.test.mjs 並以 git hash-object 比對遠端完整 SHA（87732f4a1e595263ab0f1ee114e2b1afe0ce6e7d、aade88aadeaa3c1e232ed1081b3f3187541bc8a5、2ba0f6626c50fac1b3c97c837440bbaa440129f1）。Node22.16.0、tsc5.8.3、Git2.47.3；tsc -p packages/core/tsconfig.json PASS（12 TS局部）。node --experimental-strip-types --test packages/core/tests/*.test.mjs 初次95 pass/0 fail，加入找回的12事件測試後107 pass/0 fail；node --test scripts/check-push-docs.test.mjs 10 pass/0 fail。共117項本輪通過（88原本可用＋12找回＋7新＋10工具），累計169案例（159 core+10 tooling），其餘52既有測試（core/damage/world/ailments/checkpoint）未重跑，不能宣稱全套通過。Node strip-types 實驗警告。新 arena.ts SHA 48dc7abdb4b4b3d11ae612b25254ad51e7e01003、arena.test.mjs 329ca88f12ff37c3c5fcaebf06604c7f53da0e94；候選提交須逐一核對。
- node --experimental-strip-types scripts/benchmark-arena.mjs 重跑原合成場景；600測量ticks、100預熱、固定seed與靜態敵群。100/300/500怪 scan→grid p95（ms）0.722→0.408、1.359→0.617、1.277→0.761；命中數231/3921/4689相同，500怪grid p99 0.962/max1.249ms，完整表見 BALANCE_RULES。單次主機無畫面量測，非跨版本嚴格對照或 FPS 保證；沒有完整 DOT/觸發、1000投射物、記憶體soak、渲染或手機驗收。
- 下一步：在 PackArena 內以共用 TriggerScheduler 管理 root 跨 tick lifecycle、事件/觸發預算及原子提交，明確處理原排程1024事件上限與密集怪群的事件量，不丟權威命中或無限回滾；優先有限的範圍/擊殺觸發效果，測試冷卻、祖先鏈、去重與效能。之後統一 DOT/動態實體/checkpoint，補齊52項既有回歸。保留全部環境/實機 gate 及既定爽感、流暢度要求。

## 2026-12-01｜V0.3 / LOG-0019｜有界範圍觸發與連鎖反應
- 分支 feature/v0.1-core；PR #2；基底 b5de9dc456e33bc5f49a67f70c4e7cedc1674ddb。P03-01 與 P01/P02 未完成項仍 DOING；本批實際觸發執行，不宣稱完整 CombatWorld 統一或 V0.3 驗收。
- PackArena 新增 optional ArenaTriggers（可信原型內容，最多32規則/32範圍技能），僅 player kill/critical 規則；範圍技能 ID 不得與主動技能衝突、半徑1–240、每次1–16目標、顯式 HitInput，使用 resolveHit，無相之力強制不爆擊。不是已接入技能石/傳奇 Build 的內容。每 tick fork 共用 TriggerScheduler，beginTick、接受施法時 openRoot，所有直接投射物/連鎖先結算，再 FIFO 執行觸發；同 root 及 ancestry 跨 tick 保留，投射物耗盡或角色死亡 closeRoot，與候選狀態一起提交。敵人傷害事件仍回傳，不進 player-only 排程。沒有觸發配置時無 scheduler 開銷。
- 以事件目標中心（可為已敗怪物）選擇活敵，格網預篩後中心距離排序再依 ID，同一 activation 去重且最多16目標；不同 activation 可重擊活敵，與直接 cast hitIds 分開；不額外扣主動施法成本。命中採原傷害引擎，實際 damage/kill，祖先規則預設禁止後代觸發，顯式 allowFromRuleIds 才允許，禁止同規則循環，深度最多4，冷卻至少6 tick；回傳 bursts 和各類 suppression，供未來表現/診斷。空範圍仍消耗已接受的觸發冷卻。暫定順序/目標上限/內容值，非正式平衡。
- TriggerScheduler 既有 tickEvents 預設1024不變，顯式上限擴至16384，arena 使用16384、每 tick 最多64 intents、每 root64。當前256在途投射物，每發每 tick 最多5 hit（3直擊＋2 chain）、64*16 area hits、每 hit最多4事件，player 排程事件上界9216，低於16384；敵人事件不進排程。不得默默丟棄已接受命中或傷害。新增500敵人、32規則同 tick 的 fixture：513命中、1027事件，grid/scan 完整輸出與 snapshot 一致，無事件超額回滾；此合成極端配置不是平衡玩法。 
- 實測 /mnt/data/spire-gems，Node22.16.0/tsc5.8.3。基底 arena.ts、arena.test.mjs、events.ts 雜湊核對與遠端一致；tsc -p packages/core/tsconfig.json PASS（12 TS 局部）；node --experimental-strip-types --test packages/core/tests/arena.test.mjs 40 pass/0 fail；全可用 core 最終114 pass/0 fail（107+7），node --test scripts/check-push-docs.test.mjs 10 pass/0 fail，共124項通過；累計176案例（166 core+10 tooling），52既有 core/damage/world/ailments/checkpoint 仍未重跑。新四檔 SHA: arena.ts 216eb2df2badf9ca9923cb8455f0bf958709cd06、events.ts 3a1f7375d0723aa80f696ba0580a3e5723f801a2、arena.test.mjs 64419749531c137fab264b85550c6946d88dba30、benchmark-arena.mjs 0aebe50ffeb850bac182657bccf9d0cff469e910，候選須核對。Node strip-types 實驗警告；首個 arena 測試 shell 最後 grep not ok 無匹配回1，測試本身40/40通過。
- benchmark-arena.mjs 新增 --triggers（保證爆擊的合成高頻三重投射物，單一 crit-nova，半徑70、16目標、fire20，預熱100/量測600 ticks）；scan/grid p95 ms：100怪0.810/0.416、300怪1.241/0.696、500怪1.434/0.841；命中及 burst 分別744/54、5150/99、5989/100兩模式相同。500 grid p99 1.082/max1.357。原無觸發場景重跑亦同命中數，詳見 BALANCE_RULES。非32規則fixture耗時、單次容器主機非跨版本嚴格比較，非FPS或長時間保證；目前仍有全狀態 JSON copy、scheduler fork、極密集候選排序開銷。
- 下一步：DOT/異常狀態與動態實體、arena checkpoint（包含仍在途 root/scheduler）與舊 CombatWorld 契約整合，正式技能石/裝備觸發編譯，持續等價/壓力測試。補齊52既有回歸；原1000投射物（現256上限）、10分鐘 soak、實機 p95/p99/input latency、瀏覽器/CI及內容 gates 保留。

## 2026-12-01｜V0.3 / LOG-0020｜持續傷害與異常觸發
- 分支 feature/v0.1-core；PR #2；基底 bf819837532066ee800077fe383f3149951e97fd。P03-01 與 P01/P02 未完成項仍 DOING。重用舊 ailments.ts（原 SHA 不變），本批不宣稱完整 CombatWorld 統一。
- ArenaTriggers optional ailments 以可信原型 skillId 配置1–3種不同 DOT specs；最多64項技能配置，驗證存在、種類、機率、強度與時間；僅 ignite/bleed/poison，控制類明確拒絕。存在配置才允許 dot-damage capability，使用 resolveStat 套用 dotDamage 詞綴一次及 dotFocus x1.5，noCrit 使非0機率成1。主動/連鎖/範圍命中存活敵人可施加，採 seeded chance；非正式技能石/裝備配置。直接技能傷害不重算。
- 以每目標 bucket 重用 addAilment 的最強單一燃燒/流血與20 poison cap，Arena 不再受舊全場64限制（舊 CombatWorld 的全局64不變）。每目標最多22，1024敵人理論22528 active DOT；使用原 dotDamage，火/混沌抗性、流血忽略護甲，護盾優先，無爆擊/命中事件。施加後下一tick開始，包含 endTick；due snapshot 依目標ID與實例ID排序，玩家移動/追擊/施法成本後、直接投射物前脈衝；新施加等下tick，已列入本tick due 的舊效果仍結算（若目標存活）。到期/死亡清除，角色死亡清空。快照包含 dots，尚非可還原存檔。
- DOT 每次脈衝新 root ID，保留原 skill/局部 castId/祖先路徑；只有致死 DOT batch 進入 arena player-only kill/critical scheduler，非致死 damage 仍完整回傳（未支援 damage-trigger）。致死 root 同tick執行FIFO後關閉，allowDot 明確 opt-in，祖先規則與冷卻/深度/循環限制延續。觸發範圍技能可對存活周圍敵人施毒，次tick結算；不是複製原怪的疊層/剩餘時間的獨立 spread 支援。每tick玩家排程事件原9216上界＋1024*2 lethal DOT events=11264，低於16384；非致死脈衝全數輸出不消費 scheduler event budget。根預算以每脈衝新 root 計，非跨 DOT 生涯共用。沒有無限制遞迴。
- 實測 Node22.16.0/tsc5.8.3；/mnt/data/spire-gems arena.ts/events.ts/arena.test.mjs 基底雜湊一致；找回原 ailments.ts hash 20e117cbccb8e1b6126206ed81d81dcadfd5633f，未修改該檔。tsc -p packages/core/tsconfig.json PASS（13 TS局部）；首輪47 arena cases pass（shell grep not ok 無匹配回1，測試本身通過），新增第8項後完整可用核心 node --experimental-strip-types --test packages/core/tests/*.test.mjs 122 pass/0 fail（114+8），node --test scripts/check-push-docs.test.mjs 10 pass/0 fail；共132通過，累計184（174 core+10工具），其餘52舊測試未重跑。新增8項測試涵蓋DOT時間/抗性/護盾/疊層/超64/生命成本相容原有回歸/觸發 opt-in/天賦/配置拒絕/移動怪群等價/再次施毒祖先防循環。Node strip-types 實驗警告。新 arena.ts SHA 99d25eae0d8c8e637098113c361594a6b6205bd0、arena.test.mjs af0d52ef10059940c1606d4b3b0697b9c1cee631、benchmark-arena.mjs fab8d77dce4e95ee78126ce0092489e91757b429，候選須核對。
- benchmark --dots 啟用保證爆擊、單範圍觸發、高頻三重投射物與30tick poison/ignite，每組100預熱+600量測。輸出 withTriggers 表示顯式旗標，--dots 本身亦啟用範圍觸發。100/300/500怪 scan/grid p95 ms 0.882/0.535、2.284/1.888、2.879/2.081；500 grid p99 2.491/max3.491，174811 DOT pulses、180800 total impacts、100 bursts，兩模式計數相同，詳 BALANCE_RULES。單次容器測試，與前版 workload 不同；非最壞情境、FPS、真實裝置、長時間記憶體證明。大量 DOT snapshot copy、每pulse event allocations需後續量測優化。
- 下一步：動態實體/召喚、控制異常、正式 Build 觸發/異常配置、arena checkpoint（含 DOT/在途 root/scheduler）與既有 CombatWorld 契約；先處理高密度 DOT 壓力和完整舊52回歸。所有1000投射物/10分鐘/實機 p95 p99、瀏覽器/CI/內容 gates 保留。

## 2026-12-01｜V0.3 / LOG-0021｜冰緩、冰凍與感電
- 分支 feature/v0.1-core；PR #2；基底 7e04ffa1f01a7be293a5f8e8958557d7e77798b9。P03-01 與 P01/P02 未完成項仍 DOING。本批先補齊控制異常，動態實體與召喚獨立下一批；不宣稱完整版本驗收。
- ArenaTriggers.ailments 每技能可配置1–6種不同的共用異常規格，沿用 validateAilment、addAilment；既有 snapshot dots 欄位暫保留名稱但包含全部六種異常（每怪最多25，舊 CombatWorld 不改）。DOT 專屬詞綴與 dotFocus 只作用傷害異常；控制強度沿用0.5上限。noCrit 的非0機率確定施加規則不變。dot-damage capability 僅在配置至少一種傷害異常時開放，不因控制配置誤報。
- 冰緩：追擊速度乘1-chill，攻擊結算時設定新冷卻 ceil(base/(1-chill))；不追溯既有冷卻/前搖。冰凍：普通怪停止移動與攻擊，成功施加立即取消待發前搖，當前攻擊階段及最多15個後續tick有效；endTick後15tick恢復期間不可重施，freezeReady=endTick+16。Boss flag 需 boolean，Boss freeze轉chill（原duration/magnitude），不取消前搖。感電：後續直接/連鎖/範圍命中以原 damageTakenMultiplier*(1+shock) 進既有 resolveHit，DOT使用共用 dotDamage 的 shock 參數；維持舊DOT不消費一般 damageTakenMultiplier 的規則。控制異常不產生 DOT pulse 或偽造傷害事件。命中先結算再施加，當tick後續命中可消費感電；移動已先完成，冰緩/冰凍從下一次移動生效。每怪最強單一控制，freeze不可刷新，死亡/到期清理，玩家死亡清空。
- 實測 Node22.16.0/tsc5.8.3；本地 arena.ts/arena.test.mjs/benchmark 基底 blob與遠端一致。首次 arena測試53 pass/1 fail，冰緩fixture誤把飛行命中提前一tick，修正測試預期為tick2命中、tick3/4減速、tick5恢復，未改規則。最終 tsc -p packages/core/tsconfig.json PASS（13 TS局部）；node --experimental-strip-types --test packages/core/tests/*.test.mjs 128 pass/0 fail（122+6），node --test scripts/check-push-docs.test.mjs 10 pass/0 fail；共138本輪通過，累計190（180 core+10工具），52較早測試仍缺檔未重跑。新增6項測試含冰緩/冰凍/恢復/前搖/Boss/感電/能力閘/100移動怪80tick精確scan-grid重播；既有非法freeze測試改成超強度非法規格。Node strip-types實驗警告。新 blob SHA arena.ts 2e8df5fc2b51cb4465efa1236b06e38c52bddb66、arena.test.mjs 7c99110f0a5f7109e28cec8f78e850410a5551cb、benchmark-arena.mjs 5a63b38ffcc0d355856f6eb01ce60f029d4555c0，候選核對。
- benchmark-arena.mjs --controls（含原--dots與單爆擊範圍觸發；主動額外shock .3/chill .25 30tick、freeze .5 15tick），100預熱+600量測，靜態高生命怪群。100/300/500怪 scan/grid p95 ms 1.073/0.713、2.878/2.283、3.250/2.383；500 grid p99 3.154/max6.738；兩模式 impacts 180800、DOT 174811、bursts100一致。完整數據見 BALANCE_RULES。與前批不同 workload、單次容器測試、非實機FPS/最大疊層/移動AI壓力/長時間測試；最大耗時仍有波動。
- 限制：只敵方異常、無免疫/抗性驅動施加/控制特效、無正式 gem/legendary配置；Boss只有flag非完整AI；snapshot尚無restore，舊dots欄位名稱與含義需版本化。逐tick JSON copy與每次status查詢可能在密集疊層增加開銷；尚未整合召喚/動態實體與完整CombatWorld。下一步：動態實體、召喚自主攻擊/死亡爆炸，正式Build異常觸發配置、arena checkpoint與效能回歸；補齊52較早測試。保留1000投射物（現256）、10分鐘soak、命名實機瀏覽器/CI與原內容gate。

## 2026-12-01｜V0.3 / LOG-0022｜召喚物與亡魂餘燼
- 分支 feature/v0.1-core；PR #2；基底 3928cd54d79df78aebf378f32e822a664983d833。P03-01 與 P01/P02 未完成項仍 DOING。先做一種可信原型召喚設定、動態友方實體與實際關鍵天賦，非完整技能石或動態怪物生成。
- ArenaTriggers.summon 可選單一 SummonSpec，驗證成本、時間、數量、攻擊及爆炸等數值，ID 不得撞主動或範圍技能。施放於玩家更新後位置，單次扣魔力（血之契約可轉生命成本），最多16隻，不足容量拒絕、不替換。每隻唯一 minion:ID、原 castId、生命、位置、到期和攻擊冷卻；使用 minionLife/minionAttackSpeed 及 minion/physical damage 詞綴一次，未配置拒絕 minion-stats；亡魂餘燼且有爆炸配置才支援 summon-death。召喚後下一tick才行動，攻擊ready時尋找240內最近活敵（ID tie），移動到攻擊範圍並攻擊，冷卻期間不移動。沿用格網與 resolveHit。玩家直接/範圍效果後、敵人攻擊前結算召喚物。
- 敵人追擊最近玩家/召喚物（同距離優先玩家、召喚物生成順序），前搖鎖定目標，失效/超距落空且耗冷卻；冰凍取消前搖及鎖定。召喚物暫無護甲/護盾。實際被敵人擊敗且亡魂餘燼啟用時，引發一次配置固定基礎火焰傷害、半徑內最近最多16活敵的範圍爆炸；自然到期或主人死亡不爆炸。攻擊及爆炸共用傷害解析/感電、獨立 root 與 minion source ID；爆炸不額外套用 minionDamage，仍待正式編譯。事件不進 player-only scheduler，無召喚異常、掉落歸屬或正式技能石。保留原 tick 候選狀態/原子提交。snapshot 加 minions/windupTargets，無還原。
- 實測 Node22.16.0/tsc5.8.3；本地 arena.ts/arena.test.mjs 基底雜湊與遠端一致。tsc -p packages/core/tsconfig.json PASS（13 TS 局部）；首輪 arena 60/60，新增實際天賦路徑與死亡/到期檢查後61/61。node --experimental-strip-types --test packages/core/tests/*.test.mjs 135 pass/0 fail（128+7），node --test scripts/check-push-docs.test.mjs 10 pass/0 fail；本輪145通過，52既有 core/damage/world/ailments/checkpoint 未重跑，累計197案例（187 core+10 tooling）。Node strip-types實驗警告。新 blob arena.ts 52f9eff5a59e20ae68a0a8b7f06ab3b497789d55、arena.test.mjs 7c27895822f14424726003d82ebd9372317c6d9f、benchmark-arena.mjs 9e36ddd26f74a3e3a526d77f50a8bd022c2b6eb0，候選須核對。
- node --experimental-strip-types scripts/benchmark-arena.mjs --controls --summons：原混合異常/單一爆擊觸發場景，每61tick以零成本召喚16隻、存在60tick、其餘tick高頻三重投射物。100預熱＋600量測；100/300/500 scan/grid p95(ms) 1.131/1.014、3.166/3.184、3.830/3.297；500 grid p99 3.932/max4.954，181486 impacts、172426 DOT、3152 minion hits、100 bursts，兩模式計數相同。300格網略慢。獨立500怪16召喚45tick精確輸出/狀態等價測試。單次容器靜態高生命怪群，無敵方攻擊/死亡爆炸壓測，不是跨版本等工作負載或FPS/長時間證明。
- 限制與下一步：正式召喚/異常/觸發 Build 配置、召喚歸屬/爆炸傷害詞綴、動態怪物波次/完整 arena checkpoint（含召喚/鎖定/DOT/root/scheduler），與舊 CombatWorld 契約整合。尋敵排序、敵人掃描最多16友方、JSON copy、峰值DOT和死亡爆炸壓力仍待優化/量測。無完整checkout與52早期回歸、1,000投射物（目前256）、10分鐘soak、實機/渲染/CI。所有原 gate 保留；P03-01仍DOING。

## 2026-12-01｜V0.3 / LOG-0023｜正式技能石連線與戰鬥效果編譯
- 分支 feature/v0.1-core；PR #2；基底 f5b6defd1fb15cb43adbdb5e92ec9ab65c691923。P02-02/03、P03-01 與 P01 未完成項仍 DOING，不宣稱完整 V0.3。
- gems.ts 新增 poison-on-hit/on-kill-burst/on-crit-burst 行為及 expandedGems()：venom/death-nova/crit-nova；原 starterGems() 2+3保留，擴充版2主動6輔助。沿用連線/顏色/等級/重複擇優/成本與傷害倍率。劇毒 cost1.2/direct damage0.9，兩種 nova cost1.25/direct damage0.9。數值暫定。未連線/未裝備不產生效果。
- build.ts 產生 arenaEffects（無新效果時 null），不需額外手寫原型配置。Venom base4 poison/tick 15tick、chance1，由 arena 套 DOT 詞綴及關鍵政策；nova base20 fire、spell/area tags、radius45、最多16活敵、冷卻6tick、不爆擊，編譯時套匹配 damage 詞綴及 dotFocus 0.65，避免重複加成。生成區域ID避開已裝備主動ID，最多32 rule/area及64 ailment entries，超限拒絕。events.ts TriggerRule.requiresSkillId 可選精確來源技能限制，舊規則相容；每顆 active instance 的 nova 只消費本技能事件，kill nova 可消費其 DOT kill，連線 venom 則爆炸再次施毒。區域技能及其DOT用獨立ID，不觸發原本 scoped 規則；不宣稱無限或多階段正式 nova chain，仍沿用 scheduler 原限制。觸發無額外施法成本。
- PackArena 自動使用可信編譯結果，存在 arenaEffects 時拒絕任何外部 prototype override，未配置仍保留既有測試/原型 summon。暫無正式召喚石與合併配置；正式 venom/nova 與手寫 summon 不能共存於同一次建構。預覽物件新增欄位，不是持久存檔；現有 type-only arena contract 依賴待架構收斂。
- 本地 /mnt/data/spire-gems Node22.16.0、tsc5.8.3、Git2.47.3；arena/build/gems/events 原 blob 與遠端一致；修改後 tsc -p packages/core/tsconfig.json PASS（13 TS局部），新增前135既有核心 pass。linked-effects.test.mjs 初次7 pass/1 fail（500怪 fixture 把座標放進life參數），修正fixture並新增實際拔石及DOT天賦測試後10/10；最終 node --experimental-strip-types --test packages/core/tests/*.test.mjs 145 pass/0 fail（135+10），node --test scripts/check-push-docs.test.mjs 10 pass/0 fail，本輪155通過，52較早 core/damage/world/ailments/checkpoint 仍未重跑，累計207（197 core+10 tooling）。Node strip-types實驗警告。六檔 SHA 候選須核對：arena.ts a2b3e7573bac45cbc8cf0c00c8432e22d6ba8ab8、build.ts 2e9c6699043619fa361fb39c38f3e44048e0af35、gems.ts 2d672ef62c57148eef11e84a4d4e87ac87a08b9b、events.ts 9ab430765991a43a34f7448719df5d86c6a37a0b、linked-effects.test.mjs e81d5805d993330f9a40dad75b23b77c671f6c24、benchmark-arena.mjs c03abad0d34f573733ff9dd5a78b041e25d0a512。
- 新增 benchmark --linked，正式 storm-bolt/chain/venom/crit-nova 四連、合成crit1/cooldown1，與 prototype flags 互斥，100預熱+600測量 ticks。100/300/500怪 scan/grid p95 ms 0.505/0.374、1.602/1.005、1.395/1.195；500 grid p99 1.402/max1.985，32980 impacts、30912 DOT、92 bursts；兩模式計數一致。300 grid max14.908ms需複測，原因未確定。獨立500怪90tick全輸出及最終狀態等價。單次容器靜態高生命測試，不同前批召喚workload，不是跨版本改善或實機FPS、最高疊層、1000投射物或soak證據。
- 下一步：正式 summon gem/統一生成配置、動態怪物/波次與版本化 arena checkpoint（含召喚、異常、在途根、scheduler）、召喚/掉落歸屬與舊 CombatWorld 契約。補齊52早期回歸；8主動16輔助、30詞綴及傳奇內容與全部實機/CI/環境gate仍保留。

## 2026-12-01｜V0.3 / LOG-0024｜正式召喚技能石與混合構築
- 分支 feature/v0.1-core；PR #2；基底 726ebfa63207bf10ff74a7f8c6393416f285e555。P02-02/03、P03-01 與 P01 未完成項仍 DOING，未提前標記任何完整 gate。
- gems.ts 新增非投射物 summon capability、顯式 SummonGemSpec 及擴充版 summon-wisp（紫、Lv3、2召喚、180ticks、成本7、冷卻30、生命20、物理傷害8、速度120、距離6、攻擊間隔10、死亡爆炸半徑35/火焰30）。數值暫定；擴充版3主動6輔助，starterGems 不變。召喚拒絕所有現有輔助，列為不相容；尚無召喚專用輔助。編譯最多一個裝備召喚主動，兩個拒絕；16活召喚上限保持。
- Build 產生統一 arenaEffects（召喚+既有中毒/nova），skills 保留召喚instance與預覽，projectiles=0、不爆擊。一次套用召喚生命、攻速、物理傷害及關鍵政策；死亡爆炸以 minion/fire/area tags 及 dotFocus penalty 編譯；PackArena 不重複套用已編譯的詞綴，原 prototype config 走舊路徑。summon manaCost 保留原成本供 runtime 血之契約轉換一次，skills 預覽為轉換後成本。正式配置不能被 prototype override。minion 攻擊/爆炸仍不進 player-only scheduler，未完成掉落歸屬；到期/主人死亡不爆炸，原 cap 及 AI 規則不變。
- 本地 /mnt/data/spire-gems Node22.16.0、tsc5.8.3；原 arena/build/gems blob 與遠端一致。tsc -p packages/core/tsconfig.json PASS（局部13 TS），既有145核心通過。新增6項後 linked-effects 15 pass/1 fail（錯以陣列index3找召喚而非 instance ID），修正查找並加實際死亡爆炸測試後17/17。最終 node --experimental-strip-types --test packages/core/tests/*.test.mjs 152 pass/0 fail（145+7），node --test scripts/check-push-docs.test.mjs 10 pass/0 fail；162本輪通過，52舊測試未重跑，累計214（204 core+10 tooling）。Node strip-types 實驗警告。已測新blob arena.ts fe34c3123ef0510f66f97ad5ee525347c0901497、build.ts 8ab4947f1a628fa4b1e0833c453b77f666fdac4f、gems.ts c181d34cce43abb2d0ed0486e5f0317799c9c6f7、linked-effects.test.mjs 6f8a65dddc8424ac297b0465e9a70738fc93b90b、benchmark-arena.mjs 2e15272a0825f879d04755d3a4ab243b641bd9d0，候選須核對。
- benchmark --mixed 合成高頻 storm-bolt/venom/crit-nova/summon-wisp、每30tick正常召喚，100預熱+600量測。100/300/500 scan/grid p95 ms .589/.499、.873/.827、1.058/1.129；500 grid p99 1.465/max2.448、16330 impacts/14647 DOT/706 minion hits/92 bursts，計數一致；300 scan max9.375ms。獨立500怪90tick精確 replay。500 grid p95略慢；單次靜態容器測試，不包含敵方攻擊/死亡爆炸壓力、最高疊層、1000投射物、實機FPS或soak，與前批負載不同。
- 下一步優先動態敵人/波次生命週期與版本化 arena checkpoint（含在途根/召喚/異常/排程），再高塔循環、歸屬/掉落及剩餘正式內容。補齊52較早回歸，所有實機/CI/環境及8主動16輔助/30詞綴/傳奇 gate 保留。

## 2026-12-01｜V0.3 / LOG-0025｜完整核心回歸基準
- 分支 feature/v0.1-core；PR #2；基底 ccb9a129b074124b3b98b0f7ccf6e9c926f4a5fb。依使用者要求，本批暫停新功能，先清除52項舊核心未回歸事項；不修改遊戲程式、測試預期或平衡數值，P01/P02/P03-01 原未完成狀態不變。
- 本地 /mnt/data/spire-gems 原工作區補回 world.ts（0ed8a61122f49daad251957e7ff74fba17b71c6e）及五個原始測試檔：core.test.mjs（951e20a5a7098802c2fe5326fd7e480017ee89c8）、damage.test.mjs（1d452611b4e6b97bed32da9b1c4eb5749423281f）、world.test.mjs（8a67749fac0dfd6b20f43e8ea81aa537872a16c0）、ailments.test.mjs（b0a55614443ffac86e1cd7926ef4b784bf1b32b0）、checkpoint.test.mjs（d336fe04b2d9b4843b1b2552a9f9e58186665699）。以固定基底內容重建，git hash-object 全數一致。根 package.json 亦還原成遠端 f2ec0834afa5d5b3c785212f1ff1a25820569a57（原本本地為最小 type:module）。重新核對14個 core TS、13個 core test、tsconfig、根package.json、3份scripts及pre-push，合計33個 blob 均與固定遠端基底相同（首輪一次查詢超出工具呼叫上限，改分兩批17及16份成功核對）；本地為重建的測試工作區，非完整 git clone，無聲稱所有 repo metadata 或文件均已下載。
- Node22.16.0、全域 tsc5.8.3、Git2.47.3。先執行 node --experimental-strip-types --test packages/core/tests/{core,damage,world,ailments,checkpoint}.test.mjs：52 pass/0 fail/0 skipped/0 cancelled/0 todo（8+9+11+12+12）。隨後在相同工作區執行 npm run typecheck PASS（全部14個TS，非局部）；npm run test：204 pass/0 fail/0 skipped/0 cancelled/0 todo；npm run test:push-docs：10 pass/0 fail/0 skipped/0 cancelled/0 todo。完整回歸214/214；前述52獨立測試包含於204，不重複計入。13核心檔分布：core8、damage9、events12、world11、ailments12、checkpoint12、talents12、prototype-talents12、gems12、equipment15、build11、arena61、linked-effects17。沒有測試失敗或修改測試條件。Node strip-types 實驗警告仍在。
- 本批只提交文件，確認早期回歸欠項歸零；新增日後每批核對完整測試清單及執行數量、完整 typecheck/core/guard 檢查的工作流程，不再累積未跑回歸，遇失敗或缺檔先處理並記錄，不宣稱完整驗收或自動CI。保留原歷史紀錄。
- 限制：完整現有依賴無需安裝的核心測試已通過，不等於全部功能已完成或無任何 bug。舊 CombatWorld checkpoint 測試通過，不代表新 PackArena durable restore 已實作；本輪未重跑效能 benchmark，1000投射物、10分鐘soak、實機FPS、輸入延遲、Phaser/React/Vite、lockfile、lint/build/Playwright/CI、正式內容與平衡 gates 仍未完成。未重新嘗試 npm registry。 
- 下一步：P03-01 動態敵人與波次生命週期，再版本化 arena checkpoint 與高塔循環；每批完整回歸，基準214項加新增測試。原核心優先、爽感與流暢度要求保留，不合併 main。

## 2026-12-01｜V0.3 / LOG-0026｜動態怪物與波次生命週期
- 分支 feature/v0.1-core；PR #2；基底 955a03696e79cf9583251bdff4de4eec6478d0d9。依 LOG-0025 恢復完整回歸後繼續 P03-01；未提前完成 P01/P02/P03-01 或 P04-01 gate。
- PackArena 新增可選第七參數 ArenaWavePlan：maxAlive 1–1024、非空有序 wave，delayTicks 0–1000000，所有初始與未來怪物使用原驗證、全場ID唯一、每批與初始皆符合容量、總數含初始與未生成最多1024，可信設定複製一次。候選 tick 起始最多加入一完整批，達排定時間或已無活怪且容量足夠才加入；第一波相對tick0，其後相對上次實際生成。容量不足延後、不拆批不跳過；清空後下一tick立即生成，無固定空場等待。新怪同tick進入原移動/格網/命中/AI，原投射物、異常、召喚、資源及冷卻延續。預定座標由可信配置指定，未實作種子樓層組成、安全距離或出場預警。
- State 加 wave cursor，snapshot/step 提供 WaveProgress（phase,total,spawned,defeated,alive,pending,nextWave從0計數,totalWaves,nextDueTick為預定非保證時間），step 回傳 spawnedEnemyIds。必須無待生成、無活怪且玩家活著才cleared；死亡優先，停止再生成。clear終止後續tick、取消在途投射物/roots/召喚與敵方攻擊計時，不重新計算傷害/獎勵。保留死怪資料至單場結束，總數有界。靜態非波次模式原行為保留。生成與整tick原子提交，失敗游標/ID不前進。尚無可還原arena checkpoint、永久獎勵或樓層切換。
- 本地 /mnt/data/spire-gems Node22.16.0、tsc5.8.3、Git2.47.3；33個基底 blob 與 LOG-0025 已驗證遠端清單一致（本批基底僅文件改動），初始 npm run typecheck PASS、npm run test 204/204、npm run test:push-docs 10/10。新增實作首輪 tsc 報 waveTotal 推斷為 literal 0，明確 number 型別後修復。8新測試：快速清怪、計時重疊/容量延後、全域ID與可信資料複製、整tick回滾、跨波穿透/根ID、死亡停止、clear關root及召喚、500怪五批90tick完整grid/scan等價與容量。arena test 69/69；最終 npm run typecheck PASS（14 TS全部）；npm run test 212 pass/0 fail/0 skipped/0 cancelled/0 todo；npm run test:push-docs 10 pass/0 fail/0 skipped/0 cancelled/0 todo。共222/222（204舊+8新+10工具），無待回歸，Node strip-types實驗警告。新 arena.ts blob d6e050d7fe91a6bee6fc4f4df94e10e058b663fa、arena.test.mjs afd39cbcb526ea59c18b5165e693522442fefb15，候選須核對。
- 執行未修改的 node --experimental-strip-types scripts/benchmark-arena.mjs --mixed，100預熱＋600量測，100/300/500靜態混合怪 scan/grid p95 ms .555/.553、.780/.784、1.090/1.083，500 grid p99 1.158/max1.553，300 grid max23.090ms原因未確認。500怪16330 impacts/14647 DOT/706 minion hits/92 bursts兩模式相同；詳 BALANCE_RULES。另500移動怪五波fixture實際全部生成，90tick精確等價，不是全清或動態波次耗時測試。單次靜態無畫面結果非FPS、非跨版本嚴格加速；死怪保留與逐tick複製、波次峰值及長幀待進一步量測。
- 下一步優先版本化 arena checkpoint（計畫身份/波次游標/活死/在途root/召喚/異常/scheduler）及高塔種子生成與樓層循環、歸屬與獎勵。所有正式內容、1000投射物、10分鐘soak、實機、CI與環境gate保留；每批完整回歸222基準加新增。未重試npm registry、不合併main。

## 2026-12-01｜V0.3 / LOG-0027｜空間戰鬥檢查點與直接還原
- 分支 feature/v0.1-core；PR #2；基底 c44a46610fe11157994deca0a35700954aab3e6f。繼續 P03-01，先完成 arena completed-tick checkpoint，未提前標記 P01/P02/P03/P04 完整 gate。保留舊 CombatWorld。
- PackArena.exportCheckpoint(contentVersion) 回傳 canonical JSON（schemaVersion1、kind pack-arena、明確內容版本、contentKey、state、scheduler），在 constructor 一次產生可信內容身份（Build/起點/依ID排序初始敵人/seed/有效觸發與異常召喚設定/波次計畫）；非逐tick額外序列化。restoreCheckpoint 接收相同可信定義，建立新 arena、比對內容並直接還原，不重播歷史。grid/scan 可切換不列內容身份，其餘內容及波次順序精確匹配。保存玩家資源/位置、敵人生死與位置、波次游標、RNG/ID、在途投射物及cast hitIds、召喚、敵人前搖鎖定、異常與freeze恢復、冷卻和完整scheduler。驗證原始狀態 keys、數值/容量、波次已生成前綴、敵人不可變定義、技能/目標/根/異常規格與疊層、活躍分配ID衝突及初始/終止條件；失敗不修改來源戰鬥。允許已消失召喚物的既有鎖定（後續miss），不偽造重新攻擊。
- events.ts restoreBoundary 新增 optional arenaRoots，精確配對在途 cast roots 與計數，保留冷卻/seen/last IDs；可在根尚未有事件或最新根晚於最後事件時還原，舊 CombatWorld 無根契約保留。checkpoint.ts parser 支援明確字元上限，原預設2M不變；arena 16,000,000 UTF-16字元上限、超限拒絕不截斷，為暫定設計。不是防竄改簽章或完整歷史可達性驗證；最大異常疊層存檔大小與同步save/restore latency尚未量測。無 IndexedDB、自動存檔、關閉瀏覽器實際恢復、永久角色/獎勵原子交易或舊版遷移。
- 本地 /mnt/data/spire-gems Node22.16.0、tsc5.8.3、Git2.47.3，14 TS/13核心測試檔；原 arena/events/arena.test blob 與基底一致，未修改的28個程式/測試/設定/工具 blob 對照前基準一致。原始 npm run typecheck PASS、npm run test 212/212、npm run test:push-docs 10/10。第一輪新增前212核心回歸通過；8新增 arena測試後77/77，最後加入正式混合 Build還原測試。最終 npm run typecheck PASS（全部14 TS），npm run test 221 pass/0 fail/0 skipped/0 cancelled/0 todo，npm run test:push-docs 10 pass/0 fail/0 skipped/0 cancelled/0 todo；共231/231（212舊+9新+10工具），無待回歸。Node strip-types實驗警告。
- 九項新增：初始/無事件在途root及穿透去重冷卻每tick保存、跨波與clear、混合異常/召喚/鎖定80tick反覆還原、死亡終止、版本/內容/格式/大小拒絕、資源/游標/防禦/投射物/root錯誤拒絕、異常/召喚/目標/冷卻錯誤拒絕、500移動怪五波/16召喚設定90tick中途還原並跨grid/scan精確比對、正式混合Build及換Build拒絕。測試未重播歷史還原。
- 已測5檔 blob：arena.ts fe68199ae5dce64150e6e539ca5c1e4b630d1b7c、events.ts f6f9e7004dea0ad0258041151cefd00bc2dfc75f、checkpoint.ts c179f579cfbf0cda960ffd09bcd8c86904f29d7c、arena.test.mjs 57cada8acacebbc2dc3805ad09db9af70f05629e、linked-effects.test.mjs 54fcc247e79e588623ebe8ea0d5031cba8be35d5。未發布的程式候選 d4267b5d77b1b5c8b3165d7a2b9d8a6a07575451 五個blob已與本地hash完全一致，正式分支更新前再次核對包含雙文件的候選；不發布無日誌程式提交。
- unchanged --mixed 靜態合成效能：100/300/500 scan/grid p95 ms .721/.623、.941/.805、1.126/1.110；500 grid p99 1.493/max1.964ms，16330 impacts/14647 DOT/706 minion hits/92 bursts 兩模式相同。300 grid max1.327ms，先前23.090ms尖峰本輪未重現，原因未知；詳 BALANCE_RULES。單次無畫面，未包含save/restore時間，非實機FPS/長時間/最大疊層證據。
- 下一步種子高塔樓層組成、波次循環與通關/死亡轉移、擊殺歸屬及永久獎勵；P03-01 剩餘更多AI/碰撞/完整驗收仍保留，P04-01 待進入實作。每批231基準加新增完整回歸；所有正式內容、1000投射物、10分鐘soak、真實裝置、CI、環境與持久化gate保留，未重試npm registry、不合併main。

## 2026-12-01｜V0.4 / LOG-0028｜種子高塔與20層挑戰循環
- 分支 feature/v0.1-core；PR #2；基底 9ba2e148e9a3930ad7508c57205b604e4d9ccf18。P04-01 從 TODO 進入 DOING；P04-02 先行 in-memory death/restart 子項，永久存檔未完成，標 DOING；P03-01 與原 P01/P02 剩餘 gate 保留。新增 tower.ts、tower.test.mjs、核心 package export ./tower；不改舊戰鬥權威。
- generateTowerFloor(runSeed,floor) 驗證 uint32 與1–20F，floor-derived Mulberry32，先抽獨立 combatSeed，再生成怪群，前層 RNG 消耗不影響後層。總數含精英/Boss：1–5F 20–40每層+5、6–10F 40–80每層+10、11–20F 80+floor((F-11)*70/9) 至150；maxAlive 32/48/64，batch10/16/20，首波立即後續45 tick，原清空加速。種子角度與半徑形成群聚，距初始原點約104–176單位，非移動中玩家的安全出場保證；暫無生成預警、避讓或障礙。普通/4F起較慢重甲/11F起高速近戰數值配置，5/15F精英、10/20F Boss 為最後一批最後一隻；可和前波重疊，沿用現有追擊前搖與Boss冰凍降級，非兩個完整獨特Boss/遠程/衝刺/多階段內容。數值均暫定，TOWER_CONTENT_VERSION=tower-prototype-v1。
- TowerRun：preparation→fighting→floor-cleared→advance至下一層preparation，20F完成；只接受準備期可信 compiled Build，fresh arena 每層滿資源（暫定安全期恢復），不允許戰鬥中換裝、未清跳層、非終止重開。step 只消費 PackArena 已提交結果/事件，最高通關只在清場時更新；死亡停止、明確 restart(seed) 進1F並runNumber+1，保留同實例最高通關。player/minion 對敵人實際 kill 計入 per-floor ownedKills，無獎勵發放、永久歸屬ledger或原子交易。每tick不額外完整 snapshot；snapshot 由呼叫者顯式讀取。無 TowerRun持久化、跨session保留或自動存檔，舊 PackArena checkpoint API不改。
- 本地 /mnt/data/spire-gems Node22.16.0、tsc5.8.3、Git2.47.3，原33個 source/test/config/tool blob hash 符合已驗證的 LOG-0027 基底清單，完整 npm run typecheck PASS（14 TS），npm run test 221/221、npm run test:push-docs 10/10。新增9項後首次型別檢查通過但Node strip-only不支援constructor parameter property，改成明確readonly欄位及賦值；tower單檔最終9/9。最終 npm run typecheck PASS（15 TS），npm run test 230 pass/0 fail/0 skipped/0 cancelled/0 todo（221+9，14個測試檔），npm run test:push-docs 10 pass/0 fail/0 skipped/0 cancelled/0 todo。共240/240，無未回歸。Node strip-types實驗警告。測試含 seed/floor邊界、獨立生成/隔離、20層數量/ID/容量/距離、精英/Boss配置、非法狀態轉移、實際1–20F全怪清除、2F死亡回1F保留最高、1F完整scan/grid等價、召喚擊殺歸屬摘要。全20F測試採合成高強度10000傷害/冷卻1/life mana1e6與測試自動瞄準，不是實際遊戲平衡或遊玩耗時證據。
- 實測新檔 blob tower.ts dae472e888d13edbfe305315e4c197d21fa9a5e1、tower.test.mjs 59f28baf8a44a57830b25eddb33a27027eef4261、packages/core/package.json 458ac0cb2f795584dd3764198e0654cc2cc273bf；候選須核對。
- 未修改 --mixed benchmark 重跑，100預熱+600測量，100/300/500靜態怪scan/grid p95 ms .528/.441、.832/.883、1.126/1.101；500 grid p99 1.446/max13.164，16330 impacts/14647 DOT/706 minion hits/92 bursts兩模式一致，300 grid p95略慢，峰值原因未知。詳 BALANCE_RULES，非高塔效能量測/實機FPS/最大負載/長時間證據。
- 下一步補真實怪物機制（遠程、衝刺、精英/Boss特徵、出場安全與預警）及 tower versioned checkpoint/永久profile、擊殺獎勵與原子去重，維持戰鬥爽感與不跳層；每批240基準+新增完整回歸。所有原P03-01碰撞/AI、8主動16輔助、1000投射物、10分鐘soak、實機/CI/環境及持久化gate保留；不合併main，未重試npm registry。

## 2026-12-01｜V0.4 / LOG-0029｜遠程與衝刺怪物及攻擊預警
- 分支 feature/v0.1-core；PR #2；基底 90e6ed53061f88c48491eddb876a60db89605173。P03-01、P04-01/02 等原未完成項仍 DOING。本批優先遠程與衝刺真實行為及高塔配置，不提前宣稱完整兩個 Boss 或版本驗收。
- EnemyAI optional attackPattern ranged/dash（radius1–64、range<=240、windup>=3）。沿用最近玩家/召喚鎖定、前搖停止追擊；特殊攻擊開始時只複製 x/y 到 attackPlans，EnemyAction.telegraph 回傳 kind/from/to/radius/resolvesTick/targetId。遠程在鎖定點延遲圓形判定（非飛行彈）；衝刺按固定線段到目標當前中心距離判定並實際移動至原終點，即使落空也移動。只傷害原鎖定目標、不掃所有友軍、不重瞄、鎖定召喚已消失則miss，原物理傷害/護甲/護盾、冰緩冷卻、每次最多一次hit及miss冷卻保留。冰凍/死亡/終止清理警告和鎖定；後發召喚死亡爆炸殺死已行動怪物亦清除警告。衝刺後舊格網失效，本tick其後爆炸候選走scan，下一tick正常重建。不含身體碰撞、相對移動掃掠、逐幀衝刺動畫、多目標傷害或敵方飛行投射物。
- PackArena schema v2 保存 attackPlans，驗證與special windup keys一致、點座標/範圍、尚待結算時間、活敵參照及終止清理；v1無此欄位且相同可信內容、無特殊攻擊的狹義遷移為空map，測試重建v1格式並驗證還原。新特殊攻擊不能冒稱v1；不是全面內容遷移。塔內容 tower-prototype-v2，保留種子draw/樓層數量/波次容量及速度profile，1–4F近戰，5F遠程精英，6F起普通遠程（i%5==0），10F遠程Boss，11F起非遠程普通高速profile或i%5==1衝刺，15F衝刺精英，20F衝刺Boss；暫定數值見 TOWER_SYSTEM。兩Boss形態不同但仍無專屬多招/血量階段；原版樓層內容不靜默當新版載入。
- 本地 /mnt/data/spire-gems Node22.16.0、tsc5.8.3。基底 arena.ts fe68199ae5dce64150e6e539ca5c1e4b630d1b7c、tower.ts dae472e888d13edbfe305315e4c197d21fa9a5e1、arena.test.mjs 57cada8acacebbc2dc3805ad09db9af70f05629e、tower.test.mjs 59f28baf8a44a57830b25eddb33a27027eef4261；列出15 TS/14核心測試檔案hash清單，基底完整 npm run typecheck PASS、npm run test 230/230、npm run test:push-docs 10/10。首次整合回歸229 pass/1 fail，20F衝刺敵人與玩家重疊造成原測試自動瞄準零向量而clear timeout；只修正自動瞄準遇重疊改成有效方向，不改全怪清除或tick上限。另新鎖定測試最初237 pass/1 fail，預期冷卻結束早一tick，修正fixture並測試兩種攻擊。另修正special aim只複製x/y，避免minion物件多餘欄位。
- 最終 npm run typecheck PASS（15 TS）；npm run test 238 pass/0 fail/0 skipped/0 cancelled/0 todo（230舊+8新）；npm run test:push-docs 10 pass/0 fail/0 skipped/0 cancelled/0 todo，完整248/248，無待回歸。新增7 arena+1 tower：遠程命中/閃避/護盾/冷卻、衝刺線段及落點、冰凍死亡取消、v2存檔/錯誤拒絕/v1格式相容、配置拒絕、召喚鎖定/到期不重瞄與存檔、100移動特殊怪+16召喚配置90tick完整scan/grid等價、塔樓層行為配置；重新實際1–20F全清。Node strip-types實驗警告。四個已測blob arena.ts b2fe5e1ace5cff207c81babd7dd1286df3e4104d、tower.ts 69b66f1306eb0b4529a91679d986e3f14701b57c、arena.test.mjs 907ef72857fed884d9f8839c2fa11b5498c39813、tower.test.mjs 9a27038c7840fa101585186d53605d7dbd82ba51；未發布候選 3065f5795931bf9e7e8713ea2e3cbb454294bfc7 四檔核對一致。
- unchanged --mixed static benchmark 100預熱+600量測：100/300/500 scan/grid p95 ms .607/.439、.781/.804、1.110/1.183；500 grid p99 1.521/max21.327ms，16330 impacts/14647 DOT/706 minion hits/92 bursts兩模式相同。500 grid p95略慢且偶發峰值未解決；詳 BALANCE_RULES。測試不含特殊怪AI、衝刺峰值、存檔延遲、最高疊層、實機FPS/長時間；100移動特殊怪等價測試非計時。
- 下一步優先兩Boss專屬多招/血量階段、精英能力與安全生成/警告、tower checkpoint/永久profile/獎勵，再完整內容與平衡。每批248基準加新增完整回歸，所有P03-01剩餘AI/碰撞、8主動16輔助、1000投射物、10分鐘soak、實機、CI及持久化gate保留；不合併main，未重試npm registry。

## 2026-12-01｜V0.4 / LOG-0030｜兩種 Boss 專屬技能輪替與半血階段
- 分支 feature/v0.1-core；PR #2；基底 570d3eb4d9c502756191aad7a96708f6d86e4af9。P03-01、P04-01/02 等未完成項仍 DOING。本批完成兩種實際可執行 Boss 原型，不宣稱平衡/實機或完整gate。
- 新增可信 bossKit guardian/abyss，只允許 boss:true、不得同時配置一般attackPattern，限制傷害避免倍率溢出；constructor 保存原生命供半血門檻。guard mark/pulse、半血wide/pulse；abyss dash/dash/pulse、半血frenzy/frenzy/eruption。每次開始預警遞增rotation turn，當下life<=原life/2選後續技能，不重設序列，不改已鎖定招式；招式有各自範圍、追擊距離、前搖、冷卻、傷害倍率（詳COMBAT_RULES）。10F守衛初始shield為round(life*.3)，可破且不重充，不強制無敵/回血。20F深淵領主兩次各自預警衝刺與脈衝、低血量加速強化。塔內容v3，保留樓層數量、種子draw、波次與非Boss配置；精英仍為前批遠程/衝刺，安全生成及正式命名/數值驗收尚待完成。
- Boss 特殊警告鎖定座標/技能 ID、附 allTargets；圓標記/自體脈衝/衝刺線段以結算時玩家與各存活召喚物中心判定，每個目標一次，依玩家再召喚物穩定順序，最多17目標，單一 root；共享 resolveHit/護盾/護甲/事件，命中回傳targetId。普通遠程/衝刺仍單鎖定目標。衝刺移至原終點且失效grid；脈衝以警告時Boss中心，幾何不重新瞄準；空範圍miss也耗冷卻，冰緩延長冷卻。整個區域先結算，再處理亡魂餘燼，主人同次死亡不觸發。死亡清理警告/輪替資料，仍沿用Boss冰凍降級。沒有相對移動掃掠、身體分離、渲染預警或正式平衡。
- PackArena 有bossKit才採schema3及bossTurns，attackPlans加moveId；檢查活動怪參照、計數、允許輪替/低血量條件、待結算時間、幾何與終止清理；原無kit內容仍schema2與狹義v1兼容。保存直接還原，未證明全部歷史可達性或全面版本遷移。塔內容版本tower-prototype-v3，舊版不同Boss定義不可靜默當新版載入。
- 本地 /mnt/data/spire-gems Node22.16.0、tsc5.8.3；列出15 TS、14核心測試及設定/工具blob清單，四個基底改動檔hash與遠端LOG-0029一致。基準 npm run typecheck PASS、npm run test 238/238、npm run test:push-docs 10/10。新增8 arena+1 tower共9項，首輪7新測試的arena/tower合計101/101，追加兩項後最終 npm run typecheck PASS（15 TS）、npm run test 247 pass/0 fail/0 skipped/0 cancelled/0 todo（238+9）、npm run test:push-docs 10 pass/0 fail/0 skipped/0 cancelled/0 todo；257/257，無待回歸。舊塔攻擊形態測試更新為實際bossKit配置，保留原1–20F全怪清除/死亡回1F及全部其他測試。新測試涵蓋守衛護盾實際受傷/輪替、兩種半血切換及不修改警告、區域全友方傷害/躲避/同root、schema3中途還原與非法欄位拒絕、死亡取消、深淵正常輪替及脈衝閃避、同次死亡抑制召喚爆炸、塔配置。全塔clear仍使用合成強力Build，非正常遊玩難度證據。Node strip-types實驗警告。
- 四個已測blob：arena.ts e5af548a67c4668e23f2912b9663d02f120b6b9d、tower.ts fb0c1e9ffddf6d2b03d4322e6c0b217e3280fe78、arena.test.mjs 12ab0d8e95f4de602b392f39387f20ea5c7084ca、tower.test.mjs 2bfc32fba26077c5bd46a789a8ba848574eb3161；未發布候選 bf1da035880c8629c0b267247c1ce61fe580442e 四檔核對一致。
- unchanged --mixed static benchmark 100預熱+600量測：100/300/500 scan/grid p95 ms .653/.485、.787/1.352、1.237/1.186；500 grid p99 1.590/max2.391ms，16330 impacts/14647 DOT/706 minion hits/92 bursts兩模式相同。300 grid較慢，前次尖峰未重現但原因未知。詳BALANCE_RULES，非Boss實際計時/實機FPS/最高疊層/1000投射物/soak證據。
- 下一步精英專屬能力、安全生成與出場警告，tower checkpoint/永久profile及獎勵原子去重，再正式內容與平衡。每批257基準加新增完整回歸；全部原AI/碰撞/內容/實機/CI/環境/持久化gate保留，不合併main，未重試npm registry。

## 2026-12-01｜V0.4 / LOG-0031｜精英能力與安全波次預警
- 分支 feature/v0.1-core；PR #2；基底 14701fee17d028e1edbabe3651b33d1d043ec915。P03-01、P04-01/02 等原未完成項仍 DOING。本批完成精英與安全生成原型，保留全部原驗收。
- 新增 eliteKit ward/raider，非Boss且不得混合普通attackPattern/bossKit；共用原有輪替、多目標預警/傷害、召喚死亡處理，舊bossTurns命名亦用於精英。5F ward mark/pulse、初始可破shield round(life*.25)；15F raider dash/pulse。無半血變招；普通冰凍仍取消前搖。名稱及數值暫定，詳COMBAT_RULES。塔內容v4，保留種子組成/數量/波次容量及Boss。
- ArenaWavePlan.spawnSafety可選 minDistance8–120/warningTicks3–60。高塔全20層配置48/9（0.3秒）。移動後檢查時間或清場及容量，先產生固定預警（waveIndex/resolvesTick/依ID排序座標）；到期重新檢查玩家中心距離>=minDistance+怪物半徑。若任一不安全，從原配置重算安全位置並重新預警，必要時沿x朝世界內側位移minDistance+radius+16並有限y分布；不耗RNG、不漏怪、不跳過。全安全才按預警點生成，當tick不追擊或攻擊，仍可被玩家命中；後續波次delay從實際生成計算。清怪後下一tick立即開始警告，而非立即出怪。死亡取消預警但保留待生成數；輸出及snapshot隔離。僅安全策略波次生效，不保證初始怪、召喚物安全、之後距離、身體分離或障礙；反覆追著預警區可能持續延後，須實機調整節奏與防停滯策略。
- PackArena啟用spawnSafety才使用schema4，保存警告並驗證波次、時序、ID、座標、終止狀態及可信內容身份；非安全配置沿用schema3/2/狹義1，非完整歷史可達性/跨版遷移。未整合渲染、tower envelope、永久profile或儲存交易。
- 本地 /mnt/data/spire-gems Node22.16.0/tsc5.8.3；四個改動檔基底hash符合LOG-0030；其餘31份核心/測試/設定/工具blob與固定遠端一致（合計35個測試相關blob，未核對core package metadata）。基準 npm run typecheck PASS、npm run test 247/247、npm run test:push-docs 10/10。首次新增程式型別檢查發現warning position narrowing不符Vec，改成明確座標型別驗證，通過；既有塔精英attackPattern斷言改為實際eliteKit，未降低全塔清除條件；既有247核心全通過。新增7 arena+1 tower：安全距離與出場tick、重預警/資料隔離、schema4跨grid/scan重播/錯誤拒絕、死亡取消、世界邊界/配置拒絕、兩精英實際輪替/冰凍、還原/不相容配置、全塔安全策略與精英配置。最終 npm run typecheck PASS（全部15 TS），npm run test 255 pass/0 fail/0 skipped/0 cancelled/0 todo（247舊+8新），npm run test:push-docs 10 pass/0 fail/0 skipped/0 cancelled/0 todo；265/265無待回歸，原1–20F全清合成強Build及死亡回1F測試仍通過，非正常Build平衡證據。
- 四個已測blob：arena.ts d4990285f136fd6893122e82db9bc7271f647c24、tower.ts 468435a3b6ca95a14d874857eaabeb9858e923c2、arena.test.mjs 96e8ea2946f23e30f4e839499dd0ca2463c01efb、tower.test.mjs e146b08cce43748c5df610fd718c4ad9aca04402；未發布候選 dc5a3d988e83d0031f83ee6856fc5d5796483942 四檔核對一致。
- unchanged --mixed 100預熱+600量測：100/300/500 scan/grid p95 ms .686/.697、.796/1.053、1.061/1.095；500 grid p99 1.179/max1.750，16330 impacts/14647 DOT/706 minion hits/92 bursts兩模式相同。三組grid p95略或明顯較慢；100 scan max14.680ms原因未確認。詳BALANCE_RULES。單次靜態無畫面不含精英/安全波次計時、存檔延遲、最高疊層、實機FPS/1000投射物/soak。
- 下一步 tower versioned checkpoint（準備/戰鬥/清場/死亡/完成及highest/當層Build）、永久profile與擊殺獎勵原子去重，逐步進入P05-01。維持P04-01原平衡與低層節奏/實機驗收，P03-01碰撞/AI、內容數量、持久化、CI與環境gate皆保留。每批265基準加新增完整回歸，不合併main，未重試npm registry。

## 2026-12-01｜V0.4 / LOG-0032｜使用者確認生存與無死亡養成
- 分支 feature/v0.1-core；PR #2；基底 9ed2d131ed14ac50f0d88fb59f2d6866ec7563a5。使用者確認四系統納入：生存意志、主動撤退、高塔回溯刷怪、永久生存精通。新增 P04-03 TODO，P04-02仍 DOING，P05-01/02、P06-01、P07-01追加驗收。新增 docs/SURVIVAL_SYSTEM.md，相關規格與計畫/狀態同步。
- 設計細化：死亡仍回1F並只重置連續增益、不扣已提交永久成長；撤退保留streak，安全階段可立即撤，戰鬥中須可中斷安全撤離；同一streak不可重複累加已計數樓層。回溯僅已清的本次攀塔樓層，重刷後逐層前進，不跳層；重刷正常可獲縮放收益，里程碑一次性。累計死亡只作統計，永久精通可在後續無死亡挑戰取得。數值、撤離時間、等級差區間及獎勵上限為待驗證提案。
- 本批純規格，沒有改程式、測試、存檔或內容版本。當前容器無原始完整checkout；未執行 npm run typecheck、npm run test、npm run test:push-docs；LOG-0031 265/265為上次基準，非本批重跑。不合併main，不宣稱功能可用。
- 下一步仍為P04-02 versioned tower checkpoint/profile/reward ledger；預留streak、重刷encounter ID及精通欄位，之後P04-03狀態機，再P05-01收益/精通。所有原測試、平衡、實機與存檔gate保留。

## 2026-12-01｜V0.4 / LOG-0033｜使用者確認 V0.5 永久養成規劃 2.0
- 分支 feature/v0.1-core；PR #2；基底 11fb85baf896cbdc713dcfbe6fad16a47b73bc1c。採用先前十一工作包提案，新增 docs/PROGRESSION_PLAN_V2.md；P04-02a/b、P05-01a–f、P05-03 可追蹤，P04-03 與 P05-02 保留，P06-01 依賴新增整合驗收；不刪除父任務或原 gate。
- Profile / Survival State / Run / Ledger 四邏輯區塊同一原子交易；不預先限定四個實體表。生存週期跨撤退保留、死亡才重置；經驗、掉落四維、技能石獨立、工坊與生存精通依序整合。新增 XP/資源每分鐘與卡關恢復/高塔突破風險驗收，保留殺怪爽感、內容/實機/CI gate。數字、技能與傳奇樣例、稀有度權重、經濟參數均暫定，非實測。
- 本批規格與計畫更新，無 runtime/測試/存檔 schema 變更；未執行 npm run typecheck/test/test:push-docs，265/265 為 LOG-0031 最近實測，不代表本次重跑。正式程式批次須取得完整 checkout、核對基底並跑全部回歸。未合併 main。
- 下一步 P04-02a：版本化塔 checkpoint，覆蓋準備/戰鬥/清場/死亡/完成及可信 Build/seed/arena/最高通關；再 P04-02b 永久 Profile 與交易、P04-03 生存狀態機。

## 2026-12-01｜V0.4 / LOG-0034｜P04-02a 基底審查與執行環境阻塞
- 分支 feature/v0.1-core，PR #2；基底 46955d76f317569afe0bae396a1bf0e8f6542854。GitHub compare 與 LOG-0031 遠端 9ed2d131ed14ac50f0d88fb59f2d6866ec7563a5 間只有 2 個文件提交、15 個 .md 路徑，無程式/測試/設定修改。完整 recursive tree 未截斷，15 TS、14 core tests。核對 tower.ts 468435a3b6ca95a14d874857eaabeb9858e923c2、arena.ts d4990285f136fd6893122e82db9bc7271f647c24、tower.test.mjs e146b08cce43748c5df610fd718c4ad9aca04402 與最後已測基底一致。遠端檔案可以透過 GitHub API 讀取。
- 本次執行環境 /mnt/data 無前次 spire-gems checkout、專案附件列表空；Node 22.16.0、全域 tsc 5.8.3、Git 2.47.3 可用。實際執行 GIT_TERMINAL_PROMPT=0 timeout 12 git ls-remote https://github.com/KL-4ndroid/endless-spire.git refs/heads/feature/v0.1-core 失敗：Could not resolve host: github.com。未取得完整測試基底，未執行 npm run typecheck/npm run test/npm run test:push-docs；265/265 是 LOG-0031 最後實測，不是本次結果。
- 審查 TowerRun 五 phase、generateTowerFloor、PackArena.exportCheckpoint/restoreCheckpoint、共用 canonical/parseCheckpoint/safeInt；確認可使用既有可信 Build/seed/arena 身份驗證，不須重寫 combat。補實作契約與驗收矩陣至 TOWER_SYSTEM.md：phase/arena/ownedKills/highest/runNumber、內容版本、準備期 null、終止一致性、grid/scan replay、大小/錯誤拒絕、最高保留、未來 replay/extraction 版本邊界；僅規格，未修改任何 runtime 或測試。
- P04-02a BLOCKED（環境）；P04-02b/P04-03及P05仍 TODO。依完整回歸規則不推送未測核心，不跳過依賴工作，不合併main。解除條件：取得該基底完整 checkout（本機 Codex 或上傳完整 Git 原始碼），核對實際 Git HEAD 與所有 source/test/config/tool blob；先跑 npm run typecheck、npm run test（255 core）、npm run test:push-docs（10 tooling），全過後實作並完整回歸加新增測試。

## 2026-12-01｜V0.4 / LOG-0035｜高塔 checkpoint 本地候選補丁
- 分支 feature/v0.1-core；基底 680f749f0b612344f0504b361ef39c01574172aa。確認私人 repo、最新遠端 head。容器 /mnt/data 起始無 checkout；Node22.16.0、tsc5.8.3、Git2.47.3。再次實際執行 GIT_TERMINAL_PROMPT=0 timeout 8 git ls-remote https://github.com/KL-4ndroid/endless-spire.git refs/heads/feature/v0.1-core，exit128: Could not resolve host: github.com。未使用第三方環境傳輸私人程式。
- 依遠端已讀完整 tower.ts 重建本地 5822 bytes，git hash-object 為 468435a3b6ca95a14d874857eaabeb9858e923c2，與最後實測 blob 完全相同。只在本地候選新增 TowerRun.exportCheckpoint()、static restoreCheckpoint(text, trustedBuild?, searchMode)；外層 schema1/kind/contentVersion/canonical JSON、上限32,001,024字元、嚴格欄位/整數/phase/first-run highest/ownedKills 檢查、準備期不接受 arena 或 build、其他期要求可信 build 並還原種子生成的 PackArena；不信任存檔中的衍生 Build；新實例、未改原戰鬥。真實驗證尚未執行。未新增實際生存、撤退、回溯或獎勵程式。
- 候選新增 packages/core/tests/tower-checkpoint.test.mjs 9個測試：準備狀態/後續準備、跨grid/scan預警/部分擊殺、在途投射物、清場/不跳層、2F死亡回1F、實際20F完成/保留最高、內容/Build/seed/phase拒絕、非法欄位/數字/準備狀態、損毀/超限/隔離。採合成強Build，非平衡證據。測試只寫好、未執行，不能宣稱通過。
- 本地候選 patch 13113 bytes（P04-02a-tower-checkpoint.patch；提供對話下載，不在正式 repo 中）。實際 node --experimental-strip-types --check packages/core/src/tower.ts PASS；node --check packages/core/tests/tower-checkpoint.test.mjs PASS；git diff --check PASS；以僅含已核對原始 tower.ts 的獨立 worktree git apply --check PASS 並實際套用；候選兩個blob 5b937300931882ca37e6bd1008576eb98737388a、a88cbeb8d9c8773f5cb614bb80de447c3a5745b9。以上是語法/差異/補丁檢查，不是全專案型別檢查或執行測試。
- 依 AGENTS 全回歸 gate，不將未測核心推至遠端。此次正式提交只更新計畫/日誌/規格狀態，P04-02a 仍 BLOCKED；未執行 npm run typecheck/test/test:push-docs，265/265仍是 LOG-0031 結果。P04-02b/03、P05保留，未合併main。
- 接手：完整 checkout 對照本次文件提交與 LOG-0031 程式 blob，先三套基準指令全部過（255 core +10 guard），git apply --check 後套用候選，重跑 strict typecheck、核心測試預期264（255+9）、guard10，實際計數核對，修復任何失敗及檢查最大儲存大小。通過後才同一提交更新正式程式及雙文件，再開發永久 Profile/Ledger。

## 2026-12-01｜V0.4 / LOG-0036｜私有 repo 核心回歸環境恢復嘗試
- 基底 97d13d1baa8a898c0b897dc588dc9a58d6d4901a；feature/v0.1-core，PR #2。確認遠端 head 未變、本地恢復資料及候選補丁仍存在，20/37 byte-identical、17 缺、0 不符；前次局部51/51通過非本批重跑。DNS getent hosts github.com 無結果。
- 增加 .github/workflows/core-recovery.yml：僅同 repo feature/v0.1-core PR 對 main，checkout 精確 head SHA、contents:read、persist-credentials:false、Node22.16.0 與既有 package.json pin TypeScript5.8.3，執行 typecheck/core/push guard。無部署、無 secrets 或寫入 repository、無其他服務轉存；使用 GitHub Actions 額度。僅工具環境變更，不改 runtime、測試或存檔。不預先宣稱 workflow 已跑或保護已建立；以實際 run/log 驗證。
- P04-02a 仍 BLOCKED，完整265項及候選9項待執行；保留 P01-03b 原瀏覽器/CI/推送範圍及 lockfile 驗收，暫不合併 main。若 workflow 無權建立或無法執行，恢復完整私有工作區後再推進。

## 2026-12-01｜V0.4 / LOG-0037｜核心基準完整恢復與候選驗證
- 基底 48e281464851977bca1c6c13ca65c65b6c106af2；GitHub Actions run 46615071303 / job 142529902587 結束 success。從實際 job logs 核對 checkout 精確 48e281464851977bca1c6c13ca65c65b6c106af2，37/37 source/test/config/tool blob SHA 全符（15 TS、14 core tests）。npm run typecheck PASS；npm run test 255/255；npm run test:push-docs 10/10；各 fail/skipped/cancelled/todo=0，完整265。Node22.16.0 setup、TS依package pin；runner Git2.56.1。actions checkout/setup-node v4 Node20 runtime 被 runner 強制改24的警告；非 core 執行 Node 版本變更，後續 pin/action 升級審查，非完整 CI/browser gate。
- 本地20/37已驗證原始檔仍在，重新執行選定41 core+10 guard皆通過；17缺檔，DNS未修復。不再因本地下載問題阻塞完整驗證，改用私有 repo Actions。新增以git archive 封存本次精確 tracked source（不含 .git、node_modules、未追蹤資料），私有 workflow artifact 保存7天，供恢復；非公開部署、非完整git歷史。未確認 artifact 或本地傳輸成功。
- 將 LOG-0035 候選補丁置於 .github/recovery/P04-02a-tower-checkpoint.patch（僅資料，非 runtime），workflow 在基準全過後以 SHA256 06307624825fbe48657a58c11f14f8f9323014811a1e7727365da3dcb15b206b 驗證、git apply --check、套用至 runner 工作樹、檢查實際blob SHA、重跑三套指令。所有候選測試尚待跑；不將候選 runtime 推至正式分支、無自動提交。候選通過後才移入 runtime 並移除暫存補丁。P04-02a DOING；未完成P04-02b/03；不合併 main。

## 2026-12-01｜V0.4 / LOG-0038｜塔級 checkpoint 核心完成
- feature/v0.1-core，PR #2；基底 9e38524cd0d3bdc83f61206fc88a89dc4cdd43b7。GitHub Actions run 46615592732 / job 142531717169 completed success。實際 logs：精確基底 checkout，Node22.16.0，TS依既有 pin5.8.3；基準 typecheck PASS、255 core+10 guard PASS；候選 patch SHA256 驗證與 git apply --check、套用、git diff --check 通過，兩已測 blobs 為 tower.ts 5b937300931882ca37e6bd1008576eb98737388a、tower-checkpoint.test.mjs a88cbeb8d9c8773f5cb614bb80de447c3a5745b9。候選 typecheck PASS、264 core+10 guard，兩組 fail/skipped/cancelled/todo 均0。274/274，所有原255核心與10工具均重新執行。9 新測試皆有 ok 訊息，含準備/後續準備、跨grid/scan預警與部分擊殺、飛行投射物、清場逐層、2F死後1F、實際20F全清/重開最高保留、內容/Build/seed/phase拒絕、非法欄位/計數器、損毀/超限/隔離。強Build非難度平衡證據。
- 正式整合已測兩檔，候選內容以原始 patch 精確重建，提交前核對 Git blobs；移除暫存 patch 與一次性驗證步驟，保留 read-only PR core workflow、7日 source archive。已實際生成上一版私有 artifact 15471115217（231443 bytes，2026-12-08 09:21:42 UTC 到期）；內層 source ZIP SHA256 d12eb3e46f563e8ecc975a6edc7e35d90948c4e0415659096d3f39f49081b891，封存的是套用前的基底，內含候選 patch。未宣稱已下載回本地。Actions v4 Node20 runtime forced Node24 / punycode deprecation 警告保留後續工具升級審查；無完整browser CI、lockfile、實機、benchmark新證據。
- TowerRun.exportCheckpoint()/restoreCheckpoint(text, trustedBuild?, searchMode) schema1 以可信同層 Build、種子生成原始內容和嵌套 arena 驗證身份。準備期不含 arena、五phase 及最高紀錄/擊殺範圍驗證、上限32,001,024字元、還原新實例。不宣稱完整歷史可達性、帳號/遠端保存、IndexedDB 或永久資產防重領。候選只驗證現有五phase；P04-03 新 replay/extraction 狀態須顯式版本化與回歸，不接受未定義欄位。
- P04-02a DONE（純核心 checkpoint 子任務）；P04-02 父項、P04-01、P03-01等仍 DOING，P04-02b 為下一步：永久 Profile/Survival State/Run/Ledger 純核心版本化 envelope，可信 profile-derived Build、穩定 encounter/kill IDs、revision compare/原子候選交易、失敗重試/去重；後續 XP/loot/IndexedDB 保留 P05；274基準＋新增完整回歸。正式分支提交後 workflow 將再驗證，當前紀錄的實測是同一候選blob，不預填新的 run 結果；未合併 main。

## 2026-12-01｜V0.4 / LOG-0039｜永久 Profile 與獎勵交易第一批候選
- feature/v0.1-core，PR #2；基底 351a40a524965867a4d07b007719f401b8a1aa2e。正式分支 run 46616108127/job 142533501495 completed success，typecheck、264 core+10 guard，fail/skipped/cancelled/todo皆0，274/274；已生成正式基底 archive artifact 15471235571。依 LOG-0038 規則先隔離候選，正式 runtime 未改。
- .github/recovery/profile.ts.txt 與 profile.test.mjs.txt 候選：schema1 ProfileSave 四區塊、版本與嚴格外層欄位/計數、可信 Build 以既有 talent/equipment/gem validators 編譯，TowerRun checkpoint 還原，revision compare、純候選交易不改 base、由實際 step owner kill event 產生 profile/run/floor/target ID、active receipts 與已退役計數、首次突破 ID 與最高紀錄一致、死亡 receipt與cycle reset，保留永久資產。未接受外部任意 reward event。無 XP/loot payouts 或正式生存增益；masteryIds及frontier在本schema僅空/0，P04-03/P05需版本演進。已退休 receipt 以計數壓縮，過期revision必須由 caller 原子 compare/store；沒有實際儲存介面、跨分頁或持久 ack，不能宣稱持久去重。每命令完整還原/驗證為 correctness reference，非60FPS實作，後續效能需優化。先保留原資產結構，不新增倉庫/經濟/升級規則。 
- 新10測試：初始與roundtrip、損毀與資產、revision/非法轉移、discard/retry、實際20怪擊殺/clear/retire、midfight reload grid/scan、death/restart保留資產、summon ownership、可信Build不符、首次clear receipt。候選未執行；隔離CI先跑274原測，再cp候選至runtime/test路徑核對blob並執行全部預期274 core（264+10）+10 guard=284。若失敗先修正，不合併main、不進入P04-03。
- 下一步核對CI logs與實際blob，通過才整合正式檔，P04-02b仍 DOING，須再完成對同一profile的真正原子提交介面/重試確認、重爬新 encounter 與 profile/build 相容驗收；P05-02才做瀏覽器持久化，全部原 gates 保留。

## 2026-12-01｜V0.4 / LOG-0040｜永久角色及擊殺 receipt 第一階段整合
- feature/v0.1-core、PR #2；基底 b40d3d70f93e0a10321806a0b06198917b345978。GitHub Actions run 46621725983/job 142552908761 completed success。精確基底 checkout、Node22.16.0、TypeScript5.8.3 pin。原264 core +10 guard 全過、typecheck PASS；候選複製與 Git blob 比對後 strict typecheck PASS，274 core +10 guard＝284/284；兩套 fail/skipped/cancelled/todo=0。10 新測試實際 ok 209–218，包括真實20怪擊殺/首次清場/retire，部分擊殺後 reload、跨grid/scan、真實死亡及重開保留資產、召喚擊殺歸屬、discard/retry/stale、Build mismatch、損毀拒絕。合成強Build非遊戲難度/效能證據。
- 整合已測原樣 blob：packages/core/src/profile.ts 3f289a138db549b431976b5c1e34291f4e40fec0、packages/core/tests/profile.test.mjs fc3902460d839df11e3192ab082adbb49602bbe6，移除兩暫存txt與其workflow專屬步驟。保持 core PR regression/source archive 7天。profile 模組暫以內部路徑使用，尚未加 package exports，不假稱公開 API 已建立。
- ProfileSave schema1：profile/survival/run/ledger，revision compare；以可信定義重編 Build，active kill ID=profile/run/floor/target，實際 combat owner events 才產生 receipt，first clear ID單次遞增，death ID和cycle重置，已退休擊殺只累積計數。prepareProfileTransaction 為純候選、不改 base；失敗/丟棄後可 deterministic retry，過期 revision拒絕。不是實際原子持久化、未提供 XP/loot/材料支付、尚未支持生存增益、撤退/回溯、mastery或倉庫。結構驗證不能證明本地存檔未被修改或歷史可達性。每命令多次 compile/restore/serialize，為正確性參考，未驗證60FPS；須在即時整合前優化。
- 下一步 P04-02b：受控原子 compare/store/ack 介面，模擬寫入失敗與成功但ack遺失的重試、同一角色重爬不同run ID及無重複first clear、終止狀態更嚴格（defeated必須有deathCount>=1）、資產與可信 content identity 邊界；再安全配置與 reward settlement contract。P04-02b、父P04-02仍 DOING；P04-03及P05不提前。全部原平衡、實機、CI/browser、IndexedDB gates 保留。正式分支提交後另一次 CI 需查實際結果；本次284證據來自相同候選 blobs。未合併main。

## 2026-12-01｜V0.4 / LOG-0041｜原子交易確認第二階段候選
- feature/v0.1-core、PR #2，基底 7615e077bd9c227eb489535ba9f426a6bc5abf1b。正式 Actions run 46622116555/job 142554303288 completed success；精確 checkout 與 profile/test blobs 一致，strict typecheck、274 core+10 guard=284/284，fail/skipped/cancelled/todo皆0；source artifact 15472379523。
- 隔離候選 profile-transaction.ts、profile.ts 更新（defeated要求deathCount>=1）與10新測試。獨立 journal schema1 將最後確認（revision、canonical action、receipts）和完整 ProfileSave 放在同一 CAS record；可信 adapter read + compareAndSwap(expected exact text,next) 必須原子、不得拆成讀寫。MemoryProfileStore 只作 reference，非 durable storage。提交由內部核心計算，不接受外部reward；CAS失敗或例外不回傳成功；成功但ack遺失可用同 expected revision/action 取回歷史確認，status=already-committed，不能視為新 grant；只保留最近一筆，較舊交易拒絕、reload current state，不自動 rebase。caller需在例外暫停並重試原命令。信任 adapter 契約，非防作弊/完整歷史證明。
- 10新測試：初始/隔離、寫前失敗、寫後ack遺失/重新開啟、競爭CAS、實際kill寫入失敗、kill ack遺失、首次通關ack、death ack/重開/非法存檔、死亡後同角色同種子重爬新kill ID、非法journal/action。強化fixture非平衡證據。候選尚未執行；隔離CI預計原284＋10＝294，typecheck 17 TS，通過及核對blob後才整合。未實作安全配置、真實資產發放/IndexedDB/生存生命週期或效能最佳化；P04-02b DOING、P04-03 TODO，不合併main。

## 2026-12-01｜V0.4 / LOG-0042｜原子交易確認第二階段整合
- feature/v0.1-core、PR #2；基底 10fda02826e0bbf7ebdd2fbc6b3eaf714e637d2a。Actions run 46627582507/job 142573262842 completed success；原274 core+10 guard、strict typecheck PASS；候選三檔複製與blob比對、git diff --check PASS；候選 strict typecheck PASS（17 TS），284 core+10 guard＝294/294，兩組 fail/skipped/cancelled/todo 皆0；新增10項實際 ok 209–218。正式整合 blobs：profile.ts 6be31687157c10dac78b00aa51e259bd00187b03、profile-transaction.ts eb04f6d07cd8da4db4424deb97b60ccf8abd359b、profile-transaction.test.mjs 3ce365f2a16c96d0f6acb235a078fc263e61439d。移除隔離txt與專屬步驟，保留 read-only PR core workflow及7日archive。
- 實作獨立 journal schema1、ProfileAtomicStore exact-text CAS 契約、MemoryProfileStore reference、commitProfileAction；同一 expectedRevision/canonical action 在最近一次成功提交後重試回傳 already-committed 及歷史 receipt，而非重新執行。失敗寫入不修改原始record，競爭CAS失敗不回成功；較舊revision拒絕，須reload，不自動rebase。測試真實 kill、first-clear、death 的失敗與ack loss；實際1F清場、2F死亡、同角色同seed重開1F，20隻新擊殺ID不重疊、first-clear僅一次、永久資產保留。defeated import須deathCount>=1。合成fixture及同步記憶體測試，非實際跨分頁/磁碟/瀏覽器故障或平衡證據。
- 限制：可信adapter負責真正原子性，例外後caller須暫停並重試原操作；只保留最近ack，不提供任意歷史查詢、非防作弊/歷史可達性證明。尚未有實際 XP/loot payout、材料交易或 IndexedDB；每tick多次完整驗證/compile/序列化是 correctness reference，未驗證即時FPS。內部module，未公開 package export。P04-02b仍DOING，下一階段安全準備期天賦/換裝/鑲嵌的明確操作及守恆、可信 reward settlement contract（不提前鎖定P05經濟數值）與效能邊界；P04-03/P05仍TODO。未合併main，正式提交後額外CI結果需另核對；本294證據為相同候選blob。

## 2026-12-01｜V0.4 / LOG-0043｜安全角色配置與結算事實候選
- feature/v0.1-core、PR #2；基底 d8ec99c6950c3ff8988d58b6af5e83d0195b0da0。正式 Actions 46628036793/job 142574858090 completed success；284 core+10 guard=294/294，fail/skipped/cancelled/todo=0，strict typecheck PASS。正式 runtime未改；隔離候選4檔。
- ProfileAction新增 talent-change/reset、equip/unequip、socket（null顯式拔除）；共同嚴格配置 action parser，純交易與CAS相同契約。僅 preparation 可配置；clear需advance後編輯，避免已存arena可信Build被替換。沿用TalentTree/EquipmentInventory及完整Build驗證，雙手武器造成副手回包需明確confirmOffhandReturn，滿包/不合法操作整體拒絕。assetFingerprint保留所有裝備本體、插槽/連線、技能石及其level/xp/quality、永久資源與數值；僅允許合法配置差異。無靜默刪除或支付。
- 同tick settlementFacts由實際owner kill/first-clear receipt產生，含 run/floor/seed、pre-level/cycle/frontier、enemy/source；僅供未來可信純核心經濟規則在同一候選內使用，非可領獎API、非 durable ack。不可把事實或歷史receipt當成新獎勵；實際XP/loot/材料策略與持久化仍P05。未變更save/journal schema；facts不持久化也不透過CAS回傳，未用於支付。
- 12新測試：天賦分配/切換/重置、非法/超點、雙手確認/守恆、滿包、換裝往返、鑲嵌替換/拔除/重複、實際新技能進arena、戰鬥與清場限制、ack遺失/過期、非法命令、真實擊殺與首次通關facts、120tick direct vs reference p95診斷且snapshot等價。合成fixture預先有3 earned points（不是正常XP獎勵），高生命傷害非平衡證據。診斷只floor1 idle ticks，無渲染/磁碟/大量怪物，不設任意性能gate；每tick完整驗證/序列化仍reference，不可用於FPS承諾。
- 隔離CI預期296 core+10 guard=306、18 TS typecheck；候選未執行，通過及核對blob後才正式整合；P04-02b DOING、P04-03 TODO。未合併main，保留IndexedDB/經濟/高密度實機所有gate。

## 2026-12-01｜V0.4 / LOG-0044｜安全配置與結算基礎整合
- feature/v0.1-core、PR #2；基底 a4d1f2349217114cfbf0946ce2ce6f13625b437c。Actions run 46629240792/job 142579066490 completed success；原284 core+10 guard、strict typecheck PASS；候選四檔複製、blob比對、git diff --check PASS；候選 strict typecheck PASS（18 TS），296 core+10 guard＝306/306；兩套 fail/skipped/cancelled/todo皆0。新增12項實際 ok 209–220。正式整合 blobs：profile.ts ff2d22e7da849c155d95250610986596083c6483、profile-transaction.ts e8d9ce8c520e5c147f513090acce8d882ab8d546、profile-config.ts 5ebd631b30496baa5662ad01d28e51cb4a763364、profile-config.test.mjs f546671c9b9fdc1b4c1b0d029b079bedc65ea625。移除隔離txt/專屬步驟，保留 read-only PR core gate與7日archive。
- ProfileAction明確配置命令、共同嚴格parser、僅preparation可改，clear先advance，雙手武器造成副手回包須確認；現有TalentTree/EquipmentInventory/Build驗證、assetFingerprint守恆；滿包、超點、重複鑲嵌、非法操作整體拒絕。實際新配置進arena、交易ack遺失與stale保護通過。資產未支付/銷毀、gems等級/XP/quality保留。save/journal schema未變。SettlementFact同tick內由真實kill及first clear產生，預留未來可信經濟規則所需pre-context及穩定receipt id；facts不持久化、不經CAS回傳、不提供對外領獎指令。未有正式XP/loot/材料發放，P05-01a/b等必須在同一原子候選內實際結算並凍結戰鬥Build，不能以歷史確認重新發放。
- 實測診斷 PROFILE_REFERENCE_BENCH：120個floor1 idle ticks（合成高生命/傷害fixture），direct p95=0.122 ms，prepareProfileTransaction reference p95=3.944 ms，checkpoint=13105 chars，profile=18755 chars，最終snapshot深度完全等價；約32倍p95開銷僅此單次CI fixture。不是CAS全路徑、密集怪/發射物、磁碟或實機數據，不宣稱FPS/效能達標。reference每tick重編譯/還原/驗證/序列化，不適合直接綁定即時frame/tick。未來需可信活躍run及凍結Build，批次安全邊界、原子獎勵/存檔，故障停住並安全重試，重播等價且不跳過權威事件。P05-02與P01-04/P07-01實測及原高密度gate保留，不因本次診斷降低品質要求。
- P04-02b DONE（純核心資料/交易基礎子項），父P04-02仍DOING，正式養成/瀏覽器持久化/即時整合/平衡未完成。下一步P04-03：分批生命週期、跨撤退streak、death優先、可中斷撤離、回溯cursor與no-skip、fresh encounter ID及去重；需顯式版本/相容性、保留舊存檔，不能繞過CAS。306完整基準＋新增。未合併main；正式提交後額外CI需另查，306為相同候選blob實測。

## 2026-12-01｜V0.4 / LOG-0045｜生存意志與安全撤退候選
- 基底 94cdfc2554582439c01452680b2d405d945a2b03，feature/v0.1-core，PR #2；正式 Actions 46629713699/job 142580710536 completed success，296 core+10 guard=306/306，strict typecheck，fail/skipped/cancelled/todo=0。
- 7隔離候選檔：tower安全retreat限定preparation/clear/completed，確定性新seed（舊seed XOR next runNumber乘常數），新runNumber、1F、清arena/active kills且保留最高紀錄；profile以同交易退休擊殺ID、retreat receipt（舊run ID）、保留永久資產與生存cycle/frontier，無死亡增加。實際逐層clear超過frontier才加，重爬/idle/reload不加；death reset，tier由5/10/20/35/50推導；20F以上暫不可達，不發放XP/loot、不鎖定經濟增益，mastery仍P05。CAS確認包含retreat receipt、拒絕舊命令。
- profile/journal schema2：讀取v1只接受舊frontier=0，從驗證過的舊當前ascent（非歷史best）推導已清層，defeated=0；保留revision/assets/ledger/run及最新ack。舊資料原始bytes不覆寫（純轉換）；真正備份/migration durable gate P05-02。tower checkpoint shape/version未變（既有runNumber>1可合法表示安全重開），後續回溯需新schema。2舊測試unknown version由2改99，原拒絕意圖保留，新增相容驗收。
- 12新測試：tier/順序、實際5F、清場與準備期撤退、重爬不增/新frontier、death/reclimb、idle/reload/非法轉移、CAS fault/ack loss、v1 profile/journal/defeated migration、損毀拒絕。合成強fixture非難度證據。隔離CI待執行，預計308 core+10 guard=318，19 TS；不提前整合。P04-03仍DOING，戰鬥撤離/回溯/實際獎勵/耐久與效能gate未完成；main不變。

## 2026-12-01｜V0.4 / LOG-0046｜生存意志與安全撤退第一階段整合
- feature/v0.1-core、PR #2；基底 34916f2831c71174b20603fc4a36555ce2a85458。Actions run 46630484891/job 142583408938 completed success；原296 core+10 guard、strict typecheck PASS；候選七檔複製、blob比對、git diff --check PASS；候選19 TS strict typecheck PASS，308 core+10 guard=318/318，兩套 fail/skipped/cancelled/todo均0。新增12項實際ok 253–264。正式整合 blobs：tower.ts 139fc0eefb55998bdf7dfb0ad58ba89f57f6117f、survival.ts 3487fb6b23b06f25b1c232a94537e1078a500359、profile.ts 00957069f4738a8c748a072d4af04e4dcefdcf97、profile-transaction.ts 7c44e358962bbb371bf317ba75d6f37775b4652e、profile.test.mjs 02b9698c386c03113b343ca2422ffbb25f8f7307、profile-transaction.test.mjs 6e06e6935431340e5ed9f87143c3c2ddc55fad8a、survival.test.mjs 1e8ee701b21dc065fff9d26a95adffafc70adde6。移除隔離txt及專屬步驟，保留read-only PR core gate與7日archive。兩舊測試未知版本由2改99（拒絕意圖保留）。
- 生存count=frontier，階級5/10/20/35/50推導；prototype 20F以上不可達，35/50僅未來閾值。實際5F順序通關取得tier1；安全撤退保留cycle/frontier/永久資產及best，retire active kills，舊run retreat receipt與新run identity/確定性seed，返回1F preparation，不增加deathCount。重爬已計數樓層不增加frontier、不重複first clear；超過frontier才加，死亡重置且新cycle可重新取得舊樓層的生存計數。擊殺和首次突破結算事實仍採同tick pre-context；未發放XP/loot或mastery。
- profile/journal v2相容v1：舊保留frontier=0且先驗證舊當前挑戰，非defeated推導該ascent已清層、defeated=0，不取歷史最高當streak；revision/assets/ledger/run/latest ack保留，原始input不覆寫；未知版本/不一致frontier、cycle、retreat receipt拒絕。tower checkpoint shape仍v1。實際備份、持久遷移、跨分頁與瀏覽器gate仍P05-02；純記憶體CAS fault/ack loss測試非實機。
- P04-03仍DOING。下一階段明確戰鬥撤離channel：固定tick、可中斷、傷害取消、死亡優先、無免費健康重置/瞬移利益、確定性存檔與重試；再回溯cursor、fresh encounter與no-skip。數值仍暫定；合成fixture非難度平衡證據。P04-02父項、P05與原即時效能/實機/持久化gate保留，未合併main。正式整合後另一次CI需核對，本318證據為相同候選blob。

## 2026-12-01｜V0.4 / LOG-0047｜可中斷戰鬥撤離候選
- 基底 dd22b78894fbf0733c5200fd1e4bdbcb60d6a206，feature/v0.1-core，PR #2；正式 Actions 46631015364/job 142585241439 completed success，308 core+10 guard=318/318，fail/skipped/cancelled/todo=0。候選5檔隔離，正式runtime未改。
- 明確begin/cancel，90 fixed ticks（30Hz=3秒，暫定），不靠wall time，不給無敵。移動非零或施放新技能取消channel並正常執行該tick；既有投射物/召喚照常。實際targetId=player的正傷害event取消（含盾傷、非淨生命差，召喚物受傷不取消）。死亡>正常清場>傷害>輸入>完成，清場保留正常結算。成功在同tick返回新run 1F preparation、保留永久資產/streak、無死亡，退休全部舊擊殺含最後tick，舊run retreat receipt。未實作獎勵支付。journal對成功撤離最後tick的kill ack驗證舊run、同floor、生成enemy與retired count；非完整歷史真實性證明。
- Tower checkpoint v2新增 extractionStartedTick，v1讀取無channel；fighting-only及tick範圍驗證，reload不快轉；profile/journal v2外層欄位不變，新增action與step retreat ack。未覆寫舊資料，durable migration/backup仍P05-02。既有未知tower版本fixture 2改99，保留拒絕測試。
- 12新測試：明確開始取消、完整90tick撤離、輸入取消、實際生命/盾傷、致死、reload grid/scan、CAS fault/ack loss、開始取消ack、v1遷移/非法範圍、死亡與清場優先（後兩以結構合法合成channel邊界測試）。高強度/高移速fixture非難度平衡證據。預期320 core+10 guard=330，19 TS。候選尚未跑；通過核對blob才整合；回溯及全部原持久化/效能/經濟gate保留，不合併main。

## 2026-12-01｜V0.4 / LOG-0048｜撤離候選首次回歸失敗與測試修正
- 基底 7459e9fbc8979c90ccd1c5a81aa5cf184fe15f1f，feature/v0.1-core；Actions run 46633343264/job 142593325632 completed failure。原308 core+10 guard=318/318及typecheck全過，5候選blob核對、candidate strict typecheck PASS，候選320 core中319 pass/1 fail/0 skipped，candidate guard因前步失敗未執行。11/12新增測試通過；not ok 189 'death wins on exact channel completion tick' 錯誤 damage fixture timeout；高移速40ticks離敵過遠，500等待ticks內未發生傷害，不可當作死亡優先已驗證。正式runtime未改。
- 修正候選test而非runtime：搜尋傷害上限1000ticks，利用同種子實際首次致死tick反推開始時間，從原合法狀態執行完整90tick channel，不再用合成死亡channel。清場優先測試名稱修正，仍為結構合法合成channel邊界+真實清場tick。新增真實在途投射物於idle tick擊殺（合成channel邊界），驗證成功撤離原run kill IDs全部退休、last ack重讀不重領。13新增test；預期321 core+10 guard=331；未實測。三候選runtime blobs及舊tower unknown-version fixture不變。
- P04-03 DOING；待完整CI成功與blob核對才整合，保留原gate，main不變。

## 2026-12-01｜V0.4 / LOG-0049｜可中斷戰鬥撤離第二階段整合
- feature/v0.1-core、PR #2；基底 04f647323cdff079e1fd0dd13a7482e869c7e9f5。修正後 Actions run 46633890230/job 142595222019 completed success；原308 core+10 guard、strict typecheck PASS；候選五檔複製、blob比對、git diff --check PASS；候選19 TS strict typecheck PASS，321 core+10 guard=331/331，兩套 fail/skipped/cancelled/todo均0；13新測試實際ok 179–191。正式整合 blobs：tower.ts 2c4d8503d47ed5de0063b97584d70fef5c7f1ac4、profile.ts cc8884e9567fdd065d46f0389f35ce6eff6dc548、profile-transaction.ts 81e2c3842e48dd84fda13d7529729c8a3b0ab576、tower-checkpoint.test.mjs 788f4b78699248562a16a218780676a615e98012、extraction.test.mjs e289d82a2cb5261515df72f40d2ceea515756b4d。移除隔離txt/專屬步驟，保留read-only PR gate及7日archive。首次失敗46633343264（319/320 core，guard未跑）的fixture timeout記錄保留；修正test並加一案例，runtime未改。
- 明確begin/cancel，90 fixed ticks（30Hz=3秒暫定），不依wall time，無無敵；新cast/非零movement取消並正常執行tick，已有投射物/召喚持續；正傷害event target=player（含shield）取消，死亡>正常清場>傷害>輸入>完成。成功同tick返回新run 1F preparation、保留永久資產及streak，舊run retreat receipt，退休全數舊擊殺含final tick。實際90tick致死測試通過；清場優先與final-tick在途投射物部分擊殺使用結構合法合成channel邊界及真實combat tick，後者驗證退休kill ledger及CAS ack replay。未發放XP/loot或mastery，非難度/實機證據。
- Tower checkpoint v2保存 extractionStartedTick，v1相容null，fighting/tick bounds與run counter驗證，reload不快轉；profile/journal外層v2保持形狀，擴充action和step retreat ack；final tick舊run kill receipt以舊run/同floor/generated enemy及retired count驗證，非完整歷史真實性證明。實際持久化/備份/跨分頁仍P05-02。舊tower未知版本fixture由2改99，保留拒絕測試。
- P04-03 DOING；下一步第三階段回溯：當前ascent frontier與replay cursor區分、fresh encounter ID/seed、只選本次已清樓層、逐層返回不得跳層、replay不增加生存frontier或重發first clear、死亡/撤退/抽離及存檔/交易測試；新schema顯式相容舊版本。331基準＋新增回歸；P04-02父項、P05與原即時效能/實機/持久化gate保持。未合併main；本331證據為相同候選blob實測，正式提交後CI另核對。

## 2026-12-01｜V0.4 / LOG-0050｜高塔回溯第三階段候選
- 基底 793e5e1bb696b782e49f6b2f88d579ff46076813，feature/v0.1-core，PR #2；正式 Actions 46634444701/job 142597142697 completed success，321 core+10 guard=331/331，fail/skipped/cancelled/todo=0。5候選檔隔離，正式runtime未改。
- Tower v3明確ascentCleared、replay與replaySerial（uint32），獨立於永久best及生存frontier。safe phase可選本次已清且不高於當前樓層；preparation不可同層重新選擇；clear可同層重戰，不能forward jump。每次回溯準備與逐層advance至已清範圍分配新serial及確定性encounter seed（runSeed XOR odd multiplier*serial），normal stream/舊kill IDs保持，replay新增/replay-N/路徑。回到frontier+1恢復normal，replay不增ascent、best/streak/first-clear。退場/死後重開重置ascent/serial，永久資產保留；同tick settlement facts新增replay/serial/encounterSeed供未來經濟，無payout。CAS backtrack及舊run final-tick replay kill scope（同舊run/floor/serial、生成敵人）驗證擴充。
- tower v3明確讀v1/v2（原arena/seed/ID、derive當前ascent、replay=false/serial=0，v2 channel保留），profile/journal v2外層shape不變；原legacy測試更新為移除新增欄位、預期目前v3，保留原驗收。無歷史真實性證明；持久化/backup P05-02。序號耗盡拒絕。
- 12新增測試：歷史best不可回溯、實際3F→1F→2F→3F→4F、同層三次60不同kill IDs、非法跳層/active、partial reload grid/scan、replay death/restart、safe retreat、CAS faults、v1/v2、corrupt cursor/IDs、serial exhaustion、戰鬥撤離。強fixture非平衡。隔離CI預計333 core+10 guard=343，19 TS；候選尚未跑，通過核對blob才整合。整體生命週期驗收、XP/loot/mastery、真實存檔及效能/實機gate未完成；不合併main。

## 2026-12-01｜V0.4 / LOG-0051｜高塔回溯第三階段整合
- feature/v0.1-core、PR #2；基底 969c7d75835fee34f05fa2587dea78ccb70d550a。Actions run 46635459518/job 142600651229 completed success；原321 core+10 guard、strict typecheck PASS；候選五檔複製/blob比對/git diff --check PASS；候選 strict typecheck PASS，333 core+10 guard=343/343，兩套 fail/skipped/cancelled/todo=0；12新增測試實際ok 266–277。正式整合 blobs：tower.ts 173d1253665a8f8107200a001fb7a86c5236b83a、profile.ts aa263c3d258da4b300e4178f87caa2837ab6b56e、profile-transaction.ts 8e9e3448d33ea4d15f8d2fe9f484eea2024157d3、extraction.test.mjs da0ecf3d053f8231e9867f1a7ea59708d2c07c0d、replay.test.mjs 09a35377e6391f585b9444c5f67399547427f6d5。移除隔離txt及專屬步驟，保留read-only PR core gate及7日archive。
- Tower v3分離ascentCleared/replay/replaySerial；只可safe回到本次已清且不高於cursor樓層，preparation不許同層重選，clear可重戰。逐層清回到frontier+1恢復normal stream；每個replay有確定性新seed及serial，normal舊kill ID保持。實際3F→1F→2F→3F→4F、同層3次60獨立kills、首次clear僅一次、生存不膨脹、replay死亡/撤退/extraction、partial reload grid/scan、CAS fault/ack、序號耗盡與不合法狀態均通過。settlement facts含replay/encounterSerial/encounterSeed，尚無經濟支付。強fixture非平衡。
- Tower v3讀取v1/v2推導當前ascent與原stream，保留v2 channel；profile/journal v2外層形狀不變，舊測試更新遷移欄位及版本預期，未刪測試。回溯末tick擊殺的retired scope已擴充，但需交叉案例加強；非歷史真實性保證。真實持久化與備份P05-02。
- P04-03 DOING，下一步整體生命週期交叉驗收（含突破tier、跨run撤退、回溯、死亡、新cycle及replay final-tick kill acknowledgement）；所有原平衡、耐久、效能/實機gate保留，未合併main。343證據為相同候選blob，正式提交後額外CI需核對。

## 2026-12-01｜V0.4 / LOG-0052｜生存系統整體交叉驗收候選
- 基底 ba82c9a39ac63c247faed687f1956b758376e0e8，feature/v0.1-core、PR #2；LOG-0051 五個runtime/test blobs與已通過343項的Actions 46635459518完全一致；正式整合CI 46644832599已啟動，須核對結果。未先宣稱正式分支新CI成功。
- 僅新增隔離 survival-lifecycle.test.mjs 候選（5項），不改runtime：實際突破5F tier1、退至1F重爬、回溯4F/5F及返回6F，核對pre-frontier、首次clear/kill ID與retired+active總守恆；跨撤退/回溯死亡/重開新cycle保留best，60個實際獨立擊殺；回溯最後tick真實在途投射物部分擊殺（合成合法channel邊界）退休及CAS最新ack、拒絕非法replay-0；舊tower v2 active channel與journal ack相容，下一tick輸出v3且原輸入未改；實際20F完成後回溯19F→20F再重開，禁止21F與歷史best回溯。
- 以既有已測合成高傷害fixture驗證生命週期，不代表正常遊戲難度、實機或經濟。預期338 core+10 guard=348，19 TS；隔離CI先跑全343原測，再加入5測及重跑完整gate。候選尚未執行；P04-03仍DOING，通過後整合、才可進入P05-01a；不減少原gate，不合併main。

## 2026-12-01｜V0.4 / LOG-0053｜生存系統純核心整體驗收完成
- feature/v0.1-core、PR #2；基底 77009bc153dd70b0ced12a62f7fd8566226a86fb。正式回溯整合 ba82c9a 的 Actions 46644832599/job 142633205301 completed success，333 core+10 guard=343/343，strict typecheck，零失敗/跳過/取消/todo。整體候選 Actions 46645203498/job 142634493748 completed success，原333 core+10 guard全過、候選test blob比對/git diff --check及typecheck PASS；338 core+10 guard=348/348，兩套 fail/skipped/cancelled/todo=0；5新測試實際ok 278–282。整合 packages/core/tests/survival-lifecycle.test.mjs exact blob c75a1b156c003fc16956ba9257bf5f1d3d959a48，移除隔離txt及專屬步驟。無runtime變更。
- 實際5F tier1、撤退重爬5F、回溯4F/5F再突破6F，pre-frontier與first-clear/kill ID/退休＋active總守恆驗證；跨run撤退、回溯死亡、新cycle重開保留best及60獨立擊殺；回溯末tick真實在途投射物擊殺搭配合成合法channel邊界、退休與CAS ack、拒絕非法serial；舊v2 active channel及journal ack升級相容；實際20F→19F→20F、禁止21F、重開重置ascent/replay。均通過。強fixture非正常難度/經濟或實機證據。
- P04-03 DONE（純核心），P05-01a下一步；原P04-02父項整合/耐久gate仍DOING。V0.5先確立暫定XP/等級曲線、整數取整與上限、pre-reward tier、同候選實際發放、凍結active Build與向後相容遷移；不可直接用升級後Build還原既有戰鬥。完整348基準＋新增；原效能、經濟、持久化、實機gate保留。未合併main，正式提交後額外CI需另核對。

## 2026-12-01｜V0.5 / LOG-0054｜XP成長政策第一階段候選
- feature/v0.1-core、PR #2，基底 541ab7dd1bad05dfb44e1688234a165ee9a05724；LOG-0053 P04-03已完成348/348候選等價驗收，正式整合CI 46645992845另行確認，未提前宣稱成功。P05-01/P05-01a DOING。隔離兩檔，runtime不改。
- 暫定XP政策 xp-prototype-v1：current-level XP，100+35(L-1)+5(L-1)^2升級需求，溢出結轉、多級一次處理、一級+1 earned point；沿用原level上限1000及earned上限10000，滿級不再入XP、明確credited，非法/溢出拒絕。怪物等級2F-1，普通10+2(F-1) XP、elite×3、boss×6；玩家高於怪物0–2級（含低於怪物）100%、3–5級85%、6–9級50%、10+級15%；生存tier最高+5/10/15/20/25%，每kill整數一次floor，同tick preLevel/preFrontier；mastery/首次通關/掉落另後續。全數值待P05-03多策略XP/min平衡，非正式曲線。
- evaluateKillExperience純政策核對同encounter、pre-context、owner/生成enemy、duplicate receipt/enemy及scope，非外部領獎API、非歷史真實性證明；需第二階段由實際權威tick在同CAS候選內使用，不能從歷史receipt發放。freezeEncounterGrowth/validateEncounterGrowth只凍結level/earned輸入並驗證成長點差，baseStatsAtLevel暫定每級生命+4/魔力+2（不改其他stats），僅helper；戰鬥其他資產仍依既有安全期限制，未來gem成長需擴充凍結。未變更profile/journal schema、未發放任何XP。舊任意legacy counters須於明確遷移處理，不丟棄進度。
- 10新增測試：曲線/閾值、多級/carry/點數、cap與非法、怪物等級與差距、最高tier取整、同tick preLevel、replay/first-clear、非法facts、凍結/基礎屬性、真實combat facts可評估而不改profile。預期348 core+10 guard=358，20 TS；待CI實測，通過核對blob才整合。下一階段原子payout、active frozen build、schema相容與實際故障重試；P05-01b不提前，main不變，原gate保留。

## 2026-12-01｜V0.5 / LOG-0055｜XP政策第一階段整合
- feature/v0.1-core、PR #2，基底 7e58d64576ccd5e5b68e3eef4b775011bd0b6920。正式生存整合541ab7d CI 46645992845/job 142637243210 completed success，338 core+10 guard=348/348。XP候選 Actions 46646695396/job 142639745438 completed success；原348全過，候選兩檔blob核對/git diff --check/strict typecheck PASS，348 core+10 guard=358/358；兩套fail/skipped/cancelled/todo=0；10新測試ok 179–188。整合 experience.ts blob 858dd6ab6678d69155a3c4f876b2e0eb6dcb83c5、experience.test.mjs blob 4268779fccbc1480716861403f9e7c366e884419；移除隔離檔與專屬步驟，保留原CI。
- xp-prototype-v1規則、經驗結轉與點數、同tick pre-context、等級差、生存最高tier、凍結成長helper、真實戰鬥facts評估通過。數值暫定；尚未實際支付、未改profile/journal schema；下一步同候選原子支付及凍結Build，舊資料相容。P05-01a DOING，P05-01b TODO；未合併main。正式整合後CI需另核對。

## 2026-12-01｜V0.5 / LOG-0056｜實際XP交易與凍結Build候選
- feature/v0.1-core、PR #2；基底 0cbea3ccc7c56bd9edf90ebd13dd5cc40d856b8d。LOG-0055 358/358候選已測blobs原樣整合；正式CI 46647816302另核對。3候選檔隔離，正式runtime不改。
- 可信ProfileContent experienceRules=xp-prototype-v1明確啟用V0.5；未啟用保留原V0.4相容路徑，非玩家命令。啟用profile/journal v3，experienceVersion固定、encounterGrowth nullable（準備期null，其他phase必須有level/earned/baseMode）；啟動scaled stats，永久升級仍凍結本場Build，terminal arena保留凍結輸入，離開場景才清除。其他配置仍安全期；未來in-combat gem/equipment變化需擴充凍結。v3拒絕未啟用/不同policy內容。
- 在權威step同候選內從既有kill/first-clear facts及pre-tick profile/survival評估，僅kill支付XP，first-clear未支付，death/retreat保留已得成長；同CAS包含新profile與checkpoint/ledger，ack重試取回已提交save而非重新grant。無額外外部領獎指令或新掉寶。仍同步memory reference，不代表耐久儲存或即時FPS。
- 舊v1/v2於可信啟用內容下純轉換v3；不補發歷史擊殺XP，保留合法growth/assets/revision/ledger/ack；既有active/terminal使用legacy未成長base模式直到下一戰，原checkpoint identity不變。舊無啟用路徑仍v2。任意舊XP超出新current-level範圍則明確拒絕、原bytes保留，不擅自推測歷史XP語義或截斷；需另行無損遷移策略，真正備份/持久化P05-02。 
- 10新測試：v3/相容路徑、實際1F 200XP、mid-fight升級及direct snapshot、下一場stats/點數、CAS故障及ack、死亡保留、回溯/撤退、新舊active遷移/ack、非法版本/凍結/舊XP拒絕。強fixture非平衡。預期358 core+10 guard=368，20 TS；候選未跑，通過核對blob才整合。後續生存tier實際支付、撤離末tick支付、cap/遷移與效能邊界補強；P05-01a DOING、P05-01b TODO，main不變。

## 2026-12-01｜V0.5 / LOG-0057｜實際XP交易第二階段整合
- 基底 b2638df5b5e61efd1a6241a1d4b7778fd13c3eb9，feature/v0.1-core、PR #2；正式XP政策整合0cbea3c Actions 46647816302/job 142643637813 completed success，348 core+10 guard=358/358。候選 Actions 46648469786/job 142645918118 completed success；基準358全過，候選blob核對/git diff --check/strict typecheck PASS，358 core+10 guard=368/368，兩套fail/skipped/cancelled/todo=0；10新增測試ok 179–188。整合 profile.ts 27318d75b7e11193455511db6bf4fa5cdf749c6c、profile-transaction.ts e296879ba7a4f4afa93c0ad78379b5ab7f99fafa、experience-integration.test.mjs 3f2c138ed1ffb04f1fb96ea546c58068a635a351；移除隔離txt/專屬步驟，原CI保留。
- 可信experienceRules啟用v3、同權威tick pre-context支付、凍結level/earned/baseMode；真實1F 20kills=200XP、Lv2/100XP/+1point、戰鬥中升級snapshot等價、下一戰新stats及點數、CAS fault/ack、死亡、回溯及舊active/journal遷移均通過。v1/v2合法growth可轉換；超出新XP範圍的legacy資料拒絕且不覆寫，仍需無損遷移政策及實際durable backup P05-02。無first-clear/loot/mastery payout，暫定數值非平衡證據。
- P05-01a DOING，第三階段交叉驗收：實際5F threshold pre-context/6F及replay收益、撤離末tick kill payout與ack、cap、v1遷移；父項與原效能/實機/耐久/經濟gate保留，不合併main。368為相同候選blob實測，正式提交後額外CI另核對。

## 2026-12-01｜V0.5 / LOG-0058｜永久成長第三階段交叉驗收候選
- 基底 ea0ba7240ac43530af00102392b3ba8d4b4db116，feature/v0.1-core、PR #2。LOG-0057已整合368項驗證過的三檔blobs。正式整合CI 46649414487另行核對；尚未宣稱正式CI成功。僅新增隔離experience-lifecycle.test.mjs候選，不改runtime或經濟數值。
- 6項新增測試：獨立公式/累積XP oracle核對實際逐層至5F升tier，5F末tick不追溯加成，回溯5F及新6F實際加成、不重複first-clear；回溯末tick真實在途投射物擊殺（沿用已測合成合法channel邊界，非真實完整channel），CAS寫前/寫後故障與ack重試，XP/receipt/退休守恆；合成合法Lv999近cap起始、真實擊殺到1000、其後不入XP、凍結Build及reload；舊v1 active tower/profile/journal與歷史ack遷移，不補發舊擊殺；真實owned summon擊殺及重試；Lv20實際1F清場及回溯各20XP，無first-clear額外支付。
- fixture為高傷害/高生命合成角色、cap/overlevel為合成合法成長起始，非正常養成平衡或FPS證據。舊超範圍XP無損轉換仍P05-02待定；不截斷不覆寫。預期364 core+10 guard=374，20 TS；候選尚未執行，先基準368全回歸，再6項加完整CI。全部通過、blob核對後才整合並結束P05-01a純核心；P05-01b仍TODO，耐久/實機/效能/經濟gate保留，main不變。

## 2026-12-01｜V0.5 / LOG-0059｜經驗值純核心驗收完成與階段交接
- 基底 b6b626057c5be1330558485968b71e2d3d05f77d，feature/v0.1-core、PR #2。Actions 46649859352/job 142650818194 completed success，exact checkout，基準358 core+10 guard=368/368；隔離test blob核對 fce1d90497044398893899a7c5cdc326a7ffa293、git diff --check、candidate typecheck、364 core+10 guard=374/374，兩套 fail/cancelled/skipped/todo=0。六項新測試ok 189–194。整合 packages/core/tests/experience-lifecycle.test.mjs exact blob，移除隔離txt及專屬步驟，保留read-only PR core workflow與7日archive。無runtime或經濟數值改動。
- 驗證真實5F threshold pre-context與replay/6F增益、回溯末tick真實投射物擊殺與合成合法channel邊界、CAS寫前/寫後故障/ack、合法合成Lv999真實升cap與不溢發、v1 active journal/ack遷移、owned summon擊殺、Lv20低層每清場20XP。合成高強度/高等級fixture非正常遊戲平衡、真實持久化或FPS證據。
- P05-01a DONE（純核心），P05-01b TODO，P05-01與P04-02父項仍DOING。依使用者要求階段收尾、交接新對話：新增 docs/HANDOFF_P05_01B.md，明確既有基礎、待辦、分批建議、完整回歸與推送規則；不開始新掉寶程式、不改遊戲數值、不合併main。handoff方案為建議執行細分，非新核定掉寶率或改動既定機制。正式整合後CI需新對話先核對；374為已完成相同runtime/test內容的候選CI。所有原耐久/備份、舊超範圍XP無損遷移、效能、平衡、瀏覽器/實機gate保留。

## 2026-12-01｜V0.5 / LOG-0060｜授權階段合併準備與CI交接
- 基底 ea4c8396388f09efbbb88cda946e75b7103a18ea、main c71c9e2f5e34404197c8806a0a46085950c541e6、PR #2 open/draft/mergeable，compare ahead57/behind0，repository allow merge commit、delete branch on merge=false。使用者明確授權六步程序（merge、tag、main驗證、新分支、文件、交接）。正式整合 Actions 46651029245/job 142654939531 completed success，exact checkout、364 core+10 guard=374/374、strict typecheck、fail/skipped/cancelled/todo皆0，private source archive artifact 15489903709。
- 原workflow僅對舊feature PR有效，擴充同repo feature/v0.1-core 與 feature/v0.5-loot PR及main push，仍contents:read的core gate、三命令/7日archive。因連接器無直接tag creation操作，新增受限的一次性tag job：只在main push before=c71c9e2f5e34404197c8806a0a46085950c541e6、成功core-baseline後執行；驗證merge commit兩父、first parent為原main、第二父tree與merge tree一致，使用該job scoped contents:write建立 refs/tags/v0.5-core-checkpoint.1（不覆寫、無force、無release）。先驗證本次CI變更；tag實際建立與main測試待驗證，若權限或規則拒絕則停止並報告。不改branch protection。這是checkpoint非正式release，原P01-03b及瀏覽器/耐久/效能/經濟gate仍在。
- 預定保留完整merge歷史與原feature分支，從合併後main建立新feature/v0.5-loot，以含新交接文件的子commit符合新分支push guard；先確認實際main test/tag再進行。P05-01a DONE純核心、P05-01b TODO、父項DOING。未新增遊戲功能或修改數值。
