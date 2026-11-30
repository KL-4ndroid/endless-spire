# THE ENDLESS SPIRE｜無盡之塔

私人開發中的單機 Web ARPG（名稱暫定）。永久角色養成、自由天賦、技能石連線、隨機裝備、高塔挑戰。死亡保留永久成長，從 1F 重新開始。

## 開發狀態
V0.0 已合併；V0.1 獨立核心第四批已實作最小 CombatWorld（單體施法、魔力、冷卻、傷害、實際觸發、死亡去重、整 tick 回滾）。尚無完整競技場、異常狀態或持久存檔。尚無可玩遊戲或 Phaser runtime。
本地驗證：Node 22.16.0、npm 10.9.2、TypeScript 5.8.3。`npm run typecheck`、`npm test`（40 tests pass）使用全域 tsc/Node 內建測試。npm DNS 受阻，尚無 lockfile；正常安裝與瀏覽器驗證待完成。詳見 [ADR-0001](docs/adr/0001-phaser-selection.md) 及開發計畫。

## 永久開發交接（每次推送必讀及更新）
- [開發計畫](DEVELOPMENT_PLAN.md)：任務 ID、目前狀態、驗收與下一步。
- [開發日誌](DEVELOPMENT_LOG.md)：逐次推送紀錄與驗證結果。

## 規格入口
- [AGENTS.md](AGENTS.md)：每次 Codex 任務必讀。
- [GDD](docs/GDD.md)、[架構](docs/ARCHITECTURE.md)、[戰鬥規則](docs/COMBAT_RULES.md)
- [技能](docs/SKILL_SYSTEM.md)、[天賦](docs/TALENT_SYSTEM.md)、[裝備](docs/ITEM_SYSTEM.md)
- [高塔](docs/TOWER_SYSTEM.md)、[平衡](docs/BALANCE_RULES.md)、[存檔](docs/SAVE_SYSTEM.md)、[介面](docs/UI_UX.md)
- [開發狀態](docs/DEVELOPMENT_STATE.md)、[版本紀錄](CHANGELOG.md)

## 協作
GitHub 為規格及程式唯一版本來源。ChatGPT 規劃與審查，Codex 實作與測試，使用者決定方向並試玩。透過 feature branch / PR 整合，保持 main 穩定。原始碼與素材未授權公開。
