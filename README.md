# THE ENDLESS SPIRE｜無盡之塔

私人開發中的單機 Web ARPG（名稱暫定）。永久角色養成、自由天賦、技能石連線、隨機裝備、高塔挑戰。死亡保留永久成長，從 1F 重新開始。

## 開發狀態
V0.0 已合併；V0.3 核心開發中，已實作群怪戰鬥、天賦/裝備/技能連線、異常與召喚。舊 CombatWorld 有檢查點還原，新 PackArena 還原、高塔及永久角色存檔尚未完成。
本地驗證：Node 22.16.0、npm 10.9.2、TypeScript 5.8.3。LOG-0025：`npm run typecheck`（全部14份TS）、`npm run test`（204/204）、`npm run test:push-docs`（10/10）使用全域 tsc/Node 內建測試，全214項通過，先前52項未回歸已清除。npm DNS 受阻，尚無 lockfile；正常安裝與瀏覽器驗證待完成。詳見 [ADR-0001](docs/adr/0001-phaser-selection.md) 及開發計畫。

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

依使用者確認採核心程式優先：先天賦、技能石、裝備、Build、高塔與養成等純 TypeScript；Phaser/React/Vite 環境及瀏覽器驗收延後，原始驗收標準不取消。詳見 DEVELOPMENT_PLAN Rev.7 / LOG-0008。

LOG-0009：V0.2 天賦核心第一批（19節點含免費起點、配置/退點、版本化 JSON、詞綴輸出）。12項新增測試及局部 strict typecheck 通過；上批64項未在本批重跑。完整回歸、關鍵天賦、Build編譯及瀏覽器仍待完成。詳見計畫 Rev.8。

LOG-0010：本地 Git pre-push 雙文件檢查已實作，10項測試通過（含真實本地 push）。請依 [安裝與規則](docs/PUSH_GUARD.md) 在每個 clone 啟用，GitHub API 與 CI 尚非自動強制。12項天賦測試重跑通過，舊64項待完整 checkout 回歸。計畫 Rev.9。

LOG-0011：prototype-v1 天賦60可配置節點＋免費起點（含6關鍵），5種純函式效果及召喚死亡能力契約；未接 CombatWorld，尚非可遊玩關鍵天賦。24項天賦及10項工具測試通過，舊64項未重跑；詳見計畫 Rev.10。

LOG-0012：使用者確認殺怪爽感優先，技能質變/高密度/成長/挑戰列入 GDD 與驗收。新增2主動3輔助及插槽連線編譯，12新測試與局部 typecheck通過；原98未重跑，真正投射物、多目標、裝備及 Build 仍待實作。詳見 Rev.11。

LOG-0013：9裝備欄位、9基底、12詞綴模板、原子換裝與鑲嵌/拔除、種子詞綴抽取。15項新增＋12項技能石回歸通過（局部 typecheck），其他98未重跑。傳奇、正式內容、永久存檔與 Build Compiler 待完成，詳見 Rev.12。

LOG-0014：統一 Build Compiler 已整合天賦/關鍵政策/裝備/技能石，輸出 typed HitInput、候選換裝及能力契約；實際 resolveHit 測試通過。11新＋51既有核心＋10工具＝72通過（局部 typecheck），較早64項未重跑。下一步實際空間群怪戰鬥，詳見 Rev.13。

LOG-0015：V0.3 第一批靜態群怪空間戰鬥，跨tick投射物、掃掠碰撞、散射/穿透/連鎖及實際傷害；84項本輪通過（局部 typecheck），早期64項未重跑。固定五怪fixture驗證1與5擊殺/次施放，不代表平衡。移動/AI/完整事件/存檔及瀏覽器待完成，Rev.14。

LOG-0016：PackArena 角色移動、瞄準、追擊 AI、攻擊前搖與走位閃避、玩家護甲護盾及死亡終止。94項本輪通過（局部 typecheck），早期64項未重跑。空間索引、完整事件/存檔與瀏覽器驗收仍待完成，Rev.15。

LOG-0017：密集戰鬥流暢度列為正式驗收；空間格網預篩與掃描等價測試，100/300/500怪物初步無畫面效能量測。98項本輪通過，64項未重跑。結果非 FPS 實測；詳見 Rev.16 與 BALANCE_RULES。

LOG-0018：共用戰鬥事件與跨tick root、實際血之契約生命成本；外部排程意圖測試已通過，爆炸執行未實作。117項本輪通過，52既有未重跑。500怪格網 p95 0.761ms 為無畫面單次量測，Rev.17。

LOG-0019：原型擊殺/爆擊範圍觸發實際執行、連鎖祖先限制及root生命週期。124本輪通過，52既有未重跑；500怪1027事件等價，單規則格網p95 0.841ms非FPS。正式Build觸發/DOT/checkpoint待完成，Rev.18。

LOG-0020：原型 DOT 三種傷害異常與每怪疊層，死亡觸發範圍再次施毒；132本輪通過，52未重跑。500怪格網p95 2.081ms為無畫面單次量測；控制異常/正式Build/動態實體/checkpoint待完成，Rev.19。

LOG-0021：六種異常具備原型實戰，冰緩/冰凍/Boss降級/感電與AI和傷害整合。138本輪通過，52未重跑；500怪混合異常格網p95 2.383ms非FPS。召喚、正式Build與checkpoint待完成，Rev.20。

LOG-0022：原型召喚物自主戰鬥、召喚詞綴、敵方鎖定與亡魂餘燼死亡爆炸。145本輪通過，52未重跑；500怪16召喚混合異常p95 3.297ms非FPS。正式Build/動態敵人/arena checkpoint待完成，Rev.21。

LOG-0023：擴充2主動6輔助，正式連線生成中毒與擊殺/爆擊nova，精確來源技能限制。155本輪通過，52未重跑；500怪正式連線grid p95 1.195ms非FPS，300怪max14.908ms需複測。正式召喚/動態怪物/checkpoint待完成，Rev.22。

LOG-0024：正式召喚主動、混合構築、召喚詞綴與死亡爆炸一次編譯。162本輪通過，52未重跑；500怪混合grid p95 1.129ms非FPS。下一步動態怪物/波次/checkpoint，Rev.23。

LOG-0025：依使用者要求先完整回歸，33個本地blob核對遠端一致，52舊測試獨立通過後全214/214通過；全14TS嚴格型別檢查通過。文件提交，未改遊戲程式或測試。下批動態敵人/波次，持續完整回歸，Rev.24。

LOG-0026：動態怪物波次、容量管理、清怪加速、跨波投射物及清場終止。222/222完整回歸，14 TS typecheck，無欠項。500動態怪等價，靜態混合格網p95 1.083ms非FPS；arena checkpoint、高塔循環待完成，Rev.25。

LOG-0027：PackArena 完成tick直接JSON檢查點與還原（波次/在途根/異常/召喚/scheduler），231/231完整回歸、14 TS typecheck，無欠項。尚無自動持久化/永久獎勵原子交易；高塔種子生成及樓層循環下一步，Rev.26。

LOG-0028：V0.4 種子20層高塔原型、通關後逐層挑戰、死亡重開1F與同實例最高通關。240/240完整回歸，15 TS typecheck。精英/Boss為近戰原型，永久存檔/獎勵與實機驗收待完成，Rev.27。

LOG-0029：遠程/衝刺實際攻擊與預警、塔v2配置、arena schema v2與相同近戰內容v1相容。248/248完整回歸、15 TS typecheck。Boss多招/階段、安全生成、永久profile/獎勵與實機仍待完成；500怪靜態混合峰值21.327ms待查，Rev.28。

LOG-0030：兩種Boss技能輪替、半血階段、可破護盾、多目標區域攻擊及boss schema3。257/257完整回歸、15 TS typecheck；精英特殊能力、安全生成、永久profile/獎勵與實機待完成，Rev.29。

LOG-0031：兩種精英技能組及全塔安全波次預警、schema4；265/265完整回歸、15 TS typecheck。反覆接近預警可能延後，渲染/平衡及實機待驗收；tower checkpoint/profile/獎勵下一步，Rev.30。
