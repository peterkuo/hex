# Hex（六貫棋）品質驗收報告 (`AUDIT_REPORT.md`)

- **版本**：`v001`（MIT 授權）
- **驗收日期**：2026-12-25
- **對照基準**：`TWO-PLAYER-GAME-SPEC.md` 6 道品質驗收 ＋ `tools/calibrate-levels.mjs`

| 閘門 | 項目 | 結果 | 關鍵證據 |
| --- | --- | --- | --- |
| Gate 1 | 獨立 Reference Model 差分測試 | **PASS** | 2,000 局固定種子隨機對局（7×7 / 9×9 / 11×11 ＋ Pie Rule Swap），0 差異、0 自然和局 |
| Gate 2 | Property-Based 不變量與 180° 對稱性 | **PASS** | Undo/Redo 嚴格對稱、終局鎖定、180° 旋轉連通不變、盤面碼編解碼往返一致 |
| Gate 3 | AI 戰術與橋接回歸 | **PASS** | 2-Bridge 截斷補救、Pie Rule Swap 強弱開局準確率、名局題庫全步合法 |
| Gate 4 | 隔離環境定向 Mutation Testing | **PASS** | 12/12 P0/P1 突變體 **100% KILLED**（`tests/mutation.test.mjs`） |
| Gate 5 | P2P 故障注入與規則驗證 | **PASS** | 重複／越界／過期 Swap／空封包攔截，認輸／逾時／協議平局嚴格區分 |
| Gate 6 | `verify.mjs`（18 語系／離線檔）＋實機 E2E | **PASS** | `verify.mjs` 18/18 PASS；Edge 實機 `1280×800` 與 `390×844` 均 0 錯誤、0px 溢出、QR `<svg>` 166×166 可見、打譜／擺殘局／匯入／重整／評估全過 |
| 校準 | `tools/calibrate-levels.mjs` | **PASS** | L2vL1 80.0%、L3vL2 83.3%、L4vL3 90.0%、L5vL4 80.0%、L6vL5 90.0%；L3–L6 漏殺 0.0%；L4–L6 100% 確定性；11×11 P95：L4 15.0ms / L5 40.4ms / L6 250.6ms |
