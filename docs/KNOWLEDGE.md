# Hex（六貫棋）專案知識庫

> 最後壓縮日期：2026-12-25

## 🏛️ 第一層：憲法原則
- 完整對齊 `xiangqi` 母版 9 項憲法功能，線上 P2P 依使用者指示保留「協議平局（Offer Draw）」以維和氣。
- 單向同步至 `hex-master`（透過 `hex-master/tools/sync-ui.mjs`），嚴禁反向回寫 GPL 程式碼至本 MIT 專案。

## ⭐ 第二層：核心重點與現行決策
- **Pie Rule（Swap）模型**：採 Role Swap（第 1 手紅子留在原位，第 2 手藍方選擇 Swap 後 `swapped = true`，雙方席次互換，仍由藍方＝原紅方玩家落子），與 `harbecke/HexHex` 規範一致且 Undo/Redo 零錯位。
- **MCTS+RAVE 探索係數**：Hex 啟用 RAVE 時 `cPuct` 必須壓低（實測 `0.18`、對標 MoHex 標準），過高（如 `0.95`）會稀釋 RAVE 導致高階無法拉開勝率。
- **QR 渲染**：`HexQR(url, 'raw')` 轉原生 SVG `<path>`，避免 `DOMParser` 與 PowerShell 5.1 編碼問題；複製 `qr.js` 須以 Node UTF-8 處理。

## 📥 第三層：近期討論收件區
（無）
