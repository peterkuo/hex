# Hex

Play online: https://peterkuo.github.io/hex/

A calm, minimal, offline-capable **Hex** strategy board game (MIT License) with 7×7, 9×9, and 11×11 rhombus boards, the tournament **Pie Rule (Swap)**, a calibrated 6-level pure-JavaScript AI (**MCTS + RAVE/AMAF + 2-Bridge Virtual Connection defense + Two-Distance potential**), Study Classics & Puzzles, Endgame Setup, Save/Load text records, 2-player computer assist, and zero-server WebRTC P2P online rooms (4-digit code, QR scan, up to 8 spectators, and amicable Agreed Draw).

## Highlights
- **Board sizes**: 11×11 (default standard), 9×9, and 7×7.
- **Rules**: Red connects Top ↔ Bottom; Blue connects Left ↔ Right; Pie Rule Swap on move 2 (toggleable); Union-Find connectivity with highlighted winning path.
- **Calibrated 6-Level AI**: Strictly monotonic L1–L6 tiers, 0% 1-move win/block blunder rate (L3–L6), deterministic L4–L6, and `opponentLevel`-aware `◎ Evaluate`.
- **Offline & Portable**: Installable PWA (`sw.js`) and standalone single-file `offline.html` with 18 languages.
- **Privacy**: Local settings and ongoing games stay in browser `localStorage`; public visits record a single anonymous pageview via GoatCounter with no personal parameters.

## Development & Verification
```sh
node tools/preview.mjs 4184
node tools/offline.mjs
node --test tests/audit.test.mjs tests/mutation.test.mjs tools/verify.mjs
node tools/calibrate-levels.mjs
```

For an AlphaZero 18-layer CNN edition (GNU GPL-3.0-or-later), see [Hex Master](https://peterkuo.github.io/hex-master/).
