# 任務登錄索引
原 P00–P20 ID 及詳細驗收保留於 [DEVELOPMENT_PLAN](DEVELOPMENT_PLAN.md)，其歷史紀錄不可改寫。正在執行的唯一 CORE 治理/開發步驟由 PROJECT_STATE.json 的 work 指定；此檔描述依賴與退出條件，不另維護易過期的逐項狀態。
| ID | 任務 / 完成條件 | 依賴 |
|---|---|---|
| GOV-01 | 開發制度；完成 a/b/c 才解除 V18.2 阻塞 | V18.1 正式驗收 |
| GOV-01a | 建立十個治理入口、AGENTS 啟動規則、狀態與驗證腳本；原 core/PLAY 不變 | GOV-01 |
| GOV-01b | 同 SHA 完整 core/guard 與治理檢查、錯誤注入測試、精確 tree/日誌/規格比對；確認治理不是僅文件 | GOV-01a |
| GOV-01c | 另一個新對話只讀冷啟：不依賴舊聊天，辨識實際 head/CI、授權、下一步、未驗收/衝突、重複或跨分支改動；記錄獨立審查結果，完成後才能解除暫停 | GOV-01b |
| V18.2 | 可信歷史證據與舊 schema 17/18 安全遷移；原始 bytes/資產比對 | GOV-01 完成 |
| INT-01 | 製作人授權 CORE+PLAY 合併；精確整合CI、main提升與複驗 | V18.3a及PLAY現有驗收 |
| V18.3 | 通用死亡/撤退/重啟，不設固定輪次 | V18.2 |
| V18.4 | 解除 300 指令全歷史重播依賴，不降低可信性 | V18.3 |
| V18.5 | 多輪真實戰鬥、拾取/退休/重啟、資產守恆與故障 | V18.4 |
| V19 | 即時交易效能、長時間壓力及原 P05-01c gates | V18.5 |
| P05-01d | 技能石 XP/品質 | P05-01c |
| P05-01e | 工作坊/資源消耗 | P05-01d |
| P05-01f | 永久生存精通 | P05-01e |
| P05-02 | 真實 IndexedDB 耐久/遷移/多分頁/備份 | P05-01 |
| P05-03 | 養成與經濟整合 | P05-02 |
| P06-01 | Build lab/平衡 | P05-03 |
| P07-01 | CORE+PLAY 整合、實機與發布驗收 | 原 plan gate |
| P10-01 | V1 | P07-01 |
| P20-01 | V2 | P10-01 |
## PLAY LAB
PR #6 獨立，讀該 branch 的 apps/web/PLAY_LAB.md、ALPHA_ACCEPTANCE.md 與該分支最新 plan/log。PLAY 工作狀態只由其實際 head/CI 及文件判定；CORE 不覆寫、不要把兩分支本地 LOG 編號當全局唯一。合併或同步規格需製作人授權。

GOV-01b.2 (substep of GOV-01b): verify additional policy tests, exact Git history checks and previous Actions run/job metadata; all 813 expected tests across separate suites. GOV-01c requires independent new-window report and producer confirmation. No gameplay resume before accepted.

LOG-0174: GOV-01a/b exact baseline accepted 813/813. GOV-01c is the sole active/next task; status review-required, state-transition CI pending. V18.2 remains blocked until independent cold-start, explicit producer confirmation, documented acceptance and CI.

LOG-0175: GOV-01c independent review PASS and producer confirmation recorded in GOV_REVIEW.md. GOV-01 closure candidate pending exact full CI/log/count/blob parity at actual closure HEAD; V18.2 is unique next task only after that gate. REV-002–REV-006 deferred, no additional governance scope. V18.3–V19 retain original dependencies.

LOG-0176: GOV-01 formally closed with exact closure CI; V18.2 active, validated flat legacy migration candidate awaiting full CI. V18.3+ blocked until V18.2 exit criteria met.

LOG-0177: V18.2 repair after #711 diagnostic assertion and 30min cancellation; full disjoint 58-file CI, 817 expected. V18.3+ blocked.

LOG-0178: V18.2 pure-core accepted at eba748e with complete 817/817; V18.3 is sole next task after current docs checkpoint CI. V18.4–V19 blocked. Durable backup/IndexedDB/release gates remain. Original REV-002–006 exact findings recovered, all deferred.

LOG-0179: V18.3a detached generic retirement/start candidate pending 820/820. V18.3b integrates validated migration/history, real terminal and extraction commands, exact atomic publication/retry. V18.4+ blocked; no new round-specific save schema.

LOG-0180: INT-01 active, V18.3b next only after exact candidate and main CI. Both independent source histories retained; PLAY remains session-only, all release gates pending.

LOG-0181: INT-01 repair after initial CORE/GOV failure, all PLAY jobs passed but no combined acceptance. Full 881 Node and 15 browser retest, exact history and hashes before main; V18.3b remains blocked.


LOG-0182: INT-01 integrated-verified at exact main 2a16c368f20f81faef46b13e437de22a976285d6 (881 Node +15 browser, all CI and blob parity). V18.3b sole next runtime task after continuation docs checkpoint exact CI; V18.4+ blocked.


LOG-0183: V18.3b.1 detached migration-to-command bridge candidate, 884 Node +15 browser pending. V18.3b still requires positive actual terminal/extraction and atomic writer; no V18.4+.


LOG-0184: V18.3b.2a detached same-encounter extraction end/resume candidate pending 887 Node+15 browser; terminal outcomes and atomic publication remain required.


LOG-0185: V18.3b.2a CI startup blocker; evidence pointer repair only, no scope/count change. Full 902 tests and exact blobs required before next feature.


LOG-0186: V18.3b.2a accepted at exact LOG-0185 with 902/902, 491/491; docs checkpoint pending same gate. Next V18.3b.2b then independent architecture review; V18.4+ blocked.


LOG-0187: V18.3b.2b terminal channel/retirement candidate, expected 906/906. Next full exact CI then independent architecture review at effective feature 5; only then V18.3b.3. V18.4+ blocked.


LOG-0188: producer accepts G05 independent PASS at exact LOG-0187. REVIEW closure candidate requires unchanged 906 full tests. Next V18.3b.3 one substantive batch after CI; G05-001/002/004/006 included, G05-003 full lifecycle, G05-005 V18.4/V19. V18.4+ blocked; major authority review and all original gates retained.


LOG-0189: V18.3b.3 schema20 atomic save candidate. G05 closure verified at exact LOG-0188 (906/906, 491/491). One exact CAS per nonempty batch; ordered ACK replay, exact-byte retry, schema19 read/explicit legacy migration, no caller asset authority. 805 core +10 guard +28 governance +57 web +15 browser =915 expected; full CI pending. G05-001/002/004/006 remain open pending acceptance, G05-003 lifecycle and G05-005 V18.4/V19 deferred. V18.4+ blocked; main/PLAY/constitution unchanged.


LOG-0190: LOG-0189 V18.3b.3 candidate-verified 915/915 and 495/495; V18.3b.4 preparation/pickup/start feature candidate. Optional prepareOnly:true on actual terminal retirement/extraction, explicit legal start, old auto-start history unchanged, schema20 unchanged; existing pickup entitlement/phase rules retained. 808 core +10 guard +28 governance +57 web +15 browser =918 expected; full CI pending. G05-001/002/006 verified at LOG-0189; G05-003 pending public lifecycle test; G05-004 negative/boundary and final-tick kernel coverage verified, public reachable same-tick coverage remains open; G05-005 deferred. V18.4+ blocked; main/PLAY/constitution unchanged.


LOG-0191: producer requests basic runnable version before V19, avoid overengineering. LOG-0190 accepted 918/918, 495/495; G05-003 public archived pickup verified. Existing full-extraction test now uses public schema20 CAS, retains oracle/paused/resumed coverage. No new runtime schema or feature count; 918 expected, pending CI. Prioritize ordinary complete loop, safe solution beyond 300 commands and representative repeated cycles; defer extra rare public same-tick coverage (G05-004 remains open, internal kernel already tested) and optional optimizations. Original data safety/regression/review gates retained; no claim of V18.4/5 completion, no durable/release claim. V18.4+ remain blocked until basic V18.3 gate confirmed.
