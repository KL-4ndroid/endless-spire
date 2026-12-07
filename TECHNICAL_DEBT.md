# 技術債｜GOV-01 初始盤點
本檔不是缺陷已證實清單；已知限制與風險區分。每筆有清理條件，避免無限延伸治理本身。
| ID | 類型/優先 | 目前限制 | 清理條件/責任 |
|---|---|---|---|
| TD-01 | P1 | 固定輪次 schema 17/18 與 300 指令全重播限制 | V18.2–V18.5 CORE：通用生命週期與可信遷移、守恆，非逐輪特化 |
| TD-02 | P1 | 90 次交易診斷 p95 73.7ms（驗收 SHA ff63e6f，非 V18 end-to-end），33.33ms 目標未達 | V19 CORE：可重現效能/長壓，保留權威結果 |
| TD-03 | P0 release gate | 實際 IndexedDB 耐久/多分頁/備份/匯入尚未驗收 | P05-02 CORE+PLAY，未完成不得宣稱永久存檔可靠 |
| TD-04 | P1 | PLAY 使用較早 main，session-only；新核心尚未接線 | P07/P05-02：經核准相容契約、完整跨分支回歸；不合併未授權 |
| TD-05 | P1 release gate | 實機密集效能、試玩爽感及經濟平衡尚未證實 | BALANCE+PLAY：G09 與 P05-03/P06-01，保留原數量及裝置矩陣 |
| TD-06 | P2 | 歷史 plan/state 文件龐大、branch-local LOG/rev 重疊，部分表格舊狀態 | GOV：短入口與現況索引；歷史不改寫，合併時重新編唯一 canonical ID；不盲合併 |
| TD-07 | P2 | 歷史 candidates/ 仍有大量 .txt，並非 active code；可能混淆新窗口 | REVIEW 清點可追溯來源，歸檔方案另審，不在 GOV-01 刪除 |
| TD-08 | P1 | core CI 最慢曾約28.5分鐘；本地 checkout/DNS 曾不可用 | 完整 remote CI，接近30min時按檔案分拆，不降低覆蓋；不假稱本機驗收 |
| TD-09 | P2 | 初始 3 active/6 support 等內容不足，原 V0 目標尚未完成 | BUILD：P02/P05/P06/P07 原 gate，與真實試玩配合 |
| TD-10 | P1 governance | 無獨立冷啟及定期審查證據、治理尚未跨分支採用 | GOV-01b/c：故障檢查、另一窗口冷啟；協調後才正式採用其他分支 |
新增/關閉須記錄實際證據、owner、受影響 gate；不以文件標為 DONE 消除未解風險。

TD-10 update LOG-0173: policy hardening candidate pending CI. Reviewer/producer authenticity, repair classification, policy self-modification and cross-branch adoption cannot be guaranteed by a self-check; independent confirmation and protected integration remain necessary.

## GOV-01c deferred review findings (LOG-0175)
Producer instructed REV-002 through REV-006 remain open P2/P3 follow-up debt, outside GOV-01 scope. The accessible independent report contains aggregate severity, not the original per-ID descriptions or individual severity. Preserve each identifier; do not reconstruct or silently close them. REVIEW/DIRECTOR recover the original report and exact owner/exit condition before triage or resolution.
| ID | Priority | Status | Follow-up |
|---|---|---|---|
| REV-002 | P2/P3 (original individual grade unverified) | open/deferred | Recover original wording, evidence and closure criteria; separate approved batch |
| REV-003 | P2/P3 (original individual grade unverified) | open/deferred | Recover original wording, evidence and closure criteria; separate approved batch |
| REV-004 | P2/P3 (original individual grade unverified) | open/deferred | Recover original wording, evidence and closure criteria; separate approved batch |
| REV-005 | P2/P3 (original individual grade unverified) | open/deferred | Recover original wording, evidence and closure criteria; separate approved batch |
| REV-006 | P2/P3 (original individual grade unverified) | open/deferred | Recover original wording, evidence and closure criteria; separate approved batch |
Known limitations separately recorded (no guessed ID mapping): identity/repair classification/policy self-modification and branch protection are not guaranteed by CI; cross-branch adoption and review cadence remain future gates; action runtime deprecation warning is maintenance, not a failing test. TD-10 cold-start evidence and producer approval now exist; closure CI pending and periodic/cross-branch obligations remain. TD-01–TD-09 and original release gates remain unchanged.

TD-08 update LOG-0177: run 47880046112 hit 30min core limit; split exact tracked core files 57+1 on inventory PR only, no reduction, both strict typecheck, original guard/archive plus governance. All three jobs must succeed; awaiting evidence. TD-02 diagnostic p95 113.1ms (not V18 end-to-end), target unmet.

## LOG-0178 — Original review finding details recovered
Source: original GOV-01c REVIEW LAB PENDING report provided verbatim by the producer in this conversation; previous closure recorded the identifiers but did not have the individual wording. This supplement does not alter the reviewed SHA, original producer approval or final PASS. REV-001 was resolved by the verified CI as recorded above. The remaining findings stay open/deferred:
| ID | Original severity | Original finding | Follow-up (not part of GOV-01) |
|---|---|---|---|
| REV-002 | P2 | 歷史文件存在過期指示 | Mark historical sections as such; preserve original history; verify live refs remain authoritative. DIRECTOR. |
| REV-003 | P2 | PLAY 觀測證據較舊 | Refresh observation only after live PLAY evidence verification; do not modify PLAY branch. DIRECTOR/PLAY. |
| REV-004 | P2 | 治理驗證並非權限強制隔離 | Preserve producer approval and independent review; separately consider actual branch protection with explicit authorization. DIRECTOR/REVIEW. |
| REV-005 | P2 | 政策自我修改與任務順序限制 | Require independent scope/classification and policy-change review; no claim CI proves authorization. DIRECTOR/REVIEW. |
| REV-006 | P3 | CI Action 執行環境警告 | Separately verify compatible action/runtime upgrades and all existing CI gates. CORE tooling. |
No finding closed by this transcription. Original report noted latest PLAY run 47006503288 with four successful jobs at then-observed HEAD, without full test-count/blob recheck; this historical observation is not a new live PLAY acceptance claim.

TD-08 LOG-0178: disjoint CI restored full acceptance; retain 30-minute job cap and complete coverage. TD-02 diagnostic p95 109.3ms, budget unmet.
