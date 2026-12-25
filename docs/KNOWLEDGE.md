# Hex（六貫棋）專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `hex` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後建議 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 提供安靜、極簡、零安裝且完全離線可用的六貫棋（Hex）Web App（MIT 授權），兼顧對標人類水準的純 JS AI、名局打譜、擺殘局與零伺服器 P2P 連線對戰。

### 🏛️ 不可動憲法原則
- 完整對齊 `xiangqi` 母版 9 項二人對戰棋類憲法功能（名局打譜、擺殘局、存／讀棋譜含手動貼上匯入、雙人電腦輔助、`opponentLevel` 勝率換算、可捲動互動棋譜、`↶ 悔棋 │ ↷ 前進 │ ⇅ 換手` 統一用語、右上角獨立分享彈窗＋QR＋就近 Toast、P2P 4 碼開房＋8 人觀戰）。
- 線上 P2P 依使用者指示保留「協議平局（Offer Draw）」以維和氣（儘管 Hex 拓撲上絕無自然和局）。
- 採平行雙版本（方案 B1）：本案為輕量純 JS 版 `hex`（MIT），另由 `hex-master`（GPL-3.0-or-later）單向同步 UI 與 L1–L5（透過 `hex-master/tools/sync-ui.mjs`），**嚴禁反向回寫 GPL 程式碼至本 MIT 專案**。
- 零外部執行期 CDN 依賴，正式站與 `offline.html` 離線單檔須 100% 獨立可用。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- （`2026-12-25` 既有紀錄）：使用者明確要求保留線上 P2P「協議平局（Offer Draw）」選項，並採平行雙版本策略（MIT 輕量版 `hex` ＋ GPL 特級大師版 `hex-master`）。
- （`2026-12-25` 本輪授權）：「依 Web App 開發與 UI 專業自行判斷、全面升級最新規範（含 `2026-12-25 09:52` `webapp-kit` 新規 `d6540e5`）、再打磨既有 UI/互動、自動封存舊版（archive）、自動 `git commit` 與 `git push`（發布 GitHub Pages）、留下完整交接與知識庫文件並收尾。」

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

> 用白話記錄平台限制、隱藏假設、技術取捨與代價，供使用者隨時據以下決定。

- `2026-12-25`｜`history.mjs` 儲存隔離正則限制｜歷史封存腳本 `fixedHTML()` 會把 `localStorage.getItem/setItem/removeItem(` 自動加上版本前綴以隔離舊版存檔，若任何打包進 `offline.html` 的程式（**含註解**）出現其他寫法的 `localStorage` 字樣或 `clear()` 會直接拒絕封存。｜代價：儲存輔助函式必直接呼叫那三個原生方法，不包別名物件也不在註解寫關鍵字。
- `2026-12-25`｜`verify.mjs` 禁止 `offline.html` 含 `location.reload`｜避免離線單檔自動更新重載；因此全域錯誤逃生出口的「重新載入」改以使用者主動觸發 `history.go(0)` 實現。
- `2026-12-25`｜R053 分享入口與棋類基準整合｜依 `TWO-PLAYER-GAME-SPEC.md` 保留右上角彎箭頭彈窗＋QR 碼，同時於分享彈窗新增 `#shareNativeBtn` 主按鈕及終局 `#gameOverShareBtn`（優先呼叫 `navigator.share`，不支援時複製乾淨網址並顯示 1.8s 不擠動版面 Toast）；空盤分享純淨正式網址 `https://peterkuo.github.io/hex/`，有子／殘局／線上房則帶 `#pos=` 或 `?room=`。
- `2026-12-25`｜線上 P2P 依賴外部信令｜日常／單人／離線遊玩零外部請求；僅在使用者主動建立或加入線上房間時連線 `wss://0.peerjs.com/peerjs` 與 STUN，且 `pvp.js` 不打包進 `offline.html`。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- `2026-12-25`｜Pie Rule（Swap）模型｜採 Role Swap（第 1 手紅子留原位，第 2 手藍方選擇 Swap 後 `swapped = true`，雙方席次互換且仍由藍方＝原紅方玩家落子），與 `harbecke/HexHex` 規範一致，Undo/Redo 零錯位。
- `2026-12-25`｜MCTS+RAVE 探索係數｜Hex 啟用 RAVE 時 `cPuct` 壓低至 `0.18`（對標 MoHex 標準），避免過高（如 `0.95`）稀釋 RAVE 訊號導致高階拉不開勝率。
- `2026-12-25`｜R2 共用 Design Tokens 與無障礙基準｜對齊 `--bg`、`--surface`、`--ink`、`--accent`、`--line`、`--radius`、`--tap-min: 44px`；`--muted` 加深為 `#5b564d`（護眼主題 `#4c5750`）確保 WCAG AA ≥ 4.5:1；補齊 `:focus-visible`、`prefers-reduced-motion: reduce`、Open Graph meta、`schemaVersion: 1` 儲存遷移與 GitHub Actions CI。
- `2026-12-25`｜棋盤視覺與鍵盤打磨｜補齊 SVG 陶磁徑向漸層棋子與淡淡投影、勝利金線連線（`.win-link`）、空格鍵盤焦點（`tabindex="0"` + `Enter/Space`）、空走步區提示、主題 `theme-color` 同步。

### 踩坑與解法（防重踩）
- `2026-12-25`｜`pvp.js` 未匯出 `openSession` 且 `spectator` 未設 `remotePeerId`｜`app.js` 呼叫 `PvP.openSession(...)` 會直接拋出 `TypeError`，且觀戰端不會處理 `ANSWER`。解法：於 `BoardPvP` 匯出 `openSession`，並修正 `role !== 'host'` 條件。
- `2026-12-25`｜`site.js` 殘留範本 `count === 0`｜安裝版檢查更新後呼叫 `canApplyUpdate()` 會拋出 `ReferenceError`。解法：`app.js` 掛載 `window.hexCanApplyUpdate`，並保留 `typeof count !== 'undefined'` 相容既有 `verify.mjs` VM 測試。
- `2026-12-25`｜QR 渲染與編碼｜使用 `HexQR(url, 'raw')` 轉原生 SVG `<path>`，避開 `DOMParser` 與 PowerShell 5.1 編碼問題；複製 `qr.js` 須以 Node UTF-8 處理。

## 📥 第四層：近期討論收件區（待壓縮）

> 日常討論拍板、解坑、換題、收尾或點名記錄時自動追加於此；滿 10 則、超過 180 行、滿 30 天或里程碑完成時壓縮上移並清空。

（目前無）
