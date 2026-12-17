# 新對話唯一啟動入口｜無盡之塔 GOV 1.0
不要複製長篇舊聊天。GitHub KL-4ndroid/endless-spire 為正式來源；目前治理候選在 feature/v0.5-inventory / PR #5，未合併 main；PLAY PR #6 獨立。其他分支需從此 ref 讀治理文件，不能假設已經合併。
## 冷啟程序（每次）
1. 讀本檔、AGENTS.md、GAME_CONSTITUTION.md、PROJECT_STATE.json、TASK_REGISTRY.md；讀 MASTER_PLAN 及必要 ARCHITECTURE_MAP/SYSTEM_CONTRACTS/ACCEPTANCE_MATRIX、TECHNICAL_DEBT、原規格。僅需最新 plan header/相關任務/最新 log，不必載入全部歷史。
2. 透過 GitHub 取實際 repo/PR/base/head/branch、最新 CI/Jobs、exact checkout/full logs/counts/blob hashes；PROJECT_STATE 記錄上次驗證證據與截至該次的觀測，不是目前 live head，也不能自我寫入含自身 commit SHA。若與實際 ref/證據衝突，停止寫入，辨識未完成 commit/CI 或他人變更；不可自行回滾或覆蓋。
3. 選擇角色：DIRECTOR 管優先序/規格；CORE 管 packages/core 及 core CI；BUILD 管養成內容（若同 core 檔，依 CORE 序列協調）；PLAY 管 apps/web 及專用 CI；BALANCE 管模擬/數值證據；REVIEW 唯讀獨立驗證。每次只一個主要責任；同檔不可並行寫。角色不等於新增權限或常駐 agent。
4. 核對 work.active/next、依賴、GOV gate、授權與禁止範圍，說明本批可交付物/測試。若 CI 未完，只做不干擾的只讀工作；若失敗先修復同批。已驗收不得重做；候選必須正式整合複驗。V18.2 在 GOV-01 完成前不得實作。無使用者授權不得改 main、其他分支、部署或核心理念。
5. 小批次，保留既有功能/測試/資料。每次 push 同一 commit/range 更新 DEVELOPMENT_PLAN、DEVELOPMENT_LOG、CHANGELOG、相關文件及 PROJECT_STATE；確認舊 log prefix、修訂/最新 ID、實質變更、路徑範圍。用 exact expected head CAS，無 force；上傳後讀回遠端及啟動 CI，記錄結果。文件狀態不得提前升級。保留 30min/job，超時只分拆全覆蓋。
6. 結束回覆：repo/branch/PR、實際最新 SHA、正式/候選/未驗收、CI link/status、修改檔、阻塞/決策、唯一下一步及是否需製作人。若突然中斷，以實際 head/CI 和 git 歷史恢復；尚未 push 的內容視為不存在，勿把聊天文字當已完成程式。
## 分支協調
main 穩定，CORE PR #5、PLAY PR #6 不自動合併。兩邊 LOG/rev 是 branch-local；合併前保留雙方完整原史，canonical main log prefix 不改寫，新增全局唯一序號引用原分支 SHA/ID，重新核對契約及所有 gate。發現相依變更由 DIRECTOR/REVIEW 報告製作人，未授權不動他人 branch。不要依賴短 SHA 或聊天中的舊狀態。
## 新窗口指令
正式接續 THE ENDLESS SPIRE（KL-4ndroid/endless-spire）。先讀 feature/v0.5-inventory 的 HANDOVER.md，核對 AGENTS、PROJECT_STATE、遊戲憲章、實際 refs/CI/任務及授權，再接續唯一已授權的下一步。不得擅自修改憲章、跨分支、合併 main 或跳過 gate。若當前治理要求獨立冷啟審查，以 REVIEW 角色唯讀輸出證據，不執行開發。

## GOV-01b.2 policy supplement
State work.role/batchKind, review counters and prior governance CI evidence are mandatory. On the CORE branch policy checks linear immutable history from GOV anchor, protected constitution blob, allowed paths and review deadlines; prior run/job metadata is checked in CI using read-only Actions permission. Full logs/count/hash checks remain mandatory manually. GOV-01c must use a different conversation, read-only, report exact reviewed commit and CI, findings with severity, actual read paths, next task and restrictions; producer confirms actual independent review before tracking GOV_REVIEW.md and transitioning from review-required to accepted in a separate docs-only REVIEW batch. A report field does not establish human identity. Do not fabricate or self-approve. Review resets require evidence tied to prior head; feature vs repair classification is independently reviewed. Main integration and constitution amendments require separate approved policy/contract reconciliation.

## GOV-01c cold-start entry (LOG-0174)
GOV-01a/b passed 813/813 at the verified baseline in PROJECT_STATE.json. Current state review-required; no gameplay write. The independent reviewer must use a genuinely new conversation and live latest refs, exact current CI success and logs; never copy this log's conclusion as their own review. Report reviewed full SHA, run/jobs/counts/blob evidence, actual file paths read, original game invariants, authority and current task, architecture/contract and governance consistency findings with P0/P1/P2/P3 and evidence, unresolved release/debt gates, and pass/blocked result. If CI still running or evidence incomplete, return pending/blocked, not pass. Owner confirms actual independent report; a separate docs-only REVIEW commit records GOV_REVIEW.md and structured reviewEvidence tied to its immediate predecessor, then validates all gates before V18.2. No self-approval, no merge, no PLAY/main changes.

## GOV-01 closure candidate (LOG-0175; supersedes dated LOG-0174 task status)
Producer accepted the independent review in GOV_REVIEW.md. PROJECT_STATE governance accepted records producer acceptance; work.status pending-ci records this docs-only closure candidate at submission. Do not resume V18.2 until live exact closure HEAD, full core/guard/governance CI (779+10+10+14=813), strict typecheck, zero fail/cancel/skip/todo and Git tree/log blob parity are independently confirmed. No additional governance phase is required; upon verified success the unique next task is V18.2, and the next authorized CORE batch records the verified closure evidence. On pending/failure do not implement gameplay. REV-002–REV-006 remain open P2/P3 deferred debt; no original gate removed. Main/PLAY integration or constitution edits remain separately authorized.

## LOG-0176 — GOV-01 closed; CORE resumes
Closure exact 65d940dc286065b5f0d64eb32f96b8e2cb7f87c8 / Actions 47870400977 fully verified 813/813 and 122/122 +20/20 blob parity. V18.2 is now active; first CORE feature candidate pending exact CI expected 817. Preserve all original gates; no V18.3 until V18.2 acceptance. Current state and live refs take precedence over dated entries.

## LOG-0177 — V18.2 repair gate
Run 47880046112 cancelled at 30min, 782/783 core, one diagnostic assertion failure (#711), 24/24 governance. Last full accepted evidence stays GOV closure. Repair candidate adds canonical check and inventory-only core-baseline (remaining 57 files, expected 715 core+10 guard, archive) + core-retirement (one file, expected 68 core), strict typecheck and exact blob logs both, governance 24; all 3 jobs must pass, aggregate 817, exact file partition and hashes required. No V18.3 until acceptance. Preserve feature count 1.

## LOG-0180 — authorized CORE+PLAY integration (supersedes earlier branch routing)
Read integration/v0.5-core-play until INT-01 candidate is accepted and exact tested commit is promoted to main; then main is canonical governance authority. PROJECT_STATE.authority main is target authority, not a claim of completed promotion. Confirm live main, integration and original PR #5/#6 refs, exact full combined CI/log/blob evidence and main push CI before V18.3b. While pending/failing, do not edit original branches or resume features. Two-parent history retains both original branch logs; use canonical LOG-0180+ only. Continue from verified integrated main on feature/v0.5-continuation; no direct main feature pushes, no public deployment. Future main promotion separately approved. Role scopes/cadence and all original browser/durability/release gates remain.

## LOG-0181 — integration repair gate
First combined PLAY CI passed but CORE typecheck and governance fixture failed. Only pure core type environment, isolated CI install and synthetic fixture repaired; full exact new 881 Node +15 browser gate remains mandatory. Keep main and both original branch refs unchanged until all candidate jobs and evidence pass; main push CI required before V18.3b. No feature counter change.


## LOG-0182 — INT-01 integrated-verified; CORE continuation
Main and integration exact 2a16c368f20f81faef46b13e437de22a976285d6 passed full combined CI and 489/489 blob parity each. INT-01 accepted; read main as canonical authority and feature/v0.5-continuation as active CORE development ref. This docs-only checkpoint awaits full exact CI before V18.3b. Never write original CORE/PLAY branches or main without separate authorization; keep all original gates.


## LOG-0183 — V18.3b.1 candidate
LOG-0182 fully accepted; detached schema19 continuation candidate on CORE PR #7, 884 Node +15 browser pending. No new persisted schema or public writer. Verify exact CI first, then actual terminal/extraction and atomic publication. V18.4+ blocked; main/PLAY unchanged.


## LOG-0184 — V18.3b.2a candidate
LOG-0183 accepted 884 Node+15 browser. Detached same-encounter extraction interruption/resume candidate pending 887 Node+15 browser. No terminal channel, public writer or V18.4+; verify full exact CI before V18.3b.2b. Independent architecture review at 5 effective features or before major boundary change.


## LOG-0185 — recovery checkpoint
LOG-0183 attempt 1 remains historically accepted, diagnostic attempt 2 failed at startup. Latest-run evidence references moved to still-green LOG-0182 only; runtime/tests unchanged, expected 887 Node+15 browser, effective count 4. Verify exact repair HEAD full CI before any feature; root cause of startup failure still unknown.


## LOG-0186 — accepted LOG-0185, docs checkpoint pending
Exact LOG-0185 6d9c3d9add49ec5d92ceb3cbcceba04db2f9f62f: CORE 48132621700 attempt 3, PLAY 48132621482 attempt 2, all seven success, 902/902, 491/491 logged blob rows; evidence PR #7 comment 7706117005. CI startup recovered after producer made repository public. Current docs checkpoint requires same full CI; then V18.3b.2b real terminal outcomes, independent review at effective feature 5/before public atomic writer. CORE can continue in chat; collect genuine local blockers for consolidated Codex handoff. No main/PLAY/constitution change, no new feature count.


## LOG-0187 — terminal continuation candidate
Main e71f0ffdaa524776df233db107a38fda46cca66d fully accepted (902/902, 491/491). V18.3b.2b candidate on continuation: actual terminal extraction/death through existing retirement proof, no external writer, 906 expected. Local typecheck, test syntax and one targeted actual lethal cursor case pass; other three new integration tests require full CI. Local fourth fixture death/clear paths fit bounds; full extraction probe incomplete. Producer approved substantive development batches with concentrated acceptance, no gate waiver. Effective count 5, independent architecture review after exact candidate CI and before V18.3b.3. No main/PLAY/constitution change.


## LOG-0188 — G05 accepted by producer; closure CI pending
Independent REVIEW LAB PASS at 7efca327abee48d50f75a5d9171f466c3a9773d2, 906/906, 491/491; producer accepted 2026-12-16. GOV_REVIEW records report and six open findings. Effective count 5, lastArchitectureBatch 5, lastGameDesignBatch 0. After full closure CI directly implement V18.3b.3: exact store bytes/reachable history, typed legal commands, one CAS, full ACK unit, conflict/prewrite/lost ack/cold reload/negative terminal/bounds/legacy tests. G05-003 legal archived pickup in complete lifecycle, G05-005 V18.4/V19. No new governance phase, no main/PLAY/constitution changes.


## LOG-0189–0190 — V18.3
LOG-0189 accepted 915/915, 495/495. LOG-0190 preparation/pickup/start candidate: 918 expected; exact full CI then remaining V18.3 gates. V18.4+ blocked; no main/PLAY/constitution changes.


## LOG-0191 — 基礎版優先
LOG-0190 verified 918/918, 495/495. Test-only public extraction refinement pending 918 full CI. Prioritize normal loop, safe >300 command solution, representative repeated cycles; optional extra rare-case coverage deferred/open. No weakened trust or original release gates.
