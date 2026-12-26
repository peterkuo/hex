# 產品評審團審查意見：`hex`

> 修繕進度：已於 v003 完成 Top 3 與關鍵 Bug 修繕
> 審閱日期：2026-12-26｜審閱模式：多觀點產品評審團（唯讀審閱，未修改任何程式碼）
> 綜合評分：**76 / 100**（🟡 75-89 堪用待打磨）｜美學 78 · 介面合理性 70 · 極簡 72 · 傳播 80 · 護城河 76
> 一句總評：核心棋規與純 JS AI 演算法是精品級，但硬套象棋母版外殼留下未接線 P2P 控件、雙 Swap 混淆與 69 顆按鈕的臃腫首屏。

---

## 1. 一句總評與五維短評

> **一句總評**：底層棋規與純 JS AI 演算法是「精品級」，但外殼直接搬運象棋母版，留下數個未接線的 P2P 殘留控件、雙「換手／Swap」語意打架，以及不合 Hex 輕巧氣質的 69 顆按鈕重量級介面。

| 評審維度 | 分數 | 一句短評 |
| --- | --- | --- |
| 🎨 美學與視覺氣質 | **78** | 暖紙／護眼雙主題與陶磁徑向棋子、勝利金線質感佳，但 SVG 外距過寬壓縮手機棋格，空棋譜框顯得零碎。 |
| 🖐️ 互動與介面合理性 | **70** | 存在孤兒元件（`#pvpOppAssistBar`）、被吞掉的 P2P 錯誤狀態、`Local` 模式無效的 `⇅ Switch` 鈕，以及悔棋／前進／殘局題的斷鏈。 |
| ✂️ 80/20 極簡與 KISS | **72** | 全頁 69 顆按鈕＋9 個下拉選單太重；低頻 `#language` 與 `#evalSpeedSelect` 佔據主畫面，反而掩蓋「一分鐘學會」的 Hex 魅力。 |
| 🚀 傳播力與分享設計 | **80** | QR 碼、原生 `navigator.share`、終局 `#gameOverShareBtn` 與 `#pos=`/`?room=` 連結完整，唯缺一句戰況摘要與 `?room=` 直連回饋。 |
| 💎 差異化與護城河 | **76** | 純 JS MCTS+RAVE+2-Bridge 校準與 `opponentLevel` 勝率換算實力紮實，但未轉化為 Hex 專屬的橋接／連通教學體驗。 |

---

## 2. 七問直擊

### 賣點是什麼？
- **核心定位**：零安裝、完全離線可用、內建 6 段位校準純 JS AI（MCTS + RAVE + 2-Bridge + Two-Distance）與零伺服器 WebRTC 連線的極簡六貫棋（Hex）Web App。
- **誰最受益**：想在通勤離線練棋的中階棋友、需要打譜與 7×7／9×9 殘局教材的入門者，以及不想註冊帳號就用 4 碼／QR 開局的線下與遠距友人。
- **定位危機**：作者自己在 `README.md` 放了 `hex-master`（AlphaZero CNN 版）的連結，若純 JS 版介面又走象棋般厚重的多層對話框路線，容易卡在「論棋力不如 `hex-master`、論輕巧又不夠無印純粹」的尷尬帶。

### 功能有達到宣稱嗎？（功能核實）
核心演算法與棋規完全達標（`engine.js` 的 Union-Find、Role-Swap Pie Rule、180° 對稱性與 `ai.js` L1–L6 嚴格校準皆為真材實料），但 **UI 層從象棋母版同步時留下 5 處「半成品／漏接／無效控件」**：
1. **孤兒元件 `#pvpOppAssistBar`（`index.html:77`、`app.js:72, 958`）**：開房時可設定 `pvpAssistSelect`（雙人／紅／藍電腦輔助），`index.html` 也預留了 `#pvpOppAssistBar` 警示條，但整個 `app.js` **從未寫入文字也從未解除 `hidden`**，對手完全不知自己或對方開了輔助。
2. **掛羊頭賣狗肉的 `#pvpRulesBtn` 與失聯的 `assist` 請求（`index.html:52, 65-72`、`app.js:1032, 1495`）**：右上按鈕寫著「Rules（規則）」，點開 `#pvpDrawResignBar` 卻只有「提出和棋／認輸／取消」；同時 `app.js` 監聽了 `action === 'assist'` 的同意協議，卻沒有任何按鈕能發送該請求。
3. **`pvp.js` 錯誤狀態被 `app.js` 吞掉（`app.js:978-994` vs `pvp.js:68-73, 412-430`）**：`pvp.js` 會回報 `onStatus('error', 'roomNotFound' | 'roomTaken' | 'networkError')` 與 `'connecting'`，但 `app.js` 的 `onStatus` 只處理 `connected`、`disconnected`、`closed`。結果輸入錯的 4 碼房號或遇到衝突時，`#pvpStatusLine` 會**永遠卡死在「等待中」**。
4. **`Local` 雙人模式下的空轉按鈕 `#swapBtn`（`app.js:630, 1209-1217`）**：在同機雙人模式中，`#playBar` 的 `⇅ Switch` 按鈕依然可點，點下去只修改 `humanSide` 變數，對盤面、輪次與顏色毫無任何視覺或功能影響。
5. **`◎ 評估` 遺漏 Pie Rule 的 Swap 勝率顯示（`ai.js:803` vs `app.js:456`）**：`ai.js` 的 `evaluateMoves()` 會計算並回傳 `{ idx: -1, swap: true, winRate }`，但 `app.js` 在 `renderBoard()` 建 `evalMap` 時直接跳過 `ev.swap`，導致第 2 手最該 Swap 時棋盤既沒有出現最高優先的主色標記（`rank === 0` 被佔走），`#pieSwapBtn` 上也沒顯示 Swap 勝率。

### 操作方式、任務流程與介面配置合理且最佳化了嗎？
- **端到端主流程斷鏈處**：
  - **開局 → 落子 → 悔棋／前進**：在 Solo AI 模式下，若玩家執藍（後手）且在開局第 1 手後按 `↶ 悔棋`（回到空盤，`reviewPaused = true`），或按 `↷ 前進`（每次只前進 1 步且不觸發 `scheduleAiMove()`），盤面會停在 AI 的回合但 AI 不下子，玩家點棋盤也沒反應且無 Toast 提示，必須自己發現狀態列右側出現了小小的 `#resumeAiBtn`（`▶ 讓 AI 走棋`）。
  - **?room= 分享直連流程**：透過網址 `?room=1234` 或 `?spectate=1234` 進入時，`handleUrlParams()` 直接呼叫 `startPvp()` 卻**不開啟 `#pvpDialog` 也不更新 `#statusText`**。連線完成前，狀態列顯示「輪到紅方」，玩家點棋格毫無反應（`if (!pvpConnected) return`），沒有「連線中／等待對手」的回饋。
  - **打譜殘局題流程（`classics.js` + `app.js:762`）**：打開 `puzzle-7x7-bridge` 等 1 手必勝殘局時，程式預設 `studyGuess = false`（猜棋關閉）。玩家看到題目「找出一步必勝」直接點棋盤會**完全沒反應**；而按 `→ 下一步` 又直接劇透答案。殘局分類應該預設自動開啟 `studyGuess = true`。
  - **雙「Swap／Switch」同台干擾**：第 2 手時，狀態列跳出 `#pieSwapBtn`（`⇄ Swap`），下方 `#playBar` 同時存在 `#swapBtn`（`⇅ Switch`）。圖示幾乎一樣、語意又都是「交換／換手」，新手極易把「派規則換邊」跟「跟 AI 互換執色」搞混。
- **手機單手熱區與排版（390×844）**：
  - 動作列 `#playBar` 在棋盤下方屬於拇指熱區，三排整齊且按鈕皆達 `--tap-min: 44px`，這點做得很好。
  - 但 11×11 棋盤在 `computeBoardGeometry(11)` 設了 `padX = 40, padY = 38`，左右吃掉約 13% SVG 寬度，使 390px 手機上每顆六角格寬度僅約 ~19–21px，比常見觸控精度吃緊；縮減 SVG 內距至 `24/22` 可直接放大棋格。
- **桌面鍵盤與回饋**：支援格子 `tabindex="0"` + `Enter`/`Space` 落子與 `?`/`Esc`/`Ctrl+S` 全域快捷鍵，唯缺方向鍵在六角格網移動焦點（否則按 Tab 要穿過最多 121 格）。

### KISS 了嗎？最簡了嗎？
**還沒達到 80/20 克制**。主頁留了太多「低頻參數」與「母版慣性」：
1. **頂部 `.top-controls` 擠入 `#language`**：語系是一次性低頻設定，`#themeSelect` 與 `#soundToggle` 都已經收進 `?` 對話框了，唯獨 18 語系的 `#language` 還佔在頂欄，在手機版跟 `#levelSelect` 搶寬度（被迫雙雙縮到 `max-width: 140px`）。
2. **主操作列 `#playBar` 多掛 `#evalSpeedSelect`**：`Fast / Deep / Max`（快速／深度／極限）屬於進階引擎參數，常駐在主操作列不只多一個 `<select>`，切換到打譜模式（`#studyBar`）時它還整組被隱藏，導致兩邊 `◎ 評估` 行為不透明。
3. **擺殘局 `#setupBar` 流程過長**：擺完殘局按「開始」強制進入 `Solo vs AI`，若想「雙人研究這盤殘局」還得再點 `☰ 模式 → 本地雙人`，且對照空盤時頂部沒有明確的「紅：上下連通｜藍：左右連通」極簡圖例，全靠邊框線條讓新手猜。

### 有更好的做法嗎？
1. **把 Hex 的規則直覺放回棋盤邊緣，取代多餘文字說明**：在紅／藍邊條兩側加上極淡的雙向箭頭或端點小圓點（紅上下、藍左右），1 秒看懂勝負條件，不需靠文字解釋。
2. **精簡「主畫面 = 下棋，？」模式**：
   - 把 `#language` 與 `#evalSpeedSelect` 移入 `?` 偏好設定。
   - 把 `#swapBtn`（跟 AI 換邊）在 Local 模式直接 `hidden`，並把文案從抽象的 `Switch / 換手` 改為具體動詞 `執紅／執藍互換（與 AI 換邊）`；第 2 手的 `#pieSwapBtn` 則顯示為 `⇄ 派規則交換（搶佔首著）`（若開啟 `◎ 評估` 則直接標上 `%` 勝率）。
3. **P2P 狀態一元化**：把連線進度（`連線中 → 等待對手 → 已連線`）與錯誤碼（`房號不存在／已被佔用`）直接同步到主畫面的 `.status-bar` 與 `#pvpStatusLine`，並將 `#pvpRulesBtn` 改名為清楚的「對局（和棋／認輸）」或直接放進 `#pvpRoomBadge` 點擊選單。

---

## 3. 六大評審犀利點評

- **🎨 美學與視覺總監**：陶磁徑向棋子與勝利金線很有日用品的安靜手感，但 `padX=40` 把棋盤外框撐得太鬆、空 `#moveLog` 又像一個等著被填滿的空盒子；另外 `⇄`（Pie）與 `⇅`（Switch）兩個幾乎長一樣的符號並排在螢幕上，是視覺語言的災難。
- **🖐️ 互動與流程審查員**：`pvp.js` 明明寫了完善的錯誤碼與輔助規則，`app.js` 卻沒把 `#pvpOppAssistBar` 接起來還吞掉 `error` 狀態；加上殘局題預設不給直接落子、AI 悔棋後要自己找「讓 AI 走棋」按鈕，主流程的邊角縫隙太多。
- **✂️ 80/20 減法極簡師**：全頁 69 顆按鈕、9 個 `<select>`，光是一顆棋盤遊戲就帶了 7 個 `<dialog>`！把 `#language` 和 `#evalSpeedSelect` 請進 `?`，空棋盤時把 `#moveLog` 折疊或收窄，主頁瞬間就會像無印良品而不是棋院後台。
- **🚀 病毒傳播與分享顧問**：有 QR、有原生分享、有終局 `#gameOverShareBtn` 很對路，但現在分享出去只帶一串冷冰冰的 `HEX11:...` 連結；如果終局分享文字能帶上「我在 11×11 擊敗了 Lv.4 AI（28 手）」或殘局挑戰標題，點擊率會差很多。
- **😈 魔鬼代言人**：你們說這套跟 `hex-master` 平行雙軌，但使用者點進 `README.md` 就看到有 AlphaZero 版，來到純 JS 版卻看到一樣繁複的介面、更弱的 AI、外加一個打不開提示的 P2P 錯誤畫面——如果不先把殘留的半成品修乾淨，輕量版反而顯得像降級版。
- **🎯 六貫棋領域專家**：能做到實戰級 2-Bridge 保護、邊緣二線模板與正確 Role-Swap 的純網頁 Hex 其實非常稀有，可惜打譜庫僅 7 題且殘局題進場不開猜棋；若能在 `◎ 評估` 或殘局解析直接用虛線畫出「為什麼這兩子之間形成 2-Bridge 必連」，這套工具會瞬間變成全球最強的 Hex 教學神器。

> **評審衝突點標註**：✂️ **極簡師** 主張砍掉 `#moveLog` 佔位並合併模式選單以求極致留白；但 🎯 **領域專家** 與憲法規範堅持保留可點擊回看歷史步數的互動棋譜與名局打譜。**折衷方案**：保留互動棋譜功能，但在 `moves.length === 0`（空盤開局）時將 `#moveLog` 壓縮為單行低調提示（`min-height: 40px`），下子後再自然展開，同時釋放手機首屏高度。

---

## 4. 🏆 Top 3 最該改的高槓桿升級建議

1. **補齊 P2P 狀態回饋與清理假／無效控件（最高優先，修掉所有漏接邏輯）**
   - **哪裡改**：`app.js`（`startPvp`、`renderStatus`、`swapBtn`）與 `index.html`（`#pvpOppAssistBar`、`#pvpRulesBtn`）。
   - **怎麼改**：
     - 在 `startPvp` 的 `onStatus` 補接 `'signaling' | 'connecting' | 'error'`，依 `reason`（`roomNotFound` / `roomTaken` / `networkError`）顯示明確提示並更新主畫面 `#statusText`（尤其 `?room=` 直連進入時顯示「連線中…」）。
     - 依 `pvpRules.assist` 實際顯示並填入 `#pvpOppAssistBar`（例如「本局已開啟電腦輔助：僅限紅方」），或若決定 P2P 不提供對戰中改輔助，直接清理未接線的 `action === 'assist'` 殘碼。
     - 將 `#pvpRulesBtn` 文案從 `Rules` 改為 `對局選項`（或 `和棋／認輸`）；並在 `mode === 'local'` 時將 `#swapBtn` 設為 `hidden`（或 `disabled`）。

2. **打通「猜棋殘局、Pie Rule 視覺區分、悔棋／前進接續」三大卡點**
   - **哪裡改**：`app.js`（`loadStudyItem`、`redoBtn`、`renderStatus`、`renderBoard`）。
   - **怎麼改**：
     - 進入 `category === 'puzzle'` 的題目時預設 `studyGuess = true`，讓玩家點開殘局就能直接點棋盤解題。
     - `redoBtn` 在 Solo AI 模式下對齊 `undoBtn`，前進至人類回合（或提供自動續走），避免卡在 AI 回合又沒有提示。
     - 在 `renderStatus` 與 `renderBoard` 區分兩個換手動作：`#pieSwapBtn` 改名為「`⇄ 派規則交換`」（開 `◎ 評估` 時把 `ev.swap` 的 `winRate%` 一起印在按鈕上）；`#swapBtn` 改名為「`⇅ 與 AI 換邊`」。

3. **80/20 減法瘦身頂欄與放大手機 11×11 棋格**
   - **哪裡改**：`index.html`、`.top-controls`、`#playBar`、`style.css` 與 `app.js`（`computeBoardGeometry`）。
   - **怎麼改**：
     - 把 `#language`（18 語系）與 `#evalSpeedSelect`（評估深度）收進 `#helpDialog` 的「偏好設定」區塊，頂欄只留 `Hex v002 by TaiOne`、`#levelSelect`、分享鈕與 `?`，手機版頂欄不再雙排擠壓。
     - 將 `computeBoardGeometry` 的 `padX / padY` 由 `40 / 38` 收斂為 `24 / 22`，並讓空 `#moveLog` 的手機 `min-height` 從 `60px` 降為 `40px`，在不改架構下把手機 11×11 棋格放大約 12–15%。

---

## 5. 💎 最值得保留、千萬別改壞的原亮點

- **純 JS 校準棋力與 `opponentLevel` 勝率換算（`ai.js`）**：L1–L6 嚴格單調遞增、L3–L6 零 1 手漏殺、L4–L6 確定性種子，加上 `applyOpponentWinRate` 的 ELO 對數勝率校準與絕不掩蓋必勝／必敗點的防呆邏輯，是整個專案最硬核的靈魂，千萬不可為了簡化而砍弱。
- **Role-Swap Pie Rule 與勝利金線棋盤工藝（`engine.js`、`app.js`、`style.css`）**：`swapped` 角色交換模型在 Undo/Redo 下完全不會錯位，搭配陶磁徑向漸層棋子、`.win-link` 金色貫穿連線與 `paper`／`sage` 雙主題同步 `theme-color`，視覺完成度非常高。
- **防爆儲存與逃生設計（`app.js`、`site.js`、`download.js`）**：`schemaVersion: 1` 的 `localStorage` 損毀自動復原、全域 `#errorBanner` 逃生出口，以及完全零上傳離線單檔支援，工程穩健性極佳。

---

## 6. 📋 給開發窗口的討論起手式（精準改版指令）

> 請依本次審閱優先處理三件事（不改動 AI 演算法與既有棋規）：
> 1. **修復 P2P 斷線／錯碼與孤兒控件**：在 `app.js` 的 `startPvp` 補接 `pvp.js` 的 `error`（`roomNotFound`/`roomTaken`/`networkError`）與 `connecting` 狀態並同步顯示到 `#statusText`（修正 `?room=` 直連無回饋）；依 `pvpRules.assist` 正確顯示 `#pvpOppAssistBar`；將 `#pvpRulesBtn` 改名為清楚的對局動作鈕；在 `mode === 'local'` 隱藏無作用的 `#swapBtn`。
> 2. **打通操作斷鏈**：區分 `#pieSwapBtn`（派規則交換，評估時顯示 Swap 勝率）與 `#swapBtn`（與 AI 換邊）；`puzzle` 類打譜題預設開啟 `studyGuess = true`；修正 `redoBtn` 在 AI 模式下的回合同步。
> 3. **80/20 首屏瘦身與手機棋格放大**：將 `#language` 與 `#evalSpeedSelect` 移入 `#helpDialog` 偏好設定區，將 `computeBoardGeometry` 的 `padX/padY` 縮減為 `24/22`，並壓縮空 `#moveLog` 佔位高度，最後重跑 `tests/audit.test.mjs`、`tests/mutation.test.mjs` 與 `tools/verify.mjs` 驗證。
