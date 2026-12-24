# 專案交接 — Hex（六貫棋）

## 目標與使用情境
- 靜態離線二人對戰六貫棋（Hex）Web App（MIT），支援 7×7 / 9×9 / 11×11（預設 11×11）、紅方連通上下邊、藍方連通左右邊、派規則（Swap / Pie Rule）、6 段分級 MCTS+RAVE+虛擬橋接 AI、名局打譜、擺殘局、存／讀棋譜（含手動貼上匯入）、雙人電腦輔助與線上 P2P 4 碼開房＋8 人觀戰。

## 使用者已確認的偏好、專案例外及原因
- **保留線上 P2P「協議平局（Offer Draw）」**：雖 Hex 拓撲上無自然和局，但使用者要求保留雙方協議平局以維對弈和氣。
- **無隱藏資訊協定**：Hex 為完全資訊公開盤面，線上 P2P 不需 Commit-Reveal。
- **平行雙版本策略（方案 B1）**：本案為輕量純 JS 版 `hex`（MIT），另建 `hex-master`（GPL-3.0-or-later）整合 `harbecke/HexHex` 18 層 64 通道 CNN 權重並由 `hex-master/tools/sync-ui.mjs` 單向同步 UI 與 L1–L5。

## 檔案分工、資料保存、版本與快取機制
- `engine.js`（Union-Find 連通＋Pie Rule＋盤面碼編解碼）、`ai.js`（MCTS+RAVE+2-Bridge+Two-Distance）、`classics.js`（開局／戰術／殘局題庫）、`pvp.js`（PeerJS P2P）、`qr.js`（`@paulmillr/qr` MIT）、`app.js`、`locales.js`（18 語系）、`config.js`。
- 本機設定與進行中對局保存於 `localStorage`（前綴 `hex.`）。目前版本：`v001`（尚未 `git commit` 與發布）。

## 本機預覽、測試、建置及發布指令
- 區網預覽：`node tools/preview.mjs 4184 --lan 192.168.1.25`（目前運行於 `http://192.168.1.25:4184`）
- 品質驗收：`node --test tests/audit.test.mjs tests/mutation.test.mjs tools/verify.mjs`
- 分級校準：`node tools/calibrate-levels.mjs`
- 重建離線檔：`node tools/offline.mjs`

## 已測項目與結果、實機待測項目
- 已全數通過：6 道品質驗收、`calibrate-levels.mjs`、18 語系與 `offline.html` 檢查、Edge 實機 `1280×800` 與 `390×844` E2E（詳見 `AUDIT_REPORT.md`）。
- 待使用者試玩確認後，再詢問是否 `git commit`、`gh` 推送與更新 `webApps`。
