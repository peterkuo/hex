// Quality Gate 4: Isolated Targeted Mutation Testing (12 P0/P1 mutants, requires 100% KILLED).
// Run: node --test tests/mutation.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const src = readFileSync(new URL('../engine.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');

function loadMutant(mutatedSrc) {
  const sandbox = { module: { exports: {} }, exports: {} };
  runInNewContext(mutatedSrc, sandbox);
  return sandbox.module.exports;
}

// Comprehensive killer suite run against each isolated mutant
function runKillerSuite(E) {
  // 1. Verify all 6 neighbors of center cell (3,3) on 7x7
  const nbrs = Array.from(E.getNeighbors(7)[3 * 7 + 3]).sort((a, b) => a - b);
  const expected = [2 * 7 + 3, 2 * 7 + 4, 3 * 7 + 2, 3 * 7 + 4, 4 * 7 + 2, 4 * 7 + 3].sort((a, b) => a - b);
  assert.deepEqual(nbrs, expected);

  // 2. Red vertical connection must reach row size-1 (not size-2!)
  const sr = E.createState({ size: 7, pieRule: false });
  for (let r = 0; r < 6; r++) sr.board[r * 7 + 3] = E.RED;
  assert.equal(E.checkWinnerUF(sr.board, 7, E.RED), false);
  sr.board[6 * 7 + 3] = E.RED;
  assert.equal(E.checkWinnerUF(sr.board, 7, E.RED), true);
  assert.equal(E.checkWinnerUF(sr.board, 7, E.BLUE), false);

  // 3. Blue horizontal connection must reach col size-1 (not size-2!)
  const sb = E.createState({ size: 7, pieRule: false });
  for (let c = 0; c < 6; c++) sb.board[3 * 7 + c] = E.BLUE;
  assert.equal(E.checkWinnerUF(sb.board, 7, E.BLUE), false);
  sb.board[3 * 7 + 6] = E.BLUE;
  assert.equal(E.checkWinnerUF(sb.board, 7, E.BLUE), true);
  assert.equal(E.checkWinnerUF(sb.board, 7, E.RED), false);

  // 4. Pie Rule canSwap strictly on ply 1 only
  const sp = E.createState({ size: 7, pieRule: true });
  assert.equal(E.canSwap(sp), false);
  assert.ok(E.applyMove(sp, { idx: 24 }));
  assert.equal(sp.turn, E.BLUE);
  assert.equal(E.canSwap(sp), true);
  // Duplicate cell must be rejected
  assert.equal(E.applyMove(sp, { idx: 24 }), null);
  // Swap & undo
  assert.ok(E.applyMove(sp, { swap: true }));
  assert.equal(sp.swapped, true);
  assert.equal(E.canSwap(sp), false);
  assert.ok(E.undoMove(sp));
  assert.equal(sp.swapped, false);
  assert.equal(E.canSwap(sp), true);

  // 5. After ply 2 normal move, canSwap is false
  assert.ok(E.applyMove(sp, { idx: 25 }));
  assert.equal(sp.turn, E.RED);
  assert.equal(E.canSwap(sp), false);

  // 6. Terminal lock & undo clears over
  const st = E.createState({ size: 7, pieRule: false });
  for (let r = 0; r < 7; r++) {
    E.applyMove(st, { idx: r * 7 + 2 });
    if (!st.over) E.applyMove(st, { idx: r * 7 + 0 });
  }
  assert.equal(st.over, true);
  assert.equal(E.isLegalMove(st, { idx: 5 }), false);
  assert.ok(E.undoMove(st));
  assert.equal(st.over, false);
}

const MUTANTS = [
  ['M01_drop_NE_neighbor', '[-1, 1],', ''],
  ['M02_drop_SW_neighbor', '[1, -1],', ''],
  ['M03_red_bottom_off_by_one', 'if (r === size - 1) unite(idx, EDGE_B);', 'if (r === size - 2) unite(idx, EDGE_B);'],
  ['M04_blue_right_off_by_one', 'if (c === size - 1) unite(idx, EDGE_B);', 'if (c === size - 2) unite(idx, EDGE_B);'],
  ['M05_disable_pie_canSwap', 'st.moves.length === 1 && st.turn === BLUE;', 'false;'],
  ['M06_pie_canSwap_allow_ply2', 'st.moves.length === 1 && st.turn === BLUE;', 'st.moves.length <= 2;'],
  ['M07_forget_turn_switch', 'st.turn = opponent(player);', 'st.turn = player;'],
  ['M08_allow_occupied_cell', 'st.board[idx] === EMPTY;', 'true;'],
  ['M09_undo_keep_swapped', 'st.swapped = false;', 'st.swapped = true;'],
  ['M10_undo_keep_over', 'st.over = false;', '/* keep over */'],
  ['M11_isLegal_ignore_over', 'if (st.over || !move) return false;', 'if (!move) return false;'],
  ['M12_swap_red_blue_edges', 'if (player === RED) {', 'if (player === BLUE) {']
];

test('Gate 4: 12/12 isolated targeted P0/P1 mutants must be 100% KILLED', () => {
  // First verify baseline passes killer suite
  runKillerSuite(loadMutant(src));

  let killed = 0;
  for (const [id, target, replacement] of MUTANTS) {
    assert.ok(src.includes(target), `Mutant ${id} target not found in engine.js`);
    const mutated = src.replace(target, replacement);
    let survived = false;
    try {
      runKillerSuite(loadMutant(mutated));
      survived = true;
    } catch {
      killed++;
    }
    assert.equal(survived, false, `Mutant ${id} SURVIVED!`);
  }
  console.log(`Mutation Testing: ${killed}/${MUTANTS.length} KILLED (100%)`);
  assert.equal(killed, MUTANTS.length);
});
