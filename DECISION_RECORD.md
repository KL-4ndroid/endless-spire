# 決策登錄｜摘要索引
既有歷史保留在 DEVELOPMENT_LOG.md 及 docs/adr/；此處記錄重要決策的來源，不複製完整歷史。編號以 GOV-D-xxx，與分支 LOG 分離。
| ID | 決策 / 理由 | 權威來源 |
|---|---|---|
| GOV-D-001 | 遊戲理念與 core-first 不變；不把 headless 測試當實機完成 | LOG-0008/0012/0017/0032/0033、GDD/AGENTS |
| GOV-D-002 | GitHub 為唯一正式版本來源；對話可替換，狀態由精簡 JSON/文件與實際 refs/CI 決定，不依賴記憶 | 製作人 2026-12-07 授權 GOV-01 |
| GOV-D-003 | 先以 CORE PR #5 建立治理候選，暫不改 main/PLAY；其他分支須讀同一治理入口，實際採用或合併另需協調/授權 | GOV-01 範圍 |
| GOV-D-004 | 角色為工作責任而非六個持續執行的 agent；預設序列開發，獨立審查不與實作者混同；讀取與寫入權分開 | GOV-01 範圍 |
| GOV-D-005 | 每 5 個有效功能批次架構審查、每 10 批全局邏輯審查；主要里程碑、存檔/契約變更、合併與試玩另有強制 gate；失敗重試/文件提交不算新功能批次 | 製作人核准 GOV-01 方案 |
| GOV-D-006 | V18.1 已驗收，V18.2 暫停至 GOV-01 通過；維持全部原 gate；不新增逐輪特化 | LOG-0171、GOV-01 |
| GOV-D-007 | 治理檢查只驗證文件一致性，不證明遊戲正確或遠端資料真實；需要實際 CI 證據及新對話冷啟 | GOV-01 實作決定 |
新決策：日期、ID、狀態（proposed/approved/superseded）、來源/授權、理由、替代案、影響契約/遷移/驗收、關聯 commit/log；保留被取代記錄。影響憲章、發布門檻、破壞性資料或跨分支合併必須製作人確認。

GOV-D-008 (LOG-0173, implementation candidate): freeze constitution blob at GOV adoption anchor, guard immutable linear history and scope; structured review evidence and cadence, read-only CI metadata. Separate owner-approved policy amendment required; no claim of cryptographic owner/reviewer identity or remote enforcement beyond CI.

GOV-D-009 (LOG-0175, producer approved 2026-12-08): accept independent GOV-01c PASS at 3c03acc2ab9fc844b0be447f0f8cc7871c0dd48c / CI 47816571748; authorize docs-only closure, retain REV-002–REV-006 as deferred technical debt, do not change constitution or other branches. Exact closure HEAD full CI required before V18.2; no other governance development phase authorized. See GOV_REVIEW.md.

GOV-D-009 / LOG-0180: producer authorized INT-01 merge verified CORE and PLAY into main. Exact two-parent integration, no squash/history loss, canonical log prefix + immutable PLAY history index, scope-checked policy transition, split core and combined browser CI; main only after candidate full PASS, then main CI; original branch heads retained. No constitution or release scope change.


GOV-D-010 / LOG-0187 (approved 2026-12-15): producer requested headless development priority and concentrated large-batch acceptance. Group logically related code/tests in substantive batches, avoid redundant docs-only checkpoints, retain per-push atomic documents and original full exact CI, independent review cadence, main authorization, device/durability/release gates. No governance policy amendment or gate reduction.


GOV-D-011 / LOG-0188 (producer approved 2026-12-16): accept independent G05 PASS for exact LOG-0187, record REVIEW transition at count 5, retain six findings with original severity and exit conditions, preserve all prior debt and gates. Continue V18.3b.3 directly after closure CI, development-first and concentrated acceptance; no main merge or policy amendment.


## LOG-0191 — 製作人基礎版優先指示
2026-12-17 Asia/Taipei: 「盡量快速把V19之前的工作完成 不要太複雜，先完成基礎能正式跑起來的版本即可」。Implementation interpretation: combine work, avoid extra architecture/schema/rare-case exploration unless required for normal progression or data integrity. V18.4 still requires addressing 300-command interruption safely; merely raising the limit is not original V18.4 completion. V18.5 representative real multiple cycles first. Keep incomplete original acceptance and deferred debt explicit; no main merge authorization or durability/release waiver inferred.
