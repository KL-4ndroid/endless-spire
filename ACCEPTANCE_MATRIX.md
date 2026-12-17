# 驗收矩陣｜不得以綠燈代替完整證據
狀態定義：planned、implemented、candidate-verified、integrated-verified、release-verified。每項只能在對應證據存在時提升；舊 DONE 純核心子項不等於瀏覽器/發布完成。
| Gate | 適用範圍 | 必要證據 |
|---|---|---|
| G01 版本/授權 | 每批/交接 | repo、branch、PR、實際 head/base、上次通過 SHA、寫入範圍；預期 head CAS，不 force |
| G02 文件/治理 | 每 push | root plan/log/changelog 原子更新、舊 log 前綴、revision/ID、實質差異；治理採用後 PROJECT_STATE 同步，治理檢查；CI 不等於已配置 branch protection |
| G03 核心 | 每核心批次；GOV 初次 | exact checkout/完整 logs、strict typecheck、全部 core/guard 計數、零 fail/cancel/skip/todo、blob SHAs；每 job 30 分鐘，超時分拆不減覆蓋 |
| G04 交易/資料 | 任何存檔、資產、遷移變更 | 真實流程、守恆、重複/過期/非法輸入、CAS conflict、lost ack、冷重載、遷移備份/失敗不破壞、不可達歷史拒絕；memory 不等於 durable |
| G05 架構/契約 | 5 個有效功能批次；主邊界變更即刻 | 獨立 REVIEW LAB 讀實際 diff/import、重複/循環權威、資料邊界、相依及技術債；留 findings/severity/evidence |
| G06 遊戲設計 | 10 個有效功能批次、主要里程碑 | 憲章/原 GDD 對照、玩家循環、Build 質變、低層節奏/精英Boss、非強制農怪；不得用 test count 推論樂趣 |
| G07 整合 | 合併 main 前 | 製作人授權、雙分支契約/LOG 重編協調、完整回歸、確切 SHA、rollback/資料遷移方案 |
| G08 Browser/持久化 | PLAY/存檔接線 | pinned lock、lint/typecheck/test/build/e2e 既有 gate；真正 IndexedDB、匯入匯出/多分頁/故障；Vercel 保護和實際訪問檢查；不公開部署未授權 |
| G09 實機/遊戲性 | 可玩版本及 release | 桌機、iOS Safari、Android，100/300/500 怪、1000 投射物、p95/p99/長幀/input/memory 10min；代表手機 100 怪 p95 frame <=33ms；至少三種 viable Build/每種兩質變、資源/XP 每分鐘、真人試玩 |
| G10 冷啟 | GOV-01c、每次換窗口 | 獨立窗口依 HANDOVER 核對 head/CI/狀態/下一步/禁止範圍；不依賴前窗口總結，記錄實際讀取及阻塞 |
P0 資料/權限/核心錯誤或破壞憲章，P1 無法正常遊玩/失控或阻塞原 gate：不得放行受影響階段。P2 可操作品質問題、P3 改善：列 TECHNICAL_DEBT，明確退出條件。對於未知或無法執行的 gate 標記未驗證，不偽造。架構/遊戲審查計數自 GOV 通過後開始，重試或文件不算有效功能批次；無獨立審查者時保留待審查，不宣稱完成。

## GOV-01b.2 candidate additions
Immutable constitution blob and linear GOV history, atomic doc range, pending governance path allowlist, PLAY exclusion, CORE/BUILD role check for runtime paths, feature batch counter and 5/10 review deadlines (next runtime/feature batch blocked at deadline). Structured review records require role REVIEW, exact reviewed commit, pass, tracked cold-start report, producer confirmation reference, no P0/P1 findings. Metadata check reads prior Actions run/job status and head SHA; actual log counts and blob parity remain manually verified. These checks cannot authenticate reviewer identity or producer confirmation, classify repairs automatically, prevent malicious policy edits, or substitute branch protection. Main integration separately reviewed; no unauthorized policy amendments.

LOG-0180 G07 integration: exact CORE and PLAY parent identities, one authorized merge edge, immutable original core files and PLAY bytes except explicit baseline identity, main/core log prefix, both branches in ancestry, full split core/governance/guard plus web contract, Chromium/WebKit and package manifest on exact combined SHA. Main nonforce promotion only after all pass, exact main CI before next feature. Main/continuation use same full gate. No reduction in device/durable/release requirements.


LOG-0186: LOG-0185 exact full remote acceptance evidence in PR #7 comment 7706117005; all 7 jobs, 902 tests, 491 logged blob rows and verified artifacts. Current docs checkpoint and future runtime remain subject to same full gate; no local evidence substitution or release claims.


LOG-0188 G05: independent architecture PASS and producer acceptance at exact LOG-0187 recorded in GOV_REVIEW. G04/C06/C07 V18.3b.3 requires validated exact bytes, no caller projection, one CAS, explicit ACK unit and lost-ack retry, cold reload, competing writer/prewrite faults, illegal terminal and bounds, compatible backup. No new gate or reduced existing gate; six findings tracked in TECHNICAL_DEBT. Full closure CI before runtime.


LOG-0189: V18.3b.3 schema20 atomic save candidate. G05 closure verified at exact LOG-0188 (906/906, 491/491). One exact CAS per nonempty batch; ordered ACK replay, exact-byte retry, schema19 read/explicit legacy migration, no caller asset authority. 805 core +10 guard +28 governance +57 web +15 browser =915 expected; full CI pending. G05-001/002/004/006 remain open pending acceptance, G05-003 lifecycle and G05-005 V18.4/V19 deferred. V18.4+ blocked; main/PLAY/constitution unchanged.


LOG-0190: LOG-0189 V18.3b.3 candidate-verified 915/915 and 495/495; V18.3b.4 preparation/pickup/start feature candidate. Optional prepareOnly:true on actual terminal retirement/extraction, explicit legal start, old auto-start history unchanged, schema20 unchanged; existing pickup entitlement/phase rules retained. 808 core +10 guard +28 governance +57 web +15 browser =918 expected; full CI pending. G05-001/002/006 verified at LOG-0189; G05-003 pending public lifecycle test; G05-004 negative/boundary and final-tick kernel coverage verified, public reachable same-tick coverage remains open; G05-005 deferred. V18.4+ blocked; main/PLAY/constitution unchanged.


LOG-0191: producer requests basic runnable version before V19, avoid overengineering. LOG-0190 accepted 918/918, 495/495; G05-003 public archived pickup verified. Existing full-extraction test now uses public schema20 CAS, retains oracle/paused/resumed coverage. No new runtime schema or feature count; 918 expected, pending CI. Prioritize ordinary complete loop, safe solution beyond 300 commands and representative repeated cycles; defer extra rare public same-tick coverage (G05-004 remains open, internal kernel already tested) and optional optimizations. Original data safety/regression/review gates retained; no claim of V18.4/5 completion, no durable/release claim. V18.4+ remain blocked until basic V18.3 gate confirmed.
