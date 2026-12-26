# 專案交接 — Hex（六貫棋）

## 目標與使用情境
- 靜態離線二人對戰六貫棋（Hex）Web App（MIT），支援 7×7 / 9×9 / 11×11（預設 11×11）、紅方連通上下邊、藍方連通左右邊、派規則（Swap / Pie Rule）、6 段分級 MCTS+RAVE+虛擬橋接 AI、名局打譜、擺殘局、存／讀棋譜（含手動貼上匯入）、雙人電腦輔助與線上 P2P 4 碼開房＋8 人觀戰。

## 使用者已確認的偏好、專案例外及原因
- **保留線上 P2P「協議平局（Offer Draw）」**：雖 Hex 拓撲上無自然和局，但使用者要求保留雙方協議平局以維對弈和氣。
- **無隱藏資訊協定**：Hex 為完全資訊公開盤面，線上 P2P 不需 Commit-Reveal。
- **平行雙版本策略（方案 B1）**：本案為輕量純 JS 版 `hex`（MIT），另建 `hex-master`（GPL-3.0-or-later）並由 `hex-master/tools/sync-ui.mjs` 單向同步 UI 與 L1–L5。

## 檔案分工、資料保存、版本與快取機制
- 核心模組：`engine.js`（Union-Find 連通＋Pie Rule＋盤面碼編解碼）、`ai.js`（MCTS+RAVE+2-Bridge+Two-Distance）、`classics.js`（開局／戰術／殘局題庫）、`pvp.js`（PeerJS P2P；已修正匯出 `openSession` 與觀戰端信令）、`qr.js`（`@paulmillr/qr` MIT）、`app.js`、`locales.js`（18 語系）、`config.js`、`site.js`（已修正 `canApplyUpdate` 殘留 `count`）。
- 儲存與穩健性：`localStorage` 前綴 `hex.`，全面以 `try/catch` 安全包裝，狀態 JSON 帶 `schemaVersion: 1` 且讀到損毀資料自動降級清除；附全域 `error` / `unhandledrejection` 逃生出口（`#errorBanner`：重設設定／重新載入）。
- 目前版本：`v003`（前版 `v001` 已封存至 `history/v001.html` 與 `history/index.json`）。

## 本次 REVIEW.md 關鍵 Bug 與 Top 3 修繕（`v002` → `v003`）
- **P2P 錯誤與連線狀態補齊、清理孤兒／無效控件**：
  - `app.js` `startPvp` 補接 `pvp.js` 的 `signaling` / `connecting` / `waiting` / `error`（`roomNotFound`、`roomTaken`、`invalidCode`、`unsupported`、`networkError`）並同步顯示至 `#pvpStatusLine`、`#statusText` 與 Top Layer Toast，修正 `?room=` / `?spectate=` 直連進入時無回饋的問題。
  - 依 `pvpRules.assist` 實際顯示 `#pvpOppAssistBar` 電腦輔助資訊，並清理未接線的 `action === 'assist'` 殘碼。
  - 將 `#pvpRulesBtn` 英文改為名實相符的 `Draw / Resign`（繁中 `平局／認輸`）；於非 Solo AI 模式（如 `Local` 雙人）隱藏無作用的 `#swapBtn`，並自動調整 `.move-slot` 為 2 欄對稱排版。
- **打通殘局猜棋、Pie Rule 區分與前進對稱**：
  - 進入 `category === 'puzzle'` 殘局題時預設開啟 `studyGuess = true` 並顯示提示，點開即可直接在棋盤猜著。
  - 區分 `#pieSwapBtn`（`⇄ 派規則交換`）與 `#swapBtn`（`與電腦換邊`），開啟 `◎ 評估` 時將 `ev.swap` 勝率同步顯示於 `#pieSwapBtn` 上。
  - 修正 Solo AI 模式下 `redoBtn` 僅前進 1 步卡在 AI 回合的問題，對齊 `undoBtn` 一次前進至人類回合；停在 AI 回合點擊棋盤時提供 Toast 引導。
- **80/20 首屏瘦身與手機 11×11 棋格放大**：
  - 將低頻 `#language` 與 `#evalSpeedSelect` 移入 `#helpDialog` 偏好設定區，精簡頂欄與操作列。
  - 將 `computeBoardGeometry` 的 `padX / padY` 由 `40 / 38` 收斂為 `24 / 22`（同步微調座標標籤間距防裁切），並壓縮空 `#moveLog` 高度至 `40px`，釋放手機首屏空間。
- **驗證與單檔重建**：重建 `offline.html`（`v003`），`tests/audit.test.mjs`、`tests/mutation.test.mjs`、`tools/verify.mjs`（23/23）、`stability-lint hex`（0 error / 0 warn）與 `stability-smoke hex`（5/5 gates）全數通過。

## 本次 R2 規範升級與 UI 打磨（`v001` → `v002`，對齊 `webapp-kit d6540e5`）
- **四層 `docs/KNOWLEDGE.md`**：補齊願景／憲法／真人原話、技術真相與決策依據、核心決策與踩坑、近期收件區（≤ 150 行）。
- **R053 分享與微互動**：保留右上角彎箭頭分享彈窗＋QR 碼，新增 `#shareNativeBtn` 主按鈕與終局 `#gameOverShareBtn`（優先 `navigator.share`，不支援降級複製網址＋1.8s 不擠動版面 Toast）；空盤分享純淨正式網址 `https://peterkuo.github.io/hex/`。補齊 18 語系翻譯與 `?` / `Esc` / `Ctrl/⌘+S` 快捷鍵說明。
- **CSS Design Tokens 與無障礙**：補齊 `--line`、`--tap-min: 44px`、加深 `--muted` 達 WCAG AA、`:focus-visible`、主要互動觸控目標 ≥ 44×44px、`@media (prefers-reduced-motion: reduce)`、Open Graph meta、`og:url` / `og:image`（僅正式站）。
- **UI 視覺與操作質感打磨**：SVG 陶磁徑向漸層棋子與投影、勝利金線連線（`.win-link`）、空格鍵盤焦點與 `Enter`/`Space` 落子、空走步區低調提示、`theme-color` 隨主題切換、`.status-bar` 穩定高度、按鈕 hover/active 回饋與手機頂部排版收斂。
- **Bug 修復**：修正 `pvp.js` 未匯出 `openSession` 及觀戰端 `remotePeerId` / `ANSWER` 判斷錯誤；修正 `site.js` `canApplyUpdate()` 誤參考未定義 `count`。
- **CI**：新增 `.github/workflows/verify.yml`（執行 `tests/audit.test.mjs`、`tests/mutation.test.mjs`、`tools/verify.mjs` 與公開部署後首頁檢查）。

## 本機預覽、測試、建置及發布指令
- 本機預覽：`node tools/preview.mjs 4184`
- 品質驗收：`node --test tests/audit.test.mjs tests/mutation.test.mjs tools/verify.mjs`
- 分級校準：`node tools/calibrate-levels.mjs`
- 重建離線檔：`node tools/offline.mjs`
- 封存舊版：`node tools/history.mjs <commit-sha>`

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 遠端：`https://github.com/peterkuo/hex.git`（`main` 分支）
- 正式網址：`https://peterkuo.github.io/hex/`
- `webApps` 公開清單：依本輪協調指示未更動，由協調者統一批次同步版號。

## 已測項目與結果、實機待測項目
- `node --test tests/audit.test.mjs tests/mutation.test.mjs tools/verify.mjs`：全數通過（含 2,000 局差分、12/12 突變體擊殺、18 語系、離線單檔與 `history/v001.html` 封存驗證）。
- 無頭 Edge 實機煙霧測試：`1280×800` 與 `390×844` 均 0 `console.error`/`pageerror`/失敗請求、0px 水平溢位、核心落子/AI 回覆/悔棋/前進/評估/分享 QR 與 1.8s Toast/`?` 與 `Esc` 快捷鍵/`localStorage` 重整還原/損毀 JSON 復原/錯誤逃生橫幅與 `file://` 離線單檔皆通過。
- 待實機確認：真實手機（iOS Safari / Android Chrome）觸控與 `navigator.share` 系統分享面板；雙機實網 WebRTC P2P 連線與 8 人觀戰。

## 已知限制與下一步
- 線上 P2P 仰賴 PeerJS 公共信令伺服器與 STUN，複雜 NAT/防火牆環境可能需稍候或無法直連。
- `hex-master` 若需同步本次 MIT UI 改善與 `pvp.js`／`site.js` 修復，可在後續由 `hex-master` 視窗執行 `sync-ui.mjs`。
