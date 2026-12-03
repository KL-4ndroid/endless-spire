# 無盡之塔｜PLAY-06b.3b 實機驗收及私有 Alpha 準備
狀態：候選準備，尚未部署。只測試工作階段版本，不含正式永久養成。
## 1. 版本與取件
- GitHub 私有庫 KL-4ndroid/endless-spire，feature/playable-alpha，Draft PR #6。從該分支的**同一 SHA**成功 Actions 下載 alpha-approved-<SHA>；中間 alpha-build-candidate-<SHA> 不是完整驗收產物。
- Chromium job 原本的 production build 通過原有 e2e 後才封裝 dist，包含 RELEASE.json（SHA、核心基準、工作流程 run、鎖檔摘要、session-only 標示）與 SHA256SUMS。最終 alpha-package-gate 依賴 play-contract、browser-candidate、mobile-webkit-candidate 全部成功，下載同 run 同 SHA 建置，校驗清單後才上傳 approved artifact。不是上線許可或正式發布。Artifact 7 天保留；勿上傳環境變數、token、登入狀態、node_modules 或來源目錄。
- 解壓後在有 Python 3 的開發機執行 cd 到 artifact 根目錄、sha256sum -c SHA256SUMS（macOS 可使用 shasum -a 256 -c SHA256SUMS），核對 RELEASE.json SHA；python3 -m http.server 4173 --bind 127.0.0.1 --directory dist，桌機開 http://127.0.0.1:4173/。不可直接 file:// 開啟 ES module。手機實機可以使用同一可信私人區域網路的測試主機 IP（僅測試時改 bind 為該主機 LAN IP，勿開放公網/路由器轉發；HTTP LAN 非正式 HTTPS 驗收）。跨網路用獨立受保護的 HTTPS Vercel preview。
## 2. 私有 Vercel 預覽（待授權）
- 目前以已登入的 Vercel connector 依 repoUrl 查詢為零結果（只代表此次可見的結果）；尚未選定 team/project 或確認權限/方案。不可建立、連結、發布或變更任何 Vercel 專案，直到 owner 授權指定目標。不要使用 production 或公開預覽，不要覆蓋其他產品。
- 建議新獨立專案，選定 team/project，先確認 Deployment Protection 對預覽 URL 有效並核對允許的使用者。不得為了通過測試關閉保護。不可用網址不公開、robots 或 noindex 代替驗證。若方案不支援所需保護，停止雲端部署，使用私人 LAN 驗收。
- 靜態 Vite app；如使用 Git build，root apps/web，必須允許讀取 repo 外於 rootDirectory 的 packages/core（仍在同 repo），install npm ci --workspaces=false --ignore-scripts --no-audit --no-fund，build npm run build --workspaces=false，output dist，Node 22.x。核對實際 lockfile hash 與 source SHA；不設定 production 自動發布。Git 連結可能觸發自動部署，故必須先核對防護/自動部署行為；更偏好手動部署已驗收的精確靜態 artifact，若選 prebuilt CLI 路徑需先生成並核對 Vercel Build Output API 格式，dist 並非直接 --prebuilt 格式。實際 CLI 版本及 project settings 部署前核對。不要建立自動 deployment secret workflow。
- 部署前確認 exact SHA 三個 CI jobs + package gate success、使用者授權、project protection。部署後檢查無登入訪客無法取得 HTML 或資產，已授權使用者能載入 Canvas、驗證 SHA、無 console/runtime error；記錄 URL/部署 ID/測試結果。只提供 owner 私有 URL；不改 main，不 promotion，不 production domain。若錯誤保留證據並停止，不繞過權限。
## 3. 實體裝置矩陣（全部待測）
| 裝置 | 瀏覽器 | 方向 | 結果 |
|---|---|---|---|
| Windows/macOS 桌機（記錄型號） | Chromium | 一般 | 待測 |
| iPhone（記錄型號/iOS 版本） | Safari | 直向/橫向 | 待測 |
| Android（記錄型號/版本） | Chrome | 直向/橫向 | 待測 |
每次記錄 SHA、裝置/OS/browser、viewport CSS px、DPR、是否省電、特效模式、日期、重現步驟、截圖/錄影（不含私密通知或登入憑證）。
### 操作腳本
1. 開啟遊戲，確認準備階段可進入 1F，HUD、搖桿及技能鍵可見，沒有水平溢出。
2. 左指八方向移動；右指短按/長按、拖曳瞄準、點選可見怪物；雙指同時移動施法，分開放手、第三指干擾、手指滑出再放手，不自動攻擊。
3. 旋轉中雙指仍按住，確認暫停、輸入歸零、沒有背景運算，返回後需按繼續；切換 App、鎖屏、真實通知/來電（使用者自行安全測試）重覆驗證。勿為測試撥打緊急電話。
4. 1F 正常打怪，觀察傷害、技能冷卻及魔力。切換初始與明示練習 Build；風暴彈/連鎖、召喚微光各測，戰鬥期間不能更換。死亡回 1F，保留本次 session 最高樓層。重新整理會失去本次練習資料（明示限制），不要當正式存檔。
5. 在小尺寸橫向確認暫停/恢復按鈕、Canvas 5:3、不遮擋預警。檢查瀏海、系統工具列、字體放大、頁面捲動、弱網首次載入。
6. 連續玩至少 10 分鐘，記錄是否卡頓、過熱、黑屏、失焦或記憶體上升。可先做一般樓層體感；目前沒有公開的壓力測試場，不能假稱 100/300/500 怪或 1000 投射物已測。
## 4. 效能與正式驗收
- 現有 prototype 沒有真實裝置 p95/p99、input-to-render、10min memory benchmark。下一批應加入本地 opt-in 診斷收集、有限樣本與匯出（不傳外部、不包含憑證），用實際權威怪物/投射物數量及 tick/frame 時間標記；壓力場需獨立測試而非作弊功能。
- 依 ARCHITECTURE 保留 100/300/500 怪、1000 投射物、10分鐘記憶體、p95/p99 frame/sim tick、長幀、輸入延遲等；100怪代表性手機 p95 frame <=33ms。只降視覺效果，不可減少權威命中或改變 Tick。沒有資料時記 N/A，不以模擬或 headless 推論實機 FPS。
- 私有 Alpha 只供開發驗收。正式發布仍需 durable profile、掉落/裝備、存檔相容、全塔平衡/內容及實機效能。缺陷分級：P0 資料/權限/核心規則錯誤；P1 無法遊玩/失控/中斷失效；P2 可操作但顯示或手感問題。P0/P1 阻止擴大測試。

## PLAY-07a — local opt-in performance diagnostics candidate
PLAY-06b.3b exact 0b0661428bee52e366e0fadfe96316df10c734ad Actions 46997012951 all four jobs success: contract 143879050118 565 core +10 guard +52 web=627/627 zero fail/cancel/skip/todo, strict checks and tracked lock; Chromium 143879050603 12/12 (33.9s), Vite 3.27s; WebKit 143879050667 1/1 (21.7s), Vite 6.19s; alpha-package-gate 143883348103 verified commit/run/manifest and all four SHA256 entries, approved artifact 15666579584 (486851 bytes). Downloaded intermediate 15667921193 and approved ZIP, checked identical bytes for all five entries, complete manifest, exact commit/run/core/lock; approved ZIP SHA256 6ba550615945aca66a5986aeb453d6a6e7a1baec56a03cba8e695fc76d66f8bc. PLAY-06b.3b DONE for gated static package, not hosted or real-device acceptance. Recreate staged 184e26094347307fe83a38e414a86e6285b29af9 on accepted parent with original diagnostic source/test bytes unchanged. Default-off local diagnostic, bounded 4096 rolling samples per series, cumulative mean/peak/count and >50ms intervals; active Phaser update intervals and core adapter step timed separately from front-end session step (snapshot/FX included); actual living enemy/projectile population, no simulation authority. Explicit report generation with core baseline and viewport/DPR, selectable JSON; no network or persistent storage. Core baseline is not the frontend SHA; record RELEASE.json separately for actual test identity. No GPU-presented FPS claim, input latency and memory null; intervals at pause/resume boundaries approximate active time, not exact stopwatch. Five new unit and one Chromium test, expected 632 unit +13 Chromium +1 WebKit +package gate, not executed for new candidate. Existing tests/core/lock/workflow unchanged. Retain all density and physical-device gates. No deployment/merge, no Vercel changes; private protected preview requires owner authorization. Next verify candidate exact CI and approved package, then PLAY-07b protected preview setup on authorization. Branch-local IDs.


## PLAY-07a.1 — desktop viewport regression repair candidate
PLAY-07a exact e1f487ec70c461cacc4390bc772816f385fde615 Actions 46998529726: contract 143884445999 verified 565 core +10 guard +57 web=632/632, zero fail/cancel/skip/todo, strict checks; WebKit 143884445649 success; Chromium 143884445326 built and typechecked but 11/13 passed (controls accepted casts=0, fx received=0); package gate 143887268004 skipped. Downloaded private report 15669265291, both error snapshots show actual defeat and zero kills/full mana. Both failing tests used unverified raw mouse coordinates after the start button scrolled the page; passing build tests scroll the canvas first. Suspected viewport/scroll issue, not yet proven. Repair candidate centers desktop arena on start/resume, preserves coarse-pointer behavior and focus; existing two tests scroll canvas before sampling live target and explicitly hit-test DOM coordinates, preserve all combat/pause/FX assertions and native mouse input. Add 1280x720 desktop start/resume visibility, focus and real cast regression. No core, workflow, lock or unit-test changes. Expected 632 unit +14 Chromium +1 WebKit +package gate; exact new CI not yet executed. Owner delegated continuation including protected private preview, only if no extra payment or public exposure; proposed isolated project endless-spire-playlab, no production or automatic Git deployment; verify protection and exact artifact before deployment. Physical device and durable profile remain pending. Branch-local IDs. No local full browser run claimed.
