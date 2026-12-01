# 無盡之塔｜開發計畫 DEVELOPMENT_PLAN

更新日期：2026-12-01  
計畫修訂：9（LOG-0010）  
目前里程碑：V0.2 天賦核心第一批與 P01-03a 本地推送檢查已實作；V0.1 完整驗收仍未完成。  
目前分支：feature/v0.1-core；main 為 V0.0 merge c71c9e2。  
下一個任務：P02-01 關鍵天賦/內容、P02-02 技能石/插槽；完整 checkout 後重跑86項案例；環境依原計畫延後。

## 1. 不可遺失的核心目標
單機 Web ARPG；永久角色養成；每次升級獲天賦點；自由搭配天賦、主動/輔助技能石與裝備連線；打怪掉裝備、技能石及資源；死亡保留已提交的永久進度且從塔 1F 重來；越高層怪物越複雜；不跑圖、不解任務、不強制重刷副本。ChatGPT + Codex 原始碼開發，GitHub 是唯一正式版本來源。
技術基準：純 TypeScript 核心＋React UI＋Phaser 4 候選（相容性/效能驗證後才鎖定）、Vite、IndexedDB、Vitest、Playwright。實際版本待驗證。
任何已確認核心目標變更需使用者同意；暫定數值可在測試後調整並記錄原因。

## 2. 任務清單與驗收
執行順序（使用者已確認）：checkpoint → 天賦 → 技能石/裝備/Build → 無畫面戰鬥/高塔 → 永久養成 → 模擬 → 環境搭建/瀏覽器整合 → 視覺、效能與實機驗收。跨版本先行只代表獨立核心程式可開發，不代表 V0.1 或 V0.2 正式完成；不得跳過原始內容規格、測試或 release gate。P01-03a 不依賴瀏覽器/npm，應先行。
狀態：DONE=完成且已提交；REVIEW=待審查/合併；TODO=未開始；DOING=實作中；BLOCKED=受阻；DEFERRED=依使用者確認延後但驗收仍保留。不得僅以文件存在判定程式完成。

| ID | 狀態 | 工作及完成標準 | 依賴 |
|---|---|---|---|
| P00-01 | DONE | GDD、架構、系統規格、AGENTS 已提交（3187057） | — |
| P00-02 | DONE | 建立日誌/計畫與每次推送規則；對應 LOG-0002 | P00-01 |
| P00-03 | DONE | 審查 PR #1 並合併；確認 main 含完整規格 | P00-02 |
| P01-01 | DEFERRED | 確認官方 Phaser 4 穩定版本、API、Node/npm；記錄 ADR 與選型理由 | P00-03 |
| P01-02 | DEFERRED | npm workspaces、strict TS、React/Vite、Phaser 最小場景、鎖定依賴；本地可啟動 | P01-01 |
| P01-03 | TODO | 開發與驗收自動化（拆為 P01-03a/b，兩者均完成才算 DONE） | P01-03a/b |
| P01-03a | DONE | 不依賴 npm 的 Git 推送範圍雙文件檢查、local pre-push；測試新增/更新/缺失/歷史保護；10項本地測試通過，需每 clone 安裝 | P00-02 |
| P01-03b | DEFERRED | lint/typecheck/Vitest/build/Playwright、CI 安裝/執行及 GitHub Actions 雙文件檢查 | P01-02、P01-03a |
| P01-04 | DEFERRED | Phaser benchmark：100/300/500 怪物、1000 投射物、p95 frame/sim tick、10 分鐘記憶體；桌面與實機手機證據或明列未驗證 | P01-02 |
| P01-05 | DOING | 純 TS seeded RNG、固定 tick、穩定 ID 與順序；相同種子/輸入重播一致；checkpoint/restore 已實作，動態實體待完成 | 純 TS workspace（已可用） |
| P01-06 | DOING | 屬性、flat/increased/more、轉換、爆擊、抗性與傷害事件；測試邊界 | P01-05 |
| P01-07 | DOING | 觸發佇列、冷卻與事件上限；防遞迴；完整延遲/多目標整合及 V0.1 gates | P01-05/06 核心；最終 P01-03/04 驗收 |
| P02-01 | DOING | 天賦圖、可達性、配置/退點基礎已實作；完整回歸、關鍵天賦及內容擴充待完成 | 純 TS 屬性/詞綴契約（已可用） |
| P02-02 | TODO | 裝備、詞綴、插槽圖、技能石相容性與連線；先 2 主動/3 輔助 | 純 TS 傷害/事件/技能契約（已可用） |
| P02-03 | TODO | 編譯 Build、裝備切換原子操作；擴至 V0 初始內容 | P02-01/02 |
| P03-01 | TODO | 競技場核心、移動、瞄準、怪物 AI、碰撞、至少兩種技能；先無畫面；動態實體/延遲/多目標同步補齊 P01-05/06/07，瀏覽器呈現延後 | P02-03 |
| P04-01 | TODO | 高塔生成、精英、2 Boss、20F；低層快速清理但不跳層 | P03-01 |
| P04-02 | TODO | 死亡回 1F，最小永久存檔；重載保留已提交獎勵 | P04-01 |
| P05-01 | TODO | XP/升級、掉落、技能石成長、工坊；經濟與改造保底 | P04-02 |
| P05-02 | TODO | IndexedDB 原子交易、版本遷移、匯入/匯出、多分頁保護與獎勵去重 | P05-01 |
| P06-01 | TODO | Build 分析器、木樁、批量模擬、至少 3 可行流派 | P05-02 |
| P07-01 | TODO | 手機操作、UI、可及性、原創美術/音效；PWA、Vercel 預覽；實機遊玩 | P06-01、P01-01/02/03/04、P01-05/06/07 完整驗收 |
| P10-01 | TODO | V1.0：50F、180 天賦、24 主動/40 輔助、6連；完整驗收 | P07-01 |
| P20-01 | TODO | V2：100F＋無盡，擴充天賦/怪物/裝備 | P10-01 |

內容數量與 benchmark 目標為暫定開發規模，不是假稱實測結果。詳細版本 gates 參考 docs/ROADMAP.md 與相關系統文件。

## 3. 下一次工作包（交接）
1. 讀取 AGENTS.md、本文件、DEVELOPMENT_LOG.md 最新項、docs/DEVELOPMENT_STATE.md、Git status 與實際分支。
2. PR #1 已合併；核對 feature/v0.1-core 最新提交與 PR，不在落後分支開工。
3. 核心優先：P01-03a 本地推送 guard 10項測試通過，安裝說明見 docs/PUSH_GUARD.md；天賦12項重跑通過（局部 typecheck）。舊64項上批紀錄通過但尚未取得完整 checkout 重跑。下一步 P02-01 關鍵天賦/內容，P02-02/03 技能石/插槽/裝備/Build 編譯、P03/04/05/06。取得完整 checkout 後重跑86項（76 core +10 tooling）。環境階段與原有 gates 不變。
4. 驗證後更新日誌與計畫：每個任務實際狀態、測試、風險、下一步。提交並推送同一批變更。
5. 若出現阻塞，列出原因及替代方案，停止依賴此任務的工作，不將其標為完成。

## 4. 每次推送前必須更新
- 更新本文件的日期、修訂編號、目前里程碑/分支、受影響任務狀態、下一任務與阻塞；若任務狀態不變也要記錄本批工作及下一步。
- 追加 DEVELOPMENT_LOG.md 新項，記錄對應任務、實際修改、驗證與未完成事項。
- 規格變更要同步更新對應 docs，版本里程碑變更更新 ROADMAP，使用者可見變動寫 CHANGELOG，狀態摘要同步 DEVELOPMENT_STATE。
- 同一 Git push 範圍含兩份文件的實質變更。不可事後再補一個無紀錄的程式推送；若工具只能逐次遠端提交，先建立完整 tree/commit 再更新分支。
- 不預填本次 commit 自身 SHA（循環依賴）；以日誌 ID、基底 SHA、PR 與 git log 查詢實際提交。

## 5. 計畫修訂與阻塞
- rev 1 / LOG-0002：加入每次推送雙文件更新、細分可追蹤任務 ID、V0.1 CI/pre-push 防漏檢查。
- rev 2 / LOG-0003：PR #1 已合併；純 TS core 第一批實作及 8 項本地測試通過。P01-01/02 部分完成但 npm DNS 受阻；P01-05/06 先開發不依賴 browser 的子項，尚未通過完整 gates。
- rev 3 / LOG-0004：實作單次命中傷害計算及基礎事件（17 項測試通過）；P01-06 仍 DOING，P01-05 尚缺 ID/完整 replay，P01-07 待實作。flat 傷害以每類 added vector 傳入，防轉換重複加值。
- rev 4 / LOG-0005：實作穩定 ID、完整事件上下文及有界 trigger intent 排程（累計29項通過）。P01-07 DOING，P01-05/06 仍 DOING；排程不等同實際施法，完整世界整合/replay/checkpoint/異常狀態待完成。暫定限制見 COMBAT_RULES；不變更核心遊戲方向。
- rev 5 / LOG-0006：整合最小同步單體 CombatWorld，實際扣除資源/冷卻/傷害/觸發、死亡去重、同 seed 重播與整 tick 回滾；40項測試重新執行全通過。暫定每 tick 16 直接施法＋240觸發 intents，無效 intent 不返還觸發預算/冷卻。不等同完整戰鬥或持久存檔。P01-05/06/07 仍 DOING。下一步異常/DOT、恢復及 checkpoint；P01-03 無依賴雙文件檢查可並行。
- rev 6 / LOG-0007：六種異常與 DOT/恢復、轉換浮點容差已實作；52項測試通過。64全局異常/208 trigger 暫定上限，冰凍有恢復窗口；尚無群怪效能、正式內容或持久還原，P01-05/06/07 仍 DOING。
- rev 7 / LOG-0008：checkpoint schema v1 及 completed-tick 還原完成；64項測試通過（52+12）。使用者確認核心優先，環境 P01-01/02/03b/04 延後，P01-03a 拆分為不依賴 npm 的推送檢查。P02-01/02 不再依賴完整瀏覽器 gate；正式驗收未取消。下一個工作包 P02-01，並行 P01-03a。
- rev 8 / LOG-0009：天賦圖核心第一批 19節點含免費起點，12項新測試通過；P02-01 DOING，關鍵天賦/正式內容與完整回歸待完成。P01-03a 未實作。下一步先補 push guard 與完整回歸，再技能石/插槽。
- rev 9 / LOG-0010：P01-03a 本地 Git 推送檢查程式/Hook/安裝文件與10項測試完成；已實際測試拒絕/成功 push 到本地 bare remote。天賦12項重跑及局部 typecheck 通過，舊64項未重跑。每 clone 需安裝，API/CI 不自動執行。P01-03b仍延後。下一步關鍵天賦與技能石/插槽。
- 目前環境限制：上一批 npm registry EAI_AGAIN，本批依使用者確認未重試。無 lockfile、Phaser/React/Vite runtime、CI 或效能證據；Node test runner 暫用。
