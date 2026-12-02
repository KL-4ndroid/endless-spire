# 無盡之塔｜開發計畫 DEVELOPMENT_PLAN

更新日期：2026-12-02  
計畫修訂：105（LOG-0106）  
目前里程碑：V0.5 d.3正式561/561；d.4樓層/配置與普通掉落保護隔離候選。  
目前分支：feature/v0.5-rewards（基底main 5210948171861e544ed292171ff0b71bfd9b57c8）；PR #1–3 已合併，feature/v0.5-loot 歷史保留。  
下一個任務：核對d.4候選567/567及exact blobs、正式整合CI；20F重啟及b.5驗收，P05-01c解除暫時拾取guard，原gate保留。

## 1. 不可遺失的核心目標
單機 Web ARPG；永久角色養成；每次升級獲天賦點；自由搭配天賦、主動/輔助技能石與裝備連線；打怪掉裝備、技能石及資源；死亡保留已提交的永久進度且從塔 1F 重來；越高層怪物越複雜；不跑圖、不解任務、不強制重刷副本。ChatGPT + Codex 原始碼開發，GitHub 是唯一正式版本來源。
技術基準：純 TypeScript 核心＋React UI＋Phaser 4 候選（相容性/效能驗證後才鎖定）、Vite、IndexedDB、Vitest、Playwright。實際版本待驗證。
已確認最高設計原則（LOG-0012）：殺怪是目的，Build 是手段，掉落是回饋，高塔是挑戰。高密度快速清怪、技能質變、低層成長有感、精英/Boss 機制；保留合法強力組合，避免普通怪物成為血量沙包。每主要流派至少2種可觀察行為特色，模擬與實際試玩共同驗收，不因追求數值齊平而壓制單機爽感。
已確認密集戰鬥必須流暢（LOG-0017）；以實機 p95/p99、長幀、輸入延遲及記憶體驗收，不以無畫面耗時推論FPS；先降非權威特效，不得默默刪減權威戰鬥結果。暫定100/300/500怪、1000投射物及10分鐘壓力目標見 ARCHITECTURE。
任何已確認核心目標變更需使用者同意；暫定數值可在測試後調整並記錄原因。

## 2. 任務清單與驗收
執行順序（使用者已確認）：checkpoint → 天賦 → 技能石/裝備/Build → 無畫面戰鬥/高塔 → 永久養成 → 模擬 → 環境搭建/瀏覽器整合 → 視覺、效能與實機驗收。跨版本先行只代表獨立核心程式可開發，不代表 V0.1 或 V0.2 正式完成；不得跳過原始內容規格、測試或 release gate。P01-03a 不依賴瀏覽器/npm，應先行。
狀態：DONE=完成且已提交；REVIEW=待審查/合併；TODO=未開始；DOING=實作中；BLOCKED=受阻；DEFERRED=依使用者確認延後但驗收仍保留。不得僅以文件存在判定程式完成。
LOG-0025：已完成使用者要求的52項早期測試回歸及全套214項測試，後續核心批次須核對全部測試檔及預期數量，完整執行 typecheck/core/guard；缺檔或失敗先處理，不再累積未執行的舊測試。此為工作流程，非自動CI。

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
| P01-04 | DEFERRED | Phaser benchmark：100/300/500 怪物、1000 投射物、p95/p99 frame/sim tick、長幀/輸入延遲、10 分鐘記憶體；桌面與實機手機證據，無畫面初測不替代 gate | P01-02 |
| P01-05 | DOING | 純 TS seeded RNG、固定 tick、穩定 ID 與順序；相同種子/輸入重播一致；checkpoint/restore 已實作，動態實體待完成 | 純 TS workspace（已可用） |
| P01-06 | DOING | 屬性、flat/increased/more、轉換、爆擊、抗性與傷害事件；測試邊界 | P01-05 |
| P01-07 | DOING | 觸發佇列、冷卻與事件上限；防遞迴；完整延遲/多目標整合及 V0.1 gates | P01-05/06 核心；最終 P01-03/04 驗收 |
| P02-01 | DOING | 天賦圖與60可配置節點/6關鍵政策已建立；5種純函式轉換、召喚死亡爆炸已接入原型；完整戰鬥整合/回歸與平衡待完成 | 純 TS 屬性/詞綴契約（已可用） |
| P02-02 | DOING | 擴充版3主動/6行為輔助（正式召喚、中毒與兩種nova已實戰）、插槽群組、9欄位、原子換裝/鑲嵌及12詞綴模板已實作；傳奇/基底屬性/更多技能及詞綴、完整回歸待完成 | 純 TS 傷害/事件/技能契約（已可用） |
| P02-03 | DOING | 統一 Build 編譯/候選換裝/HitInput/能力契約已建立；已接入空間戰鬥、正式中毒/nova效果；正式召喚與混合構築已接入；完整內容及驗收待完成 | P02-01/02 |
| P03-01 | DOING | PackArena 跨tick投射物/散射/穿透/連鎖、角色移動瞄準、近戰追擊與可閃避攻擊已實作；格網索引與掃描等價、共用 CombatEvent/跨tick root 與生命成本已驗證，實際有界範圍觸發與 root lifecycle 已實作，DOT三種傷害異常與再次施毒已實作，冰緩/冰凍/感電已實作，動態召喚物及死亡爆炸已實作，動態敵人波次/清場終止已實作，arena checkpoint v2與遠程/衝刺預警已實作，更多 AI、身體碰撞、至少兩種技能；先無畫面；動態實體/延遲/多目標同步補齊 P01-05/06/07；優先散射/穿透/連鎖、實際範圍/擊殺觸發、密集怪群與命中/擊殺去重；瀏覽器呈現延後 | P02-03 |
| P04-01 | DOING | 種子20F生成、全怪清場與連續挑戰原型已建立，遠程及衝刺、兩種Boss專屬輪替/半血/區域攻擊已實作，兩種精英能力、安全生成與預警原型已接入，實際平衡/低層節奏/渲染驗收待補；真實精英、2種完整Boss、密集分波普通怪、精英/Boss威脅、低層快速清理但不跳層 | P03-01 |
| P04-02 | DOING | 父任務：高塔 checkpoint 與永久 Profile/交易；a+b 均完成且符合原 gate 才 DONE | P04-02a/b |
| P04-02a | DONE | V0.4 第五批：塔級 checkpoint schema1，五 phase、可信 Build/seed/arena/樓層/最高/擊殺還原；9 新測試，274/274；回溯/撤離及永久儲存仍後續。 | P04-01 core |
| P04-02b | DONE | V0.4 第六批純核心基礎：四區塊、可信 Build、真實 receipts、CAS/ack/retry、重爬去重、安全配置與守恆、同tick結算事實；306/306；正式XP/loot、耐久儲存、即時效能仍P05及原gate。 | P04-02a |
| P04-03 | DONE | V0.4 第七批純核心：生存意志、安全撤退、可中斷撤離、回溯與逐層返回、相容存檔、交叉生命週期驗收；348/348；經濟/耐久/實機原gate仍後續。 | P04-02b |
| P05-01 | DOING | 父任務：七大永久養成系統，子項 a–f 與原 gate 均完成才 DONE | P05-01a–f |
| P05-01a | DONE | V0.5 第一批純核心：實際擊殺XP、等級/天賦點、凍結Build、等級差/生存收益、v3相容及完整生命週期驗收；374/374；正式平衡/耐久/效能原gate保留。 | P04-03 |
| P05-01b | DOING | V0.5 第二批：b.1–b.2 純核心已合併並驗收486/486；b.3a技能石/資源/首次突破規則正式496/496；b.3實戰憑證正式504/504已驗收；b.4a正式516/516；b.4b正式525/525；b.4c正式537/537；b.4d.1正式545/545；d.2正式554/554；d.3正式561/561；d.4樓層/配置候選（普通掉落guard）、b.5完整驗收待完成。 | P05-01a |
| P05-01c | TODO | V0.5 第三批：背包/倉庫、拾取/滿包保護、資產守恆、安全換裝/Build 重編譯；已提交與未拾取區別。 | P05-01b |
| P05-01d | TODO | V0.5 第四批：裝備中技能石共享經驗、1–20級/品質/相容性；替換保留成長。 | P05-01c |
| P05-01e | TODO | V0.5 第五批：分解、重鑄、插槽數/色/連線、確定性改造、材料經濟；安全階段執行。 | P05-01d |
| P05-01f | TODO | V0.5 第六批：永久生存精通、一次性里程碑/獎勵 ID、被動/天賦預算及 Build 整合；歷史死亡不限制。 | P05-01e |
| P05-02 | TODO | V0.5 第七批：IndexedDB 原子儲存、交易重試/版本遷移/備份匯入匯出/多分頁/故障與重載；全部原 gate 保留。 | P05-01a–f；瀏覽器 gate |
| P05-03 | TODO | V0.5 第八批：整合養成循環及多種策略同種子經濟模擬；每分鐘資源/XP、卡關恢復、突破意願、死亡/撤退/回溯比較；供 P06-01 使用。 | P05-01a–f；P05-02 持久化驗收 |
| P06-01 | TODO | Build 分析器、木樁、批量模擬、至少 3 可行流派；每流派至少2種質變，pack clear/kill/TTK/成長對照 | P05-03 |
| P07-01 | TODO | 手機操作、UI、可及性、打擊/擊殺/掉落回饋、原創美術/音效與危險可讀性；PWA、Vercel 預覽；實機遊玩爽感驗收 | P06-01、P01-01/02/03/04、P01-05/06/07 完整驗收 |
| P10-01 | TODO | V1.0：50F、180 天賦、24 主動/40 輔助、6連；完整驗收 | P07-01 |
| P20-01 | TODO | V2：100F＋無盡，擴充天賦/怪物/裝備 | P10-01 |

內容數量與 benchmark 目標為暫定開發規模，不是假稱實測結果。詳細版本 gates 參考 docs/ROADMAP.md 與相關系統文件。

## 3. 下一次工作包（交接）
1. 讀取 AGENTS.md、本文件、DEVELOPMENT_LOG.md 最新項、docs/DEVELOPMENT_STATE.md、Git status 與實際分支。
2. PR #1 已合併；核對 feature/v0.1-core 最新提交與 PR，不在落後分支開工。
3. 核心優先：LOG-0031 兩種精英技能組及安全波次預警、到期重新定位、出場tick無AI、塔v4及arena schema4已實作；8新+247舊核心+10工具=265/265完整回歸、15 TS typecheck；全20層清場測試仍通過。靜態混合500 grid p95 1.095ms非FPS，三組grid p95較慢、100 scan峰值14.680ms待查。下一步tower checkpoint/永久profile與擊殺獎勵去重；每批265基準加新增完整回歸，全部原gate保留。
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
- rev 10 / LOG-0011：prototype-v1 60可配置＋免費起點、6關鍵節點、菱形路徑與跨區連線；6政策、5種純函式轉換/成本/資源規則，召喚死亡待實作。24天賦＋10工具測試重跑通過，舊64未重跑。P02-01仍 DOING；下一步 P02-02 技能石/插槽，P02-03/03-01 整合。
- rev 11 / LOG-0012：使用者確認戰鬥爽感優先；GDD/規格/驗收與 AGENTS 同步。2主動3行為輔助、插槽連線與能力契約實作，12新測試通過（局部）；原98未重跑。P02-02 DOING，實際多目標/投射物/爆炸待 P03-01。下一步裝備與 Build，保持核心優先與全部原始 gates。
- rev 12 / LOG-0013：9欄位、原子換裝/鑲嵌、資產守恆、加權詞綴及可行性過濾；9基底12模板，27項通過（15新+12既有）。其他98未重跑，P02-02仍 DOING，先統一 Build 再實際群怪；傳奇與更多正式內容後補。
- rev 13 / LOG-0014：統一 Build Compiler、候選換裝、一次性傷害編譯與 capability gate；11新＋51既有核心＋10工具測試實測通過（72），原64尚未重跑。P02-03 DOING；P03-01 先實作真實空間群怪戰鬥與固定種子比較，保留正式驗收。
- rev 14 / LOG-0015：確認中斷前 LOG-0014 遠端完整，PackArena 第一批靜態空間戰鬥/跨 tick 碰撞/實際傷害/散射穿透連鎖與每cast去重，84測試通過（12+62+10），64未重跑；P03-01 DOING，下一步移動/AI/事件統一/效能，未宣稱完整戰鬥或平衡。
- rev 15 / LOG-0016：PackArena 支援角色移動/瞄準、怪物追擊及前搖、走位閃避、實際護甲/護盾、死亡終止。94項本輪通過，64項未重跑；P03-01 DOING，空間索引、密集怪群量測、統一事件/存檔待完成。
- rev 16 / LOG-0017：格網索引與4項等價測試、100/300/500怪初步無畫面量測；98項通過，64未重跑。密集戰鬥效能列正式驗收，1,000投射物、實機FPS、10分鐘記憶體與完整事件仍待完成。
- rev 17 / LOG-0018：共用事件、跨tick root、血之契約實際生命扣費；7新測試與12找回事件測試，117本輪通過；52既有未重跑。觸發僅外部 harness 意圖，下一步實際有界觸發與範圍；500怪格網p95 0.761ms為無畫面單次量測。
- rev 18 / LOG-0019：實際範圍觸發、共用排程跨tick root與有界FIFO，7新測試；124本輪通過，52未重跑。500怪32規則1027事件等價；單規則效能回歸，非FPS。下一步DOT、動態實體/checkpoint、正式Build觸發。
- rev 19 / LOG-0020：DOT三種傷害異常、每目標上限、死亡 opt-in 觸發再次施毒，8新測試；132本輪通過，52未重跑。500怪174811 DOT pulses，grid p95 2.081ms非FPS。動態實體/控制異常/正式Build/checkpoint待完成。
- rev 20 / LOG-0021：冰緩/冰凍/感電與AI及傷害整合，6新測試，138本輪通過，52舊測試未重跑；500怪混合異常格網p95 2.383ms非FPS。下一步召喚/動態實體/正式Build與checkpoint。
- rev 21 / LOG-0022：原型召喚物、敵方鎖定、實際亡魂餘燼死亡爆炸，145本輪通過、52未重跑；500怪16召喚混合異常p95 3.297ms非FPS。正式Build/動態怪物/arena checkpoint與峰值效能待完成。
- rev 22 / LOG-0023：擴充2主動6輔助、正式Build產生中毒/nova並限制來源技能；155本輪通過、52未重跑。500怪grid p95 1.195ms非FPS，300怪max14.908ms需複測。正式召喚/動態怪物/checkpoint待完成。
- rev 23 / LOG-0024：正式召喚主動與混合配置（3主動6輔助）、死亡爆炸詞綴已整合，162本輪通過、52未重跑；500怪混合p95 1.129ms非FPS。動態怪物/波次/checkpoint優先。
- rev 24 / LOG-0025：完整回歸214/214，早期52項全部通過，14 TS嚴格型別檢查，33個blob一致。文件提交，沒有新功能或修改測試；今後完整回歸再推送。動態怪物/波次/checkpoint為下一步，原實機/環境gate保留。
- rev 25 / LOG-0026：動態怪物及有界有序波次/清場終止，222/222完整回歸，14 TS typecheck。500動態怪等價，靜態混合效能回歸；版本化arena checkpoint與高塔循環下一步，所有原gate保留。
- rev 26 / LOG-0027：PackArena直接檢查點與跨tick roots/scheduler還原，231/231完整回歸，14 TS typecheck。500移動怪中途還原等價；尚無持久化自動存檔/獎勵原子交易/最大存檔量測。高塔種子生成與樓層循環下一步。
- rev 27 / LOG-0028：種子20F生成、連續挑戰與死亡重開、最高紀錄同實例保留；240/240完整回歸、15 TS typecheck。P04-01/02 DOING，真實Boss/AI、永久profile/獎勵及實機驗收未完成。
- rev 28 / LOG-0029：遠程/衝刺實際攻擊及預警、塔v2配置、arena schema v2及v1狹義相容，248/248完整回歸、15 TS typecheck。Boss專屬多招/血量階段、精英與安全生成、tower checkpoint/永久profile/獎勵未完成；500怪靜態混合峰值21.327ms待查。
- rev 29 / LOG-0030：兩種Boss專屬輪替、半血階段、區域傷害及schema3，257/257完整回歸、15 TS typecheck。精英能力/安全生成、tower checkpoint/profile/獎勵及實機gate未完成。
- rev 30 / LOG-0031：精英能力及安全生成警告、schema4，265/265完整回歸；反覆追預警可能延後，正式平衡/渲染/實機待驗收；tower checkpoint/profile/獎勵去重下一步。
- 目前環境限制：上一批 npm registry EAI_AGAIN，本批依使用者確認未重試。無 lockfile、Phaser/React/Vite runtime、CI 或效能證據；Node test runner 暫用。

- rev 31 / LOG-0032：使用者確認生存意志、主動撤退、高塔回溯刷怪、永久生存精通正式納入；P04-03 TODO，P05-01/02、P06-01、P07-01 擴充相關驗收；規格見 docs/SURVIVAL_SYSTEM.md。P04-02仍為下一步，原有265項基準與所有gate保留。此次僅設計文件，未實作或重跑測試。

- rev 32 / LOG-0033：使用者確認 V0.5 規劃 2.0，十一工作包及四邏輯資料區塊正式納入；詳 docs/PROGRESSION_PLAN_V2.md。P04-02a 為下一步（父項原 DOING），其餘新增子項 TODO；P05-03 經濟驗收獨立，P06-01 完整 Build lab 保留。所有原 gate 不取消；本次規格更新，未新增程式或重跑測試。

- rev 33 / LOG-0034：遠端固定基底與 LOG-0031 間兩提交均為文件，程式/測試無改動。盤點 15 TS、14 core test files；本次容器無 checkout、GitHub DNS 失敗，無法完整重跑。P04-02a 暫 BLOCKED（執行環境），非架構問題。補塔 checkpoint API/phase validation/驗收矩陣於 TOWER_SYSTEM；恢復完整 checkout、核對 blob 並跑三套指令後立即解除阻塞；不先行依賴功能。

- rev 34 / LOG-0035：P04-02a 已準備本地候選 tower checkpoint 程式與9項新測試，語法及補丁套用檢查通過，未取得完整 checkout，未跑真實測試/typecheck；保持 BLOCKED，不將候選程式推至分支。下一步完整基底回歸、套用候選、跑全套預期274項（以實際測試清單為準）、修正後提交；P04-02b/03及P05仍未開始。

- rev 35 / LOG-0036：新增限本 repo / feature PR 的核心回歸 workflow，僅驗證不部署；Node22.16.0/TS5.8.3、typecheck/core/push guard。此為環境復原嘗試，未實測 CI；P04-02a 仍 BLOCKED，P01-03b 全部原 gate 保留。

- rev 36 / LOG-0037：GitHub Actions run 46615071303 實測255核心+10 guard全通過、strict typecheck、37/37 tracked blobs；解除無完整測試執行環境的主要阻塞，本地DNS/checkout未修復。加入短期私有 source artifact 與隔離候選 patch gate，候選尚未跑；P04-02a DOING，P01-03b 原 gates 保留。

- rev 37 / LOG-0038：run 46615592732 實測原265＋候選9＝274全過，typecheck PASS，候選兩 blob 與正式提交前核對一致；P04-02a DONE，P04-02 父任務仍 DOING，下一步 P04-02b。移除已驗證暫存 patch 和專屬套用步驟，保留 PR core regression/私有7日 source archive。未宣稱瀏覽器持久化、平衡、實機或完整 CI gate。

- rev 38 / LOG-0039：P04-02b 第一批候選 profile/四區塊、可信 Build、純 revision 候選交易與真實擊殺/首次清場/death receipt；10 新測試待 CI。既有正式351a40a已重新274/274 PASS。未提前發放XP/掉寶、未持久化；P04-02b仍 DOING，P04-03保持 TODO。

- rev 39 / LOG-0040：profile.ts/10 tests 候選 CI run 46621725983 全過，284/284，16 TS typecheck；整合精確已測 blobs，移除暫存候選。P04-02b DOING，下一步 atomic compare/store/ack 及重爬與死亡驗收，不跳到 P04-03。

- rev 40 / LOG-0041：上一正式 7615e07 的 CI 284/284 再確認；候選 ProfileAtomicStore/MemoryProfileStore、journal、revision/command 確認及 defeated death invariant，10新測試待隔離 CI，runtime未改。P04-02b仍 DOING；實際 IndexedDB 與效能驗收未提前。

- rev 41 / LOG-0042：候選 run 46627582507 完整成功，284 core＋10 guard＝294/294，17 TS strict typecheck；三個已測 blobs 精確整合，原子 journal/CAS、最新交易確認重試、首次通關及死亡重爬去重已驗證；P04-02b仍DOING，下一步安全配置及結算契約，原持久化/效能/其他 gates 不移除。

- rev 42 / LOG-0043：正式 d8ec99c 回歸294/294確認；安全準備期配置及保守雙手武器確認、資產守恆、同tick經濟結算事實、12項候選測試（含120tick無畫面診斷）待CI；P04-02b仍DOING，不提前發放XP/掉寶，不宣稱FPS。

- rev 43 / LOG-0044：run 46629240792 成功，296 core+10 guard=306/306，18 TS strict typecheck；四檔 exact tested blobs 整合。P04-02b 純核心子任務 DONE，父P04-02 保持 DOING（原整合與持久化gate），下一步P04-03。效能診斷120個1F idle tick：direct p95 0.122ms、reference transaction p95 3.944ms，checkpoint 13105 chars/profile 18755 chars，snapshot完全相同；約32倍開銷僅此fixture，非CAS全路徑/實機/FPS。P05-02/P01-04/P07-01 必須驗證即時戰鬥與可靠交易的分離：可信活躍run/凍結Build、只於必要結算/存檔邊界形成原子候選，無跳過權威tick或獎勵、無失敗後繼續前推，重播等價及故障重試、100/300/500怪/1000投射物/10min/實機gate保留；正式經濟規則P05-01在同一候選內支付，不將歷史receipt當新grant。

- rev 44 / LOG-0045：正式94cdfc2 CI 306/306確認；生存frontier/tier、死亡重置、安全撤退、profile/journal v2與v1相容遷移候選，12新測試；2舊測試未知版本由2改99（保留拒絕驗收），候選待CI，P04-03 DOING。

- rev 45 / LOG-0046：Actions 46630484891 完整成功，308 core+10 guard=318/318，19 TS strict typecheck；七個 exact tested blobs 整合。生存意志與安全撤退、v1遷移已通過；P04-03 DOING，下一步戰鬥撤離（死亡優先、傷害中斷、存檔/重試）、之後回溯。經濟增益、mastery、實機/持久化/效能等gate保留。

- rev 46 / LOG-0047：正式dd22b78 CI 318/318確認；戰鬥撤離90 fixed ticks暫定、傷害/輸入取消、死亡/清場優先、tower checkpoint v2相容v1、原子撤退與final tick擊殺退休候選，12新測試待CI；P04-03 DOING。

- rev 47 / LOG-0048：首次候選CI 46633343264：原318全過，候選typecheck PASS、319/320 core（1 fail，死亡同tick fixture等待500ticks超時）、候選guard未跑。延長搜尋並改真實90tick channel，新增最後tick真實擊殺退休/ack測試；候選runtime未改，13新測試待完整331回歸，不跳過失敗。

- rev 48 / LOG-0049：修正後 Actions 46633890230 完整成功，321 core+10 guard=331/331，19 TS strict typecheck；13新增測試、五個exact tested blobs整合。保留首次失敗記錄LOG-0048；真正90tick死亡優先與final tick擊殺退休/ack已驗證。P04-03 DOING，下一步回溯，經濟/實機/持久化gate保留。

- rev 49 / LOG-0050：正式793e5e1 CI 331/331確認；回溯候選ascentCleared/replay/replaySerial、獨立seed與kill IDs、逐層返回、tower v3相容v1/v2；12新測試待CI，候選runtime未整合，P04-03 DOING。

- rev 50 / LOG-0051：Actions 46635459518 完整成功，333 core+10 guard=343/343，19 TS strict typecheck；五個 exact tested blobs 整合。回溯、逐層返回、獨立encounter、死亡/撤離及v1/v2相容已驗證。P04-03 DOING，下一步整體生命週期與final-tick replay kill ack交叉驗收；未提前進入V0.5。

- rev 51 / LOG-0052：已測五檔正式整合ba82c9a；跨生命週期5項候選測試（tier、跨run/replay/death、final replay tick receipt、v2 active channel ack、20F terminal replay）待CI，runtime不改。P04-03 DOING，P05-01a仍TODO。

- rev 52 / LOG-0053：Actions 46645203498 完整成功，338 core+10 guard=348/348，19 TS strict typecheck；整合已測五案例的單一test blob。P04-03 DONE（純核心），下一步P05-01a；父P04-02仍DOING，原實機、耐久、經濟gate未移除。

- rev 53 / LOG-0054：P05-01a 第一階段隔離XP政策 xp-prototype-v1 與凍結成長輸入 helper、10新測試（含真實combat facts），預期358；既有runtime不改、未實際發放。第二階段同一原子候選支付、凍結Build及舊存檔相容、死亡/撤離/重爬/回溯/重試實際XP驗收。數值暫定，原經濟/效能/耐久/實機gate保留。

- rev 54 / LOG-0055：Actions 46646695396 完整成功，348 core+10 guard=358/358，20 TS strict typecheck；兩個exact tested blobs整合。XP政策已驗證，P05-01a仍DOING，下一步實際支付及凍結Build；原平衡/耐久/效能/實機gate保留。

- rev 55 / LOG-0056：XP政策已測兩檔整合0cbea3c；第二階段候選實際XP原子支付、可信experienceRules啟用、profile/journal v3及戰鬥凍結level/earned/baseMode、舊v1/v2相容路徑；10新增測試，預期368；候選未整合。P05-01a DOING，原平衡/耐久/效能/實機gate保留。

- rev 56 / LOG-0057：Actions 46648469786 完整成功，358 core+10 guard=368/368，strict typecheck；三個exact tested blobs整合。可信內容啟用實際XP原子支付與凍結戰鬥Build、v3相容已驗證；P05-01a DOING，交叉驗收待完成；原gate保留。

- rev 57 / LOG-0058：實際XP交易已整合ea0ba72；新增6項cross-lifecycle驗收候選，獨立XP oracle、5F/6F生存tier、replay末tick支付/CAS、cap、v1 journal ack、summon、overlevel；不改runtime，預期374，待CI。P05-01a DOING、P05-01b TODO。

- rev 58 / LOG-0059：Actions 46649859352 完整成功（364 core+10 guard=374/374），20 TS strict typecheck，6新增測試；精確整合 lifecycle test blob，無runtime變更。P05-01a純核心DONE，P05-01b仍TODO；建立第一階段交接點 docs/HANDOFF_P05_01B.md，下一對話先核對正式CI再開始掉落。父項及原gate維持，不合併main。

- rev 59 / LOG-0060：正式ea4c839 Actions 46651029245 374/374已確認；使用者明確授權六步結案。CI擴充為main push與兩個同repo feature PR，保留原三gate/源碼archive；一次性checkpoint tag job僅在指定舊main的合併push且core gate成功時建立，不覆寫tag。先驗證此文件/CI提交再merge，保留歷史分支，未改runtime、未開發P05-01b；原gate維持。

- rev 60 / LOG-0061：PR #2 merge commit fac952ec8479c768c36eab97be931fadff7d4619 已驗證tree與已測feature完全相同；main Actions 46653456696 374/374、strict typecheck、tag v0.5-core-checkpoint.1 指向同SHA。新feature/v0.5-loot由main直接子commit建立，交接文件同步；移除已完成的一次性tag job，新分支CI保留只讀三gate。P05-01b TODO，不改runtime；新分支CI待核對，原gate保留。

- rev 61 / LOG-0062：新分支正式 CI 46654162922 exact checkout 2efbc1c，364 core+10 guard=374/374、strict typecheck。容器 DNS 仍無法 checkout，沿用只讀隔離候選 CI。b.1 暫定 loot-prototype-v1、獨立數量/權重/ilvl/特殊資格、receipt domain RNG、affix count，12 新測試，預期386；候選尚未測/整合。b.2–b.5 依交接原驗收，父項與耐久/經濟/實機 gate 保留。

- rev 62 / LOG-0063：Actions 46655823445/job 142671864537 exact checkout 0216c345，baseline374/374、candidate376 core+10 guard=386/386，strict typecheck、zero fail/cancelled/skipped/todo。整合兩個exact tested blobs，移除隔離候選和專屬CI步驟。P05-01b DOING；下一步正式整合CI核對及b.2裝備實例/傳奇質變，原gate不移除。

- rev 63 / LOG-0064：正式7b80286 Actions46659633327 386/386、strict typecheck、兩b.1 blob一致。b.2a隔離候選：角色檔案內可逆base36 item ID、完整drop receipt對應、occupied ID拒絕碰撞、排序基底及全pool詞綴可行性、獨立子seed、普通/魔法/稀有實例；12新測試預期398，待CI，不改runtime。b.2b–e及所有原gate保留。

- rev 64 / LOG-0065：Actions46661457651/job142691828545 exact fc65830f，基準386/386、candidate388 core+10 guard=398/398，strict typecheck、zero fail/cancelled/skipped/todo。整合三個exact tested blobs及移除隔離步驟；P05-01b DOING。下一步正式整合CI再進b.2b，原gate保留。

- rev 65 / LOG-0066：正式83a1e940 Actions46662890184 398/398、strict typecheck、三b.2a blobs一致。b.2b隔離候選socket-drop-v1：部位/ilvl孔上限、截斷正規化count權重、獨立count/color/link RNG、相鄰55%連線、空孔與既有編譯器；equipment-instance-v2只新增graph結果，原身份/基底/詞綴維持。10新測試預期408，待CI；保留原12測試並更新其中graph預期。P05-01b DOING，原gate保留。

- rev 66 / LOG-0067：Actions46671847362/job142728911794 exact3094bdc5，基準398/398、candidate398 core+10 guard=408/408，strict typecheck、zero fail/cancelled/skipped/todo；四exact tested blobs整合，移除隔離步驟。P05-01b DOING；先正式整合CI，再b.2c。傳奇定義與發放分開，真實效果驗收前不啟用傳奇掉落；原gate保留。

- rev 67 / LOG-0068：正式809df03 Actions46672946385 408/408、strict typecheck、四b.2b blobs一致。b.2c隔離候選legendary-preview-v1：四固定原創定義、可信ID/base與scope、10/20F真boss首draw資格及獨立2/4% preview、不可注入效果、10新測試預期418。純預演，不改Rarity/Item/現有掉落；b.2d實際效果及合法裝備/啟用門檻仍TODO。P05-01b DOING。

- rev 68 / LOG-0069：Actions46674413056/job142738147855 exact d022d2b，基準408/408、candidate408 core+10 guard=418/418，strict typecheck、zero fail/cancelled/skipped/todo；兩exact tested blobs整合，移除隔離步驟。P05-01b DOING。先正式整合CI，再分批：b.2d.1 可信傳奇Item/definition與裝備限定、裂羽之弓local volley及實戰；b.2d.2 腐息之環毒素擊殺擴散及防遞迴；b.2d.3 魂燼自然到期爆發與死亡互斥；b.2d.4 雷殛連鎖末端爆發；b.2d.5 四效果合併/合法生成啟用門檻及相容性，然後b.2e完整驗收。未驗收效果不進有效裝備池；完整實際發放仍待b.4/P05-01c。

- rev 69 / LOG-0070：正式4acbadef Actions46677534305 418/418、strict typecheck、兩b.2c blobs一致。b.2d.1隔離候選：ItemRarity獨立legendary、可信legendaryId、splitfeather限定、合法base/ilvl/零隨機詞綴、既有裝備圖及inventory驗證；local socketed attack projectile替換成3且不疊scatter。10新測試含實際arena/restore，預期428，待CI。不啟用實際掉落；其他三件仍拒絕。P05-01b DOING。

- rev 70 / LOG-0071：Actions46679591186/job142756929562 exact a51efc47，基準408 core+10 guard=418/418，候選strict typecheck通過、417/418 core，fail1/cancelled0/skipped0/todo0；候選guard未執行。scatter完整Build deepEqual僅per-skill required順序不一致，修正遵守compileGemLinks順序且已有multi-projectile原樣返回，擴充既有測試不減斷言/不增test數。兩隔離txt修正，正式core不變；待428完整回歸。不進d.2，P05-01b DOING。

- rev 71 / LOG-0072：Actions46682085447/job142765913813 exact4601e4b6，基準418/418、修正候選418 core+10 guard=428/428、strict typecheck、zero fail/cancelled/skipped/todo；三exact tested blobs整合，移除隔離步驟。裂羽之弓具實戰效果，原scatter完整Build parity及pierce/venom相容性通過。尚無傳奇發放。P05-01b DOING；正式CI後進d.2。

- rev72 / LOG-0073：正式997939b1 Actions46684258679 428/428。b.2d.2隔離候選可信rotbreath、裝備限定全域一次、原玩家direct poison DOT kill後35半徑最近6目標、同已計算magnitude/完整duration、下一tick開始、derived skill ID非遞迴與checkpoint驗證、普通擊殺結算保留。10新測試預期438，待CI；其餘兩傳奇及掉落停用。P05-01b DOING。

- rev73 / LOG-0074：Actions46686493155/job142781771128 exact86fb3baf，基準418 core+10 guard=428/428、strict typecheck；六候選blob一致，隔離typecheck TS2353 arena.ts:335:48 excess property castId；候選core/guard未執行。依既有ArenaDot pattern先建立具名const spread:ArenaDot再交addAilment，保留castId、全部10新測試及原規則、不用any/type assertion、不改正式核心。待438重驗；P05-01b DOING。

- rev74 / LOG-0075：Actions46687363422/job142784923839 exact ed268d23，基準428/428、修正候選428 core+10 guard=438/438、strict typecheck、zero fail/cancelled/skipped/todo；六exact tested blobs整合，移除隔離步驟。腐息之環實戰、非遞迴、來源/半徑/目標上限/雙戒/既有DOT及checkpoint parity通過。P05-01b DOING；正式CI後進d.3，無實際掉落。

- rev75 / LOG-0076：正式7d8fe490 Actions46693464630 438/438。b.2d.3隔離候選可信soul-ember ilvl39；裝備且有召喚技能時能力啟用，自然到期原移除邊界捕獲存活minion、敵方行動後若owner存活且未clear才爆發，沿既有已編譯deathBurst火焰半徑/傷害，最近16、獨立minion source/expiry tag、無雙觸發及新save欄位。10新測試預期448，待CI；雷殛及掉落停用。P05-01b DOING。

- rev76 / LOG-0077：Actions46695519302/job142814297179 exact8c76c035，基準438/438、候選strict typecheck、437/438 core，fail1；候選guard未執行。case246期待minion死亡實際0，fixture玩家初始生命100、敵攻100且首windup同距離鎖player；靜態根因為玩家先死清理。提高該fixture owner生命至10000、保留原死亡/爆發/零expiry斷言並增加首鎖、實際來源、死亡tick4及最後存活tick邊界（duration3/12、keystone on/off），10測試數不變。只改隔離test；正式core未變，待448重驗。P05-01b DOING。

- rev77 / LOG-0078：Actions46696844891/job142819101063 exact6c48b8c9，基準438/438、候選strict typecheck、437/438 core，fail1，候選guard未執行。case246新增first hit斷言失敗，前輪玩家先死根因未能證實。改用正式arena.test.mjs已通過的近戰range6撤退miss、guardian 30-tick mark場景，分別驗證真實minion kill及最後存活tick31（duration30/120）、keystone on/off、不重發，保留原1 death及0 expiry；只改隔離test，不改戰鬥規則。待448重驗；P05-01b DOING。

- rev78 / LOG-0079：Actions46698512656/job142825153813 exact64e3db8b，基準438/438、候選strict typecheck、437/438 core、fail1；候選guard未執行。case246 line63 miss.targetId==='player'失敗；確認普通melee hit/miss摘要均無targetId，應以先前windupTargets及CombatEvent判定對象。修正單一錯欄位斷言，要求enemyId、miss、零傷害、owner生命不變、無敵人對player damage；保留既有全部死亡/時間/爆發斷言與Boss目標驗證。測試加每tick before/after locks、minion、actions/events/impacts，失敗輸出完整當前scenario，成功輸出關鍵轉折。只改隔離test，待448重驗。P05-01b DOING。

- rev79 / LOG-0080：Actions46701779728/job142836991415 exact bc765e32，基準438/438、修正候選438 core+10 guard=448/448、strict typecheck、zero fail/cancelled/skipped/todo；六exact tested blobs整合，移除隔離步驟。逐tick六場景證實melee tick8、guardian tick31實際minion kill，有/無death policy及最後存活tick皆零expiry，原自然到期正常。P05-01b DOING；正式CI後進d.4，無實際掉落。

- rev80 / LOG-0081：正式1221b42e Actions46709081363 448/448。b.2d.4隔離候選可信thunder-end ilvl39，僅自身socket lightning projectile且實際chain>0，首條有跳躍的chain末端每cast一次，半徑35/最近6尚未被該cast命中目標、已編譯閃電傷害50%/不暴擊/無額外ailment或linked trigger，原source/cast、跨pellet hitIds去重；新增可選cast.finaleUsed及restore驗證，舊普通cast不改shape。10新測試預期458，待CI。四件皆候選可裝備，未啟用生成或發放。P05-01b DOING。

- rev81 / LOG-0082：Actions46710104641/job142866914972 exact4da69e13，基準448/448、候選448 core+10 guard=458/458、strict typecheck、zero fail/cancelled/skipped/todo；六exact tested blobs整合，移除隔離步驟。雷殛實際末跳/跨pellet once-per-cast/去重/歸屬/抗性/trigger隔離及in-flight checkpoint通過，四可信傳奇核心效果俱備，無實際生成或發放。正式CI後d.5，P05-01b DOING。

- rev82 / LOG-0083：正式72d6d077 Actions46713532979 458/458。將d.5拆a合法生成/資產序列化、b合法組合實戰；a隔離候選新增顯式equipment-instance-legendary-v1純生成API，僅可信boss draw0 preview勝出時替換原draw，沿2/4%及固定定義/ID/socket RNG，未勝與兄弟draw exact v2。重算detached record拒偽、碰撞全批失敗、既有inventory/profile序列化10測試預期468。舊API及實際結算不變，無資產發放。P05-01b DOING。

- rev83 / LOG-0084：Actions46773345404/job143092318420 exact0aee14ff，基準458/458、候選458 core+10 guard=468/468、strict typecheck、zero fail/cancelled/skipped/todo；三exact tested blobs整合，移除隔離步驟。四種由實際planner輸出生成、替換原draw、普通API相容、重算拒偽、合法inventory與profile round-trip通過；不接結算或發放。正式CI後d.5b，P05-01b DOING。

- rev84 / LOG-0085：正式712445e4 Actions46774325970 468/468。d.5b測試專用隔離候選，20F確定性planner run2726/82/122/13生成四件、原graph保留，inventory socket/equip建立bow+ring+amulet與wand+ring+amulet，兩種混合實戰、來源/去重、卸除獨立、swap、grid/scan、active checkpoint及profile安全配置/還原，10新測試預期478。短召喚fixture明示；無runtime/掉落/資產交易改動。P05-01b DOING。

- rev85 / LOG-0086：Actions46775321181/job143099135130 exact aaf8a869，基準468/468、候選468 core+10 guard=478/478、strict typecheck、zero fail/cancelled/skipped/todo；exact mixed test blob整合，移除隔離步驟。兩組實際生成傳奇Build同場三效果、獨立卸除、swap、資產保留、checkpoint/profile/grid/scan驗證通過。b.2d全部子項候選已驗收整合；正式CI後b.2e，無實際發放，P05-01b DOING。

- rev 86 / LOG-0087：Official Actions 46776550174/job143103427541 exact 447b926e, 468 core + 10 guard = 478/478, strict typecheck, no failures/cancellations/skips/todos; mixed test blob bb50b5fb173e772ee7a0ba283870fe1a410358a1 matches. Staged eight test-only acceptance cases covering 20 floors × 3 fixed encounter contexts, rank bounds, affixes, sockets, same-seed/order/partition, v2 compatibility, rejection, inventory and profile round-trip. Counts are measured by CI diagnostics, not claimed yet. Expected 476 core + 10 guard = 486. No actual reward payout, runtime, schema or balance changes. Prior four legendary effects and mixed combat evidence retained. Local Git DNS failed; isolated read-only CI required before integration.

- rev 87 / LOG-0088：Actions 46780061431/job 143115575597 exact d8e22522, baseline 468 core + 10 guard = 478/478; isolated candidate git diff --check, strict typecheck, 476 core + 10 guard = 486/486, zero fail/cancelled/skipped/todo. Exact tested blob 77d74cb24e088a5cc35649481a97bb4ffc41d003 integrated. Coverage: 60 generated encounter contexts, 4,788 synthetic owned-kill facts, 1,224 detached equipment results, all 20 floors, three ranks, nine bases, ordinary rarity and counts 0–6, socket constraints, order/partition, v2 compatibility, inventory and profile round-trip. Prior verified four legendary effects and mixed builds retained. No runtime or schema changes, actual loot payout or historical entitlement. Owner authorized stage-two checkpoint merge; first verify official integrated CI on exact head, then merge PR #3 without force, preserve history and verify main. P05-01b.1/b.2 pure-core accepted after official CI; b.3–b.5 remain, no release claim.

- rev 88 / LOG-0089：Main merge 5210948171861e544ed292171ff0b71bfd9b57c8 (PR #3 merged), Actions 46782448144/job 143123832387 exact head, 476 core + 10 guard = 486/486, strict typecheck, zero fail/cancelled/skipped/todo; equipment acceptance blob 77d74cb24e088a5cc35649481a97bb4ffc41d003 unchanged. New feature/v0.5-rewards starts directly from verified main. Stage b.3a detached additional-rewards-v1 and shared loot fact validator candidate, 10 new tests, expected 486 core + 10 guard = 496. No runtime settlement, ownership, schema or equipment RNG changes. Existing main/feature history preserved. Isolated CI baseline and candidate required; local checkout not run this batch. b.3b actual player/minion/first-clear facts and pre-tick threshold/replay validation remains; b.4/b.5 and original gates retained.

- rev 89 / LOG-0090：Actions 46784874151/job 143132150517 exact f56423a1efdbd4af89f65716638e15d6f7df6bd3 completed success; baseline 476 core + 10 guard = 486/486, isolated git diff --check, strict typecheck and 486 core + 10 guard = 496/496; both runs zero fail/cancelled/skipped/todo. Private baseline archive 15558167411. Exact tested loot validator f60b28ab94980de5f564b701644d65f863cb9287, additional-rewards.ts 05deb27f28477e2f81cdb2a41389ebe1d0f52c2c, additional-rewards.test.mjs a64a42afe3cd0f2b3ca64418fd5aec8e86eff855 integrated unchanged. Actual candidate diagnostics 20F fixture matrix 1810 reward records, 47 gem instances, all nine definitions. Existing equipment seeds/results and earlier regressions retained. No real kill/clear entitlement proof from fixture, runtime payout, ownership or schema changes. Keep same-repo read-only rewards branch CI eligibility, remove isolated patch step/files, verify official integrated 496/496 before b.3b actual combat facts.

- rev 90 / LOG-0091：Official Actions 46785854965/job143135466163 exact 53bffd0e2be5dfceb57a418ac2ae36d7c460df76: 486 core +10 guard=496/496, strict typecheck, zero fail/cancelled/skipped/todo, all three b.3a blobs match, archive15560315421. Stage b.3b eight test-only cases using actual prepareProfileTransaction combat facts; boosted trusted player/summon fixtures, real 1–10F sequential clearance including elite/boss, independent gold calculation, pre-level threshold fixture, 10F pre-clear momentum (0→5% equipment relative weight), replay/retreat, grid/scan checkpoint, CAS historical ack and no asset mutation. Expected 494 core +10 guard=504, candidate not yet run. No new runtime or schema, reward policy or entitlement changes. Real gameplay facts under explicit test content are not production balance, actual payout or durable storage. b.4/b.5 and original gates retained.

- rev 91 / LOG-0092：Actions 46789911268/job143149399738 exact fd728de0dacb7b93818803bde40259601eea3fa0 completed success; baseline 486 core +10 guard=496/496; isolated git diff --check, strict typecheck, 494 core +10 guard=504/504; both runs zero fail/cancelled/skipped/todo. Private baseline archive15561705807. Exact tested reward-combat.test.mjs blob f510e48543847fa3d825cb5c7c3b785a59ec6dd8 integrated unchanged; remove candidate/isolated workflow step. Actual 1–10F sequential clear under boosted test Build: 450 real kills, 524 detached additional reward records, 126 detached equipment instances. Eight tests passed including owned player/minion, pre-level and 10F momentum, replay/retreat, grid/scan restore, CAS retry/history isolation, no permanent asset mutation. No actual payout, runtime, schema or policy changes; boosted fixture and near-level boundary are explicit test content, not balance proof. Verify official integrated 504/504 before b.4.

- rev 92 / LOG-0093：Official Actions 46790800532/job143152445556 exact 1a489ebf241dd18fb9656dcd899eb20e78db5661 completed success, 494 core +10 guard=504/504, strict typecheck, zero fail/cancelled/skipped/todo, reward-combat blob f510e48543847fa3d825cb5c7c3b785a59ec6dd8 matches; archive15562081591; b.3 pure-core accepted. Stage b.4a detached pending-rewards schema1/rule triple contract and 12 tests; expected 506 core +10 guard=516, candidate not yet run. No Profile/Journal schema, tick/CAS/payout/consumption or lifecycle change.
Pending scope = profileId/runNumber/runSeed/floor/encounterSerial; at most 151 complete receipt bundles (150 kills +1 first clear), each max3 equipment and max3 additional records. Store pre-tick fact plus exact generated values, canonical order by receipt ID, versioned equipment/loot/additional policies; rederive both planners and verify canonical equality. Trusted caller provides allowed current receipt IDs, pre-level/cycle/frontier bounds and occupied item/gem IDs; membership, scope, duplicate receipt and pending/owned collisions fail closed; empty initialization never backfills historical receipts. Whole-bundle omission cannot be detected from membership alone; b.4b/c must enforce authoritative creation/coverage from activation boundary, same candidate/CAS and explicit migration; partial pickup/overflow later P05-01c. First-clear bundle included only with eligible non-replay receipt; lifecycle treatment to be defined b.4d, avoid losing once-only reward on transition; no current grants. 2M char bounded serialization; correctness-first full recomputation per receipt not a realtime performance claim. b.4a does not change existing save schema or assets.

- rev 93 / LOG-0094：Actions 46794531664/job143165215518 exact 7058429e7e2552d1f43f4cc7fa506c804aca2d6d success: baseline 494 core +10 guard=504/504; isolated git diff --check, strict typecheck, 506 core +10 guard=516/516; both zero fail/cancelled/skipped/todo. Private baseline archive15562809576. Integrated exact tested pending-rewards.ts blob add527770631855768f379c85fda970ab9ff362a and pending-rewards.test.mjs blob 5ffc0c832229b457d79a928e7757357dbb0a81c5 unchanged. Diagnostics: 20 seeded tower fixture contexts, 1616 receipt bundles, 428 detached equipment, 1839 additional reward records; maximum 151 bundles; all 12 tests passed. Not actual combat entitlement or payout. Remove isolated candidate files/step, retain same-repo read-only CI; verify official integrated 516/516 before b.4b.
Pending schema1/rule triple, scope, bounds, recomputation, duplicate and occupied-ID checks and empty historical initialization accepted as detached pure core. No profile/journal schema, actual tick/CAS, ownership, consumption or lifecycle change. Whole receipt-bundle omission cannot be detected from membership alone; b.4b must derive exact fresh receipt coverage from authoritative before/after candidate and activation baseline, b.4c persist/validate that coverage atomically and fail closed on inconsistent save or historical acknowledgement. b.4d must preserve once-only first-clear entitlement on transitions and explicitly handle uncollected ordinary drops; no silent deletion or grants. Partial pickup, overflow, durable browser migration, performance and balance remain original gates.

- rev 94 / LOG-0095：Official Actions 46796091763/job143170435334 exact 5bf06ba516e3a004e64a0c9bc52a8b167d53edd4 success, 506 core +10 guard=516/516, strict typecheck, no fail/cancelled/skipped/todo, both b.4a blobs match, private archive15564164220. b.4b isolated encounter-rewards.ts and 9 tests, expected 515 core +10 guard=525. Internal staged same-encounter candidate calls actual prepareProfileTransaction; derives new receipt IDs from before/after ledger, verifies exact receipt/fact correspondence, appends using pre-tick level/survival, checks full pending coverage = allowed current receipts minus activation-excluded history, revision and scope binding. No profile/journal schema or actual CAS/ownership change.
Activation only on pre-reward save; old active kills and existing non-replay floor milestone excluded; exclusions immutable during candidate transitions, not historical proof against coordinated tampering. Persist activation/exclusions and exact coverage with authoritative profile/ledger in b.4c; never reinitialize a reward-enabled save. This staged path accepts start/step only in same encounter, rejects death/scope retirement/configuration without mutating inputs; original gameplay path unchanged. No pickup, storage, lifecycle enablement or first-clear expiry decision. b.4d must handle death/extraction/retreat/backtrack/advance, preserve first-clear once-only entitlement; P05-01c pickup/overflow; full recomputation correctness-first, no real-time performance claim. Tests use boosted real combat and legitimate near-level test profile, not production balance; no local full regression this batch.

- rev 95 / LOG-0096：Actions 46797293779/job143174446603 exact 95a498f0b8fd39add738adc486c1dc7c9c466997 success: baseline 506 core +10 guard=516/516; isolated git diff --check, strict typecheck, 515 core +10 guard=525/525; both runs zero fail/cancelled/skipped/todo. Private baseline archive15564429392. Integrated exact tested encounter-rewards.ts blob 8a190831d118243402880cdcaf5242a4c87d6cd9 and encounter-rewards.test.mjs blob a6d952478c154fcfa16a03ae86a1e38f902f3244 unchanged. Diagnostics: actual boosted 1F combat 20 kills, 21 complete receipt bundles, 3 detached equipment instances, 22 additional reward records. All 9 tests passed. Remove isolated candidate files/step, retain same-repo read-only CI. Verify official integrated 525/525 before b.4c.
Same-tick staged candidate derives exact fresh coverage from before/after ledger, verifies receipt/fact identity, pre-tick level/survival, revision and scope; complete pending coverage minus activation exclusions. No actual journal/CAS, schema, payout or ownership change. Activation exclusions immutable within the staged transition, not a proof against coordinated edits to serialized save. b.4c must explicitly enable/version and validate the single atomic record, preserve legacy v1–v3 compatibility and prior acknowledgements, forbid reinitialization on reload, handle stale/fault/lost acknowledgement without payout. b.4d must integrate death/extraction/retreat/backtrack/advance and configuration, preserve once-only first-clear entitlement and explicitly handle uncollected ordinary drops; the staged path remains restricted to start/step in a nonterminal unchanged encounter. Original gameplay unaffected. Partial pickup, overflow, durable browser migration, real performance and balance remain original gates.

- rev 96 / LOG-0097：Official Actions 46798286262/job143177795522 exact d537ea5ece4fdbe6070ae2c6dbd78e23db893a77 success, 515 core +10 guard=525/525, strict typecheck, zero fail/cancelled/skipped/todo, both b.4b blobs match, private archive15565172994. Stage b.4c explicit staged reward Journal V4 in existing profile-transaction.ts and 12 new tests; expected 527 core +10 guard=537, candidate not yet run. Outer V4 retains nested validated Profile V3 and existing last acknowledgement plus encounter reward coverage. Same ProfileAtomicStore CAS of single record, explicit activation migration from validated v1–v3, no historical backfill, no automatic migration or reinitialization on read. Legacy APIs intentionally reject V4. No pickup or asset ownership changes.
V4 is opt-in staged core, not default gameplay/save format. Explicit CAS activation retains combat revision and legacy last acknowledgement, retries validate existing V4 without rewriting; new start/step candidate commits all four logical states plus pending/activation/ack together; same-revision+action historical ack returns saved snapshot only, no settlement facts; old commands reject, fault before write leaves bytes unchanged, ack-loss retry no second write. Reuse legacy action and ack validators, new V4 ack receipt scope checks; no coordinated save-tamper proof. b.4d still required for death/extraction/retreat/advance/backtrack/configuration and first-clear retention; staged path fails closed on unsupported transitions. Actual IndexedDB durability, backup and performance gates remain P05-02, pickup/overflow P05-01c, economy P05-03. No local full regression this batch; remote candidate gates required.

- rev 97 / LOG-0098：Actions 46799397286/job143181632319 exact e23ebf3aa648587d0c6e0c6c2bc0e5dc6ca0e54a success: baseline 515 core +10 guard=525/525; isolated git diff --check, strict typecheck, 527 core +10 guard=537/537; both zero fail/cancelled/skipped/todo. Private baseline archive15565068062. Integrated exact tested profile-transaction.ts blob cde800b488c6d94b6335cc66a5ad731c3cb24357 and reward-journal.test.mjs blob e99e1460ba7c5e9d73142f60bf7b82db2b1aa5ec unchanged. Actual boosted 1F combat diagnostic: 20 kills, 21 complete bundles, revision104, 27809 journal characters, per-tick reload. All 12 tests passed. Remove isolated candidate files/step; retain existing read-only CI. Verify official integrated 537/537 before b.4d.
Opt-in staged Journal V4 with nested Profile V3; legacy v1–v3 path preserved, explicit activation CAS preserves latest ack and excludes existing receipt history. All state including encounter coverage commits as one record; stale/fault/lost ack verified, no asset grant or pickup. Memory adapter only, not IndexedDB durability; no coordinated save-tamper proof. b.4d lifecycle remains open: design separate once-only first-clear entitlement retention across all scope transitions, death/retreat/extraction ordinary uncollected drops explicitly disposed per approved survival rules; safe advance/backtrack need non-silent ordinary drop handling (pickup/overflow boundary P05-01c). Do not auto-discard unique milestone entitlement, regenerate history or silently change ownership. Split lifecycle development into bounded candidate batches if required; validate exact same-tick final kill facts, conservation, frozen Build/configuration, death precedence and CAS retries. b.5, P05-01c, P05-02/03 and all original gates retained.

- rev 98 / LOG-0099：Official Actions 46800432092/job143185174087 exact 4c8d9f5476ae45eddc43d9ead4c49bc419cc8b3f success, 527 core +10 guard=537/537, strict typecheck, zero fail/cancelled/skipped/todo, both b.4c blobs match, archive15566645283. Stage b.4d.1 detached first-clear-retention.ts and 8 tests, expected 535 core +10 guard=545. Versioned profile-scoped archive, immutable activation frontier legacyThroughFloor, exclusive coverage: current active first-clear bundle plus archived bundles exactly covers post-activation first-clear ledger. Max20 archive entries, exact original bundle recomputation, historical cycle bounds, current owned gem collisions, no regenerated historical reward. Explicit pure retirement plan; no Journal V4 modification, no payout.
Proposed first-clear retention independent of encounter expiry; retain only earned post-activation once-only bundles, no automatic ownership; ordinary drops not handled here. V4 staged activation can only have current newly earned first-clear; initialize excludes older history and must never be called again once retention enabled. Active/archive exclusive; plan is NOT a commit and must be persisted with source retirement atomically in d.2–4. Validator relies on independently validated active subset and immutable activation frontier; not proof against coordinated save edits. Actual advance/backtrack/retreat/death tests use existing profile transitions as isolated fixtures, not integrated V4 lifecycle. d.2 death/restart, d.3 extraction/retreat, d.4 safe advance/backtrack/config and ordinary drop non-silent handling; P05-01c pickup/overflow, P05-02 durable IndexedDB, P05-03 economy, b.5 original gates retained. No local full regression; exact isolated CI required.

- rev 99 / LOG-0100：Actions 46801397330/job143188444438 exact 75bce38fd5c6e1584d23fb276cb8e162dc21e027 success: baseline 527 core +10 guard=537/537; isolated git diff --check, strict typecheck, 535 core +10 guard=545/545; both zero fail/cancelled/skipped/todo. Private baseline archive15566618474. Integrated exact tested first-clear-retention.ts blob 5d4e0a00d15f6b9ff7a4b4c815e5f7690e908968 and first-clear-retention.test.mjs blob bed947f7a917df431b701e0eda9ef20fcf617d04 unchanged. Actual boosted 1–2F fixture diagnostic: 2 archived bundles, 3 additional reward records. All 8 tests passed. Remove isolated candidate files/step; retain existing read-only CI. Verify official integrated 545/545 before b.4d.2.
Detached first-clear retention contract only: exclusive active/archive coverage of all post-activation first-clear receipts, immutable legacy frontier, max20 entries, exact recomputation, no historical backfill or ownership. Isolated tests compose actual profile transitions but do not commit the archive with Journal V4. Next d.2 must explicitly version and atomically persist retention plus current encounter, handle death tick receipt/XP authority, ordinary pending expiry and restart while preserving first-clear entitlement, latest ack and legacy compatibility; no reactivation on reload, no silent loss of committed assets. Use explicit disposition checks for final death tick, stale/fault/lost ack; preserve legacy paths, no proof against coordinated edits. d.3 retreat/extraction, d.4 advance/backtrack/config and non-silent ordinary drop handling, b.5 full acceptance, P05-01c pickup/overflow, P05-02 durable IndexedDB, P05-03 economy and all original gates remain.

- rev 100 / LOG-0101：Official Actions 46802320400/job143191608425 exact 34b7e6a86205476b632b3ae2059630e23c0c7563 success, 535 core +10 guard=545/545, strict typecheck, zero fail/cancelled/skipped/todo, both d.1 blobs match, archive15567555476. Stage d.2 Journal V5 lifecycle extension to profile-transaction.ts and 8 tests; expected 543 core +10 guard=553. Explicit CAS activation v1–v4 to V5, existing APIs unchanged; atomic profile/ledger/retention/encounter/terminal disposition/ack. Death authoritative tick XP retained; reconstruct full old-cycle pending incl any fresh kills before explicit ordinary expiry, exact partition of active kill ledger into historical excluded and expired; first-clear entitlement validated separately. Restart from defeated retires active ledger once, new scope, retains permanent profile/streak reset and archive. No ownership or pickup.
V5 opt-in staged only. Death disposition persists exact receipt IDs until restart, not a lifetime history of expired item values; old ledger retirement still authoritative. Legacy defeated profile must restart via legacy path before explicit activation. Normal start/step currently probes and recomputes accepted candidate, correctness-first not realtime. Fresh lethal-tick kills handled by exact delta/pre-context path; simultaneous lethal kill fixture still needed if diagnostic finalTickKills=0. Archive persistence test uses actual previously verified clear/advance fixture, not yet V5 advance. d.3 retreat/extraction, d.4 advance/backtrack/config/completed restart and non-silent ordinary drop handling remain; P05-01c pickup/overflow, P05-02 durable browser storage, P05-03 economy, b.5 full acceptance. No coordinated local save tamper proof, no local full regression. Candidate CI required before integration.

- rev 101 / LOG-0102：Actions 46805325009/job143201778489 exact 0186215a3b269e54b5a9eddce61fb243ef95007e success: baseline 535 core +10 guard=545/545; isolated git diff --check, strict typecheck, 543 core +10 guard=553/553, both zero fail/cancelled/skipped/todo; both candidate blobs match, archive15569065257. Diagnostic expired2, finalTickKills0, deathCount1, revision91. All 8 tests pass but simultaneous lethal tick owned kill not directly exercised. Keep tested runtime candidate blob e271198dd008ff11cd04e0f236681ed3b0864c8d unchanged; add one explicit same-tick death/kill test, expected 544 core +10 guard=554. Candidate not yet integrated; revalidate exact two blobs before official integration.
Test-only deterministic high-life combat searches actual same-step owned kill and player damage, then edits only pre-tick life in a validated checkpoint to replay lethal engine outcome; no synthetic receipt injection. Requires positive finalTickKills, exact direct profile/receipt parity and healthy XP parity, death precedence, exact fresh expired IDs, excluded history, permanent assets/retention unchanged, prewrite rollback and lost ack replay without extra write. Checkpoint fixture is not production balance or historical reachability proof. Existing V5 opt-in, legacy APIs, ordinary death behavior and pickup/ownership unchanged; no local full regression. d.3/d.4, b.5, P05-01c/P05-02/P05-03 retained.

- rev 102 / LOG-0103：Actions 46806449944/job143205580681 exact 5fb8e9c3cd2ac31520ed8eddbf9949b100bae5ce success: baseline 535 core +10 guard=545/545; isolated git diff --check, strict typecheck, 544 core +10 guard=554/554; both zero fail/cancelled/skipped/todo. Private baseline archive15569355944. Integrated exact tested profile-transaction.ts blob e271198dd008ff11cd04e0f236681ed3b0864c8d and lifecycle-journal.test.mjs blob 5631c5f2256b253b80964e0bb4c54b61cb518827 unchanged. Diagnostics ordinary death expired2/finalTickKills0/deathCount1/revision91; explicit same-tick lethal kill finalTickKills1/expired1/revision94. All 9 d.2 tests passed, including positive final-tick kill XP parity, exact expiry, CAS prewrite rollback and lost-ack retry. Remove isolated candidate files/step; retain existing read-only CI. Verify official integrated 554/554 before d.3.
Opt-in staged Journal V5 with nested Profile V3 and first-clear retention; legacy v1–v4 APIs unchanged. Atomic death state preserves permanent profile and XP, expires ordinary bundles with exact excluded/expired receipt partition, retains first-clear entitlement and latest ack; restart retires active kills once and starts 1F fresh scope. Death disposition is current terminal record, not lifetime item-value history. Legacy defeated saves must restart via legacy path before activation. Same-tick test uses actual combat with controlled pre-tick life edit, not production balance or historical reachability proof; archive cross-death fixture uses prior pure clear/advance, actual V5 advance pending. d.3 next: reuse authoritative begin/cancel extraction, channel cancellation priority (death, clear, damage, input), safe retreat/extraction completion with fresh final-tick kill XP and ordinary expiry, first-clear retention, retired receipt counts, exact ack/CAS and no scope reinitialization on reload. d.4 advance/backtrack/config/completed restart, b.5 full acceptance, P05-01c pickup/overflow, P05-02 durable IndexedDB, P05-03 economy and original gates remain. No coordinated local tamper proof, no local full regression.

- rev 103 / LOG-0104：Official Actions 46807054144/job143207599607 exact 8b0f7b517c9052027bcacb2d2ebb771f64bc6c52 success, 544 core +10 guard=554/554, strict typecheck, zero fail/cancelled/skipped/todo, both d.2 blobs match, archive15568797164; same-tick lethal kill1/expired1/revision94. Stage d.3 V5 retreat/extraction extension and 7 additional tests; expected 551 core +10 guard=561. Reuse existing tower/channel actions; atomic safe retreat or completed extraction, archive first-clear, expire ordinary bundles including actual fresh final-tick kills, preserve XP/streak/assets, retire ledger and initialize new scope only on transition. Optional latest retreat disposition validates old generated scope, exact candidate receipt partition/count, last ack; older V5 envelope still readable. Existing V1–V4 and death behavior retained; one prior unsupported-action test now uses advance instead of newly legal retreat.
Opt-in V5 staged extension, no payout or browser persistence. Retreat disposition is last transition only, omitted on later commit; old V5/legacy activation compatibility means absence alone cannot prove tampering, nor coordinated edits to old retired counts. Explicit final-tick test uses real projectile events with validated channel-start checkpoint, not natural 100% playthrough; actual safe clear/retreat verifies archive transfer. Begin/cancel and damage/input/death priorities tested, clear cancellation/full uninterrupted extraction and multi-floor acceptance remain b.5 if not covered. d.4 advance/backtrack/config/completed restart and ordinary drop non-silent handling, P05-01c pickup/overflow, P05-02 durability, P05-03 balance remain. No local full regression; exact candidate CI required.

- rev 104 / LOG-0105：Actions 46808602014/job143212798368 exact 1cfd0779e5e7d309fd873de5788451b5d5fd96f7 success: baseline 544 core +10 guard=554/554; isolated git diff --check, strict typecheck, 551 core +10 guard=561/561; both zero fail/cancelled/skipped/todo. Private baseline archive15569383616. Integrated exact tested profile-transaction.ts blob 05c3e465b69fe0994b6d8623667998458b1a9467 and lifecycle-journal.test.mjs blob 2fba620a3462ad484b6b8fe96be08238f6a04809 unchanged. Diagnostics: safe retreat expired20/retained1/frontier1; final extraction tick fresh1/expired1/excluded0/frontier1; death boundary remains positive1. All 7 new tests passed. Remove temporary isolated candidates/step; retain read-only CI. Verify official integrated 561/561 before d.4.
Opt-in staged Journal V5 extends latest retreat disposition; preserves first-clear entitlement, committed XP/assets/streak, expires ordinary uncollected drops on authorized retreat; legacy V1–V4 and prior V5 supported. Final extraction kill uses actual combat with validated channel-start checkpoint; no full natural uninterrupted extraction/clear-cancellation proof yet. Latest disposition is not lifetime history or coordinated-tamper proof. Next d.4: safe advance/backtrack/completed restart must not silently expire ordinary pending drops; fail closed on unresolved ordinary bundles until P05-01c pickup/overflow, or preserve exact bounded bundles without payout. Establish explicit transition contract, safe configuration and conservation, no floor skip/replay duplicate. Do not introduce mandatory gameplay blockade in final product; staged guard only. b.5 full acceptance, P05-01c ownership/overflow, P05-02 browser durability, P05-03 balance and original gates retained. No local full regression.

- rev 105 / LOG-0106：Official Actions 46809622508/job143216250384 exact ae66a334db910065a717c8cbf38ae784b5333cb2 success, 551 core +10 guard=561/561, strict typecheck, zero fail/cancelled/skipped/todo, both d.3 blobs match, archive15571260273; retreat expired20/retained1 and extraction fresh1/expired1. Stage d.4 safe transition and configuration contract: V5 advance/backtrack/completed restart reuses authoritative profile transition, requires no unresolved ordinary pending bundles, archives first-clear, retires ledger once, starts new scope, no payout. Preparation configuration reuses intrinsic asset conservation, verifies unchanged run/ledger/streak and pending/retention. Six new tests expected 557 core +10 guard=567. One old unsupported advance assertion now checks actual illegal floor phase.
Temporary fail-closed guard on ordinary pending is staged-only, not final game design. Normal first clear currently generates ordinary bundles, so normal newly reward-enabled ascent cannot progress without P05-01c; historical-clear activation/replay fixtures verify actual legal transitions with no historical backfill. No manual deletion/exclusion trick, no ownership. Completed restart code included, dedicated 20F actual test remains next bounded batch or b.5; first-clear-only retirement branch already proven by pure contract and real safe retreat but requires actual pickup seam for normal advance. Full natural extraction/clear cancellation, multi-floor reward-enabled normal play, durable IndexedDB, real-time performance, balance and original gates retained. b.5 must distinguish staged acceptance vs final pickup-integrated acceptance. No local full regression; candidate CI required.
