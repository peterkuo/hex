// Headless L1-L6 difficulty calibration & verification script for Hex (MIT).
// Usage: node tools/calibrate-levels.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const Eng = require('../engine.js');
const AI = require('../ai.js');

function percentile(arr, p) {
  const s = arr.slice().sort((a, b) => a - b);
  if (!s.length) return 0;
  const idx = Math.min(s.length - 1, Math.floor((p / 100) * s.length));
  return s[idx];
}

// 15 balanced 1-ply swap-fair 7x7 openings (paired Red/Blue swaps eliminate first-mover bias)
const OPENINGS_7 = [
  ['a2'], ['g6'], ['b1'], ['f7'], ['a3'],
  ['g5'], ['c1'], ['e7'], ['b2'], ['f6'],
  ['a4'], ['g4'], ['d1'], ['d7'], ['c2']
];

function playMatch(hiLv, loLv, games = 30, size = 7) {
  let hiWins = 0;
  const timesHi = [];
  const timesLo = [];

  for (let g = 0; g < games; g++) {
    const st = Eng.createState({ size, pieRule: false });
    const op = OPENINGS_7[(g >> 1) % OPENINGS_7.length];
    for (const c of op) Eng.applyMove(st, { idx: Eng.coordToCell(c, size) });

    const hiSide = (g % 2 === 0) ? Eng.RED : Eng.BLUE;
    let moveNo = 0;
    while (!st.over) {
      const isHi = st.turn === hiSide;
      const lv = isHi ? hiLv : loLv;
      const seed = (g * 9973 + moveNo * 313 + lv * 7919) >>> 0;
      const t0 = performance.now();
      const mv = AI.chooseMove(st, lv, { seed });
      const dt = performance.now() - t0;
      if (isHi) timesHi.push(dt); else timesLo.push(dt);
      assert.ok(mv && Eng.applyMove(st, mv), `Illegal AI move at game ${g} move ${moveNo}`);
      moveNo++;
    }
    if (st.winner === hiSide) hiWins++;
  }
  return {
    hiWins,
    games,
    winRate: (hiWins / games) * 100,
    p95Hi: percentile(timesHi, 95),
    p95Lo: percentile(timesLo, 95)
  };
}

function testTacticalFloor() {
  // Build 12 positions: 6 one-move wins, 6 one-move must-blocks on 7x7 and 11x11
  const cases = [];
  // 7x7 one-move Red wins
  for (let col = 1; col <= 5; col++) {
    const st = Eng.createState({ size: 7, pieRule: false, turn: Eng.RED, fromSetup: true });
    const gapRow = (col % 5) + 1;
    for (let r = 0; r < 7; r++) {
      if (r !== gapRow) st.board[r * 7 + col] = Eng.RED;
    }
    cases.push({ name: `7x7 win c${col}r${gapRow}`, st, expected: gapRow * 7 + col });
  }
  // 11x11 one-move Blue must-blocks (Red to move must block Blue's single winning cell)
  for (let row = 2; row <= 7; row++) {
    const st = Eng.createState({ size: 11, pieRule: false, turn: Eng.RED, fromSetup: true });
    const gapCol = (row % 7) + 2;
    for (let c = 0; c < 11; c++) {
      if (c !== gapCol) st.board[row * 11 + c] = Eng.BLUE;
    }
    cases.push({ name: `11x11 block r${row}c${gapCol}`, st, expected: row * 11 + gapCol });
  }

  for (const lv of [3, 4, 5, 6]) {
    let misses = 0;
    for (const tc of cases) {
      const mv = AI.chooseMove(Eng.cloneState(tc.st), lv, { seed: 42 });
      if (!mv || mv.idx !== tc.expected) misses++;
    }
    console.log(`Tactical floor Lv.${lv}: ${cases.length - misses}/${cases.length} (blunder rate ${(misses / cases.length * 100).toFixed(1)}%)`);
    assert.equal(misses, 0, `Lv.${lv} missed ${misses} immediate win/block tactics!`);
  }
}

function testDeterminismAndLatency11() {
  const st = Eng.createState({ size: 11, pieRule: true });
  ['a3', 'f6', 'g5', 'e7', 'd8', 'h4'].forEach(c => Eng.applyMove(st, { idx: Eng.coordToCell(c, 11) }));

  for (const lv of [4, 5, 6]) {
    const picks = [];
    const times = [];
    for (let k = 0; k < 5; k++) {
      const t0 = performance.now();
      const mv = AI.chooseMove(Eng.cloneState(st), lv);
      times.push(performance.now() - t0);
      picks.push(mv.swap ? 'swap' : mv.idx);
    }
    const unique = new Set(picks);
    const p95 = percentile(times, 95);
    const limit = lv === 6 ? 1000 : 400;
    console.log(`Determinism & 11x11 Latency Lv.${lv}: picks=[${picks.join(',')}] P95=${p95.toFixed(1)}ms (limit ${limit}ms)`);
    assert.equal(unique.size, 1, `Lv.${lv} is non-deterministic!`);
    assert.ok(p95 <= limit, `Lv.${lv} P95 latency ${p95.toFixed(1)}ms exceeds ${limit}ms`);
  }
}

function testOpponentLevelEval() {
  const st = Eng.createState({ size: 11, pieRule: true });
  ['a3', 'f6', 'g5', 'e7'].forEach(c => Eng.applyMove(st, { idx: Eng.coordToCell(c, 11) }));
  const ev1 = AI.evaluateMoves(st, 6, { profile: 'fast', opponentLevel: 1 });
  const ev6 = AI.evaluateMoves(st, 6, { profile: 'fast', opponentLevel: 6 });
  console.log(`OpponentLevel Eval: top vs Lv.1 = ${ev1[0].winRate}%, top vs Lv.6 = ${ev6[0].winRate}%`);
  assert.ok(ev1[0].winRate > ev6[0].winRate, 'Expected higher winRate against Lv.1 than Lv.6');
}

console.log('=== Hex L1-L6 Calibration ===');
testTacticalFloor();
testDeterminismAndLatency11();
testOpponentLevelEval();

const pairs = [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5]];
let allPass = true;
for (const [hi, lo] of pairs) {
  const res = playMatch(hi, lo, 30, 7);
  const ok = res.winRate >= 65 && res.winRate <= 92;
  console.log(`Lv.${hi} vs Lv.${lo}: ${res.hiWins}/${res.games} (${res.winRate.toFixed(1)}%) [P95 hi=${res.p95Hi.toFixed(1)}ms] -> ${ok ? 'PASS' : 'OUT OF RANGE (65-92%)'}`);
  if (!ok) allPass = false;
}
assert.ok(allPass, 'One or more adjacent level win rates fell outside 65%-92%');
console.log('ALL CALIBRATION GATES PASSED!');
