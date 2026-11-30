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
