// Quality Gates 1, 2, 3, 5 for Hex (MIT).
// Run: node --test tests/audit.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Eng = require('../engine.js');
const AI = require('../ai.js');
const Classics = require('../classics.js');
const PvP = require('../pvp.js');

// Deterministic PRNG for reproducible tests
function rng32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// GATE 1: Independent Reference Model Differential Testing (2,000 games)
// =========================================================================
function refCheckWinBFS(cells, size, player) {
  const dirs = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];
  const vis = new Set();
  const q = [];
  for (let i = 0; i < size; i++) {
    const r = player === 1 ? 0 : i;
    const c = player === 1 ? i : 0;
    const idx = r * size + c;
    if (cells[idx] === player) {
      vis.add(idx);
      q.push([r, c]);
    }
  }
  while (q.length) {
    const [r, c] = q.shift();
    if ((player === 1 && r === size - 1) || (player === 2 && c === size - 1)) return true;
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        const ni = nr * size + nc;
        if (cells[ni] === player && !vis.has(ni)) {
          vis.add(ni);
          q.push([nr, nc]);
        }
      }
    }
  }
  return false;
}

test('Gate 1: Independent Reference Model differential testing (2,000 random games across 7/9/11 + Pie Rule)', () => {
  const rand = rng32(20261225);
  const sizes = [7, 9, 11];
  let totalGames = 0;
  let swapCount = 0;

  for (let g = 0; g < 2000; g++) {
    const size = sizes[g % sizes.length];
    const pie = g % 2 === 0;
    const st = Eng.createState({ size, pieRule: pie });
    const refBoard = new Array(size * size).fill(0);
    let refTurn = 1;
    let refSwapped = false;
    let refMoves = 0;

    while (!st.over) {
      const empties = [];
      for (let i = 0; i < size * size; i++) if (refBoard[i] === 0) empties.push(i);
      const refCanSwap = pie && !refSwapped && refMoves === 1 && refTurn === 2;
      assert.equal(Eng.canSwap(st), refCanSwap, `canSwap mismatch at game ${g}`);

      if (refCanSwap && rand() < 0.35) {
        assert.ok(Eng.applyMove(st, { swap: true }));
        refSwapped = true;
        refMoves++;
        swapCount++;
        // Turn remains Blue (2)
        assert.equal(st.turn, 2);
      } else {
        const pick = empties[Math.floor(rand() * empties.length)];
        assert.ok(Eng.applyMove(st, { idx: pick }));
        refBoard[pick] = refTurn;
        refMoves++;
        const refRedWin = refCheckWinBFS(refBoard, size, 1);
        const refBlueWin = refCheckWinBFS(refBoard, size, 2);
        assert.ok(!(refRedWin && refBlueWin), 'Topological impossibility: both players connected');
        if (refRedWin || refBlueWin) {
          assert.equal(st.over, true);
          assert.equal(st.winner, refRedWin ? 1 : 2);
          assert.ok(st.winningPath.length >= size, 'Winning path too short');
        } else {
          assert.equal(st.over, false);
          refTurn = refTurn === 1 ? 2 : 1;
          assert.equal(st.turn, refTurn);
        }
      }
    }
    // Hex theorem: every completed random game must have a unique winner (no draws)
    assert.ok(st.winner === 1 || st.winner === 2);
    totalGames++;
  }
  assert.equal(totalGames, 2000);
  assert.ok(swapCount > 200, 'Pie rule swap must be exercised thoroughly');
});

// =========================================================================
// GATE 2: Property-Based Invariants & 180-Degree Symmetry
// =========================================================================
test('Gate 2: Undo/Redo strict symmetry, terminal lock, 180-deg symmetry & encode/decode round-trip', () => {
  const rand = rng32(998877);
  for (let g = 0; g < 60; g++) {
    const size = [7, 9, 11][g % 3];
    const st = Eng.createState({ size, pieRule: true });
    const snapshots = [Eng.encodePosition(st)];
    const movesPlayed = [];

    for (let ply = 0; ply < 25 && !st.over; ply++) {
      const legal = Eng.legalMoves(st);
      const mv = legal[Math.floor(rand() * legal.length)];
      assert.ok(Eng.applyMove(st, mv));
      movesPlayed.push(mv);
      snapshots.push(Eng.encodePosition(st));
    }

    // Round-trip encode/decode
    const decoded = Eng.decodePosition(Eng.encodePosition(st));
    assert.ok(decoded);
    assert.deepEqual(Array.from(decoded.board), Array.from(st.board));
    assert.equal(decoded.turn, st.turn);
    assert.equal(decoded.swapped, st.swapped);

    // 180-deg rotational invariance of connectivity
    const rot = Eng.rotateBoard180(st.board, size);
    assert.equal(Eng.checkWinnerUF(rot, size, Eng.RED), Eng.checkWinnerUF(st.board, size, Eng.RED));
    assert.equal(Eng.checkWinnerUF(rot, size, Eng.BLUE), Eng.checkWinnerUF(st.board, size, Eng.BLUE));

    // Full Undo back to empty board
    for (let ply = movesPlayed.length - 1; ply >= 0; ply--) {
      assert.ok(Eng.undoMove(st));
      assert.equal(Eng.encodePosition(st), snapshots[ply]);
    }
    assert.equal(Eng.countStones(st.board).empty, size * size);

    // Full Redo back to final position
    for (let ply = 0; ply < movesPlayed.length; ply++) {
      assert.ok(Eng.redoMove(st));
      assert.equal(Eng.encodePosition(st), snapshots[ply + 1]);
    }
  }

  // Terminal lock check (win, resign, agreed draw)
  const stWin = Eng.createState({ size: 7, pieRule: false });
  for (let r = 0; r < 7; r++) {
    Eng.applyMove(stWin, { idx: r * 7 + 3 });
    if (!stWin.over) Eng.applyMove(stWin, { idx: r * 7 + 0 });
  }
  assert.equal(stWin.over, true);
  assert.equal(Eng.legalMoves(stWin).length, 0);
  assert.equal(Eng.applyMove(stWin, { idx: 1 }), null);

  const stDraw = Eng.createState({ size: 7, pieRule: true });
  assert.ok(Eng.agreeDraw(stDraw));
  assert.equal(stDraw.over, true);
  assert.equal(stDraw.winner, 0);
  assert.equal(stDraw.endReason, 'draw');
  assert.equal(Eng.applyMove(stDraw, { idx: 0 }), null);
});

// =========================================================================
// GATE 3: AI Tactical, Bridge & Study Library Regression
// =========================================================================
test('Gate 3: 2-Bridge save, Pie Rule swap accuracy & Study Classics legality', () => {
  // 2-bridge save detection: Red has stones at (3,3) and (4,4) (sharing carriers (3,4) and (4,3))?
  // Wait: in Hex rhombus, (3,3) and (4,4) have delta (+1,+1), shared neighbors are (3,4) and (4,3)!
  const st = Eng.createState({ size: 9, pieRule: false });
  st.board[3 * 9 + 3] = Eng.RED;
  st.board[4 * 9 + 4] = Eng.RED;
  const intrude = 3 * 9 + 4;
  st.board[intrude] = Eng.BLUE;
  const saves = AI.findBridgeSaves(st.board, 9, Eng.RED, intrude);
  assert.ok(saves.includes(4 * 9 + 3), 'Failed to detect 2-bridge carrier save');

  // Pie Rule swap accuracy
  const stCenter = Eng.createState({ size: 11, pieRule: true });
  Eng.applyMove(stCenter, { idx: Eng.coordToCell('f6', 11) });
  assert.equal(AI.chooseMove(stCenter, 5).swap, true, 'AI should swap overpowered center f6');

  const stWeak = Eng.createState({ size: 11, pieRule: true });
  Eng.applyMove(stWeak, { idx: Eng.coordToCell('a1', 11) });
  assert.equal(AI.chooseMove(stWeak, 5).swap, false, 'AI should NOT swap weak obtuse corner a1');

  // Every single entry in Study Classics must replay legally
  const lib = Classics.getAll();
  assert.ok(lib.length >= 6);
  for (const item of lib) {
    const cur = item.setup
      ? Eng.decodePosition(item.setup)
      : Eng.createState({ size: item.size, pieRule: item.pieRule !== false });
    assert.ok(cur, `Invalid setup in ${item.id}`);
    for (const tok of item.moves) {
      const mv = tok.toLowerCase() === 'swap' ? { swap: true } : { idx: Eng.coordToCell(tok, cur.size) };
      assert.ok(Eng.applyMove(cur, mv), `Illegal move ${tok} in classic ${item.id}`);
    }
  }
});

// =========================================================================
// GATE 5: P2P Fault Injection & Protocol Validation
// =========================================================================
test('Gate 5: P2P rules normalization, illegal move rejection & agreed draw/resign distinction', () => {
  assert.deepEqual(PvP.normalizeRules(null), { undo: 'consent', assist: 'off', assistCap: 3 });
  assert.deepEqual(PvP.normalizeRules({ undo: 'none', assist: 'red', assistCap: 99 }), { undo: 'none', assist: 'red', assistCap: 6 });
  assert.equal(PvP.canUseAssist({ assist: 'red' }, Eng.RED), true);
  assert.equal(PvP.canUseAssist({ assist: 'red' }, Eng.BLUE), false);
  assert.equal(PvP.canUseAssist({ assist: 'blue' }, Eng.BLUE), true);
  assert.equal(PvP.canUseAssist({ assist: 'off' }, Eng.RED), false);
  assert.equal(PvP.sanitizeRoomCode('ab-12!34#99'), '123499');

  // Simulated P2P fault injection: duplicate move, out-of-bounds, stale swap, null packet
  const st = Eng.createState({ size: 11, pieRule: true });
  assert.ok(Eng.applyMove(st, { idx: 60 }));
  assert.equal(Eng.applyMove(st, { idx: 60 }), null, 'Duplicate move must be rejected');
  assert.equal(Eng.applyMove(st, { idx: 999 }), null, 'Out-of-bounds move must be rejected');
  assert.equal(Eng.applyMove(st, null), null, 'Null payload must be rejected');
  assert.ok(Eng.applyMove(st, { idx: 61 }));
  assert.equal(Eng.applyMove(st, { swap: true }), null, 'Stale Pie Rule swap on ply 2 must be rejected');

  // Disconnect / timeout / resign / agreed draw remain strictly distinct endReasons
  const s1 = Eng.createState({ size: 7 }); Eng.resign(s1, Eng.RED);
  const s2 = Eng.createState({ size: 7 }); Eng.timeoutLoss(s2, Eng.RED);
  const s3 = Eng.createState({ size: 7 }); Eng.agreeDraw(s3);
  assert.equal(s1.endReason, 'resign');
  assert.equal(s2.endReason, 'timeout');
  assert.equal(s3.endReason, 'draw');
  assert.equal(s3.winner, 0);
});
