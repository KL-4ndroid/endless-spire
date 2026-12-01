# GDD v0.1 — 無盡之塔
狀態：核心方向已確認；數值、內容、美術與操作細節為待驗證提案。

## 核心
玩家透過每次升級配置天賦、裝備插槽及連線、主動與輔助技能石，創造自己的流派。怪物掉落裝備、技能石及改造資源。固定競技場，清空怪物即向上；無劇情任務、跑圖或強迫重刷副本。死亡回 1F、保留永久成長與最高紀錄。越高層怪物機制及組合越複雜。
## 核心循環
戰鬥 → 掉落/經驗 → 升級與配置 → 下一層 → 死亡/突破 → 調整 Build → 1F 再挑戰。玩家可在安全階段暫停研究；已壓制低層快速清完但不跳樓。
## 玩法提案
2D 俯視，WASD / 虛擬搖桿、普攻或指定技能自動瞄準、可主動施放及閃避；不要變成純放置。無固定職業，天賦中央起步。角色等級、技能石等級、物品等級、樓層分離。提供免費木樁及構築比較。
## 內容方向
近戰重擊、流血、投射物、毒素、火焰燃燒、冰爆、連鎖閃電、召喚、自爆、格擋反擊及生命消耗等；不同組合自然形成流派，不在選角時鎖定。
## 版本目標（暫定）
V0 可玩原型：20F、60 天賦（6 關鍵）、8 主動/16 輔助、30 詞綴、10 傳奇、8 怪物、8 特殊詞綴、2 Boss、最多 4 連。
V1：50F、180 天賦、24 主動/40 輔助、100 詞綴、40 傳奇、24 怪物、25 特殊詞綴、5 Boss、最多 6 連。
V2：100F＋無盡，400+ 天賦。規模可因試玩與效能縮減。
## 驗收原則
同等資源至少三種可行流派；替換技能石能觀察到玩法差異；死亡前已提交的永久資源不丟失；首次及再挑戰有明顯節奏差異；不強迫農低層。

## 核心設計共識（LOG-0012，使用者確認）
殺怪是目的，Build 是手段，掉落是回饋，高塔是挑戰。以高密度怪群、快速擊殺、連鎖反應為核心；普通怪物以收割感為主，精英/Boss 提供可辨識的機制與威脅。技能石、天賦、裝備應讓攻擊方式產生質變（散射、穿透、連鎖、分裂、範圍擴張、擊殺/爆擊觸發、死亡爆炸、重複施法、異常擴散及召喚協同），而非只有傷害提升。每個主要原型流派至少具兩種可觀察特色；允許玩家發現強力構築，不把單機遊戲平衡等同所有流派一樣強。防止無限循環、崩潰、存檔損失與進程漏洞，而非壓制正常成長。曾苦戰樓層重返時能快速輾壓，但仍實際清怪、不跳層。視覺、音效、掉落和擊殺回饋必須與清怪速度及危險可讀性共同驗收。原始死亡保留、無任務/跑圖與版本內容目標不變。新增驗收見 BALANCE_RULES、COMBAT_RULES、ROADMAP。

## Owner-approved survival progression (LOG-0032)
Living longer rewards active sequential progress, not elapsed time. Death retains all committed permanent progress; voluntary retreat and optional backtracking avoid forced deaths or mandatory farming. Permanent mastery rewards death-free achievements without penalizing historical deaths. See SURVIVAL_SYSTEM.md for rules and provisional tuning.

## Owner-approved permanent progression plan 2.0 (LOG-0033)
Seven permanent growth systems (including survival mastery), temporary survival momentum, optional retreat/replay and frontier challenge. Distinct character/gem/item levels and floor. No irreversible death penalty or mandatory farming; high-quality frontier eligibility and one-time milestones encourage risk. See PROGRESSION_PLAN_V2.md for work packages and acceptance.
