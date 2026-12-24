'use strict';

// Hex AI Engine (MIT) — Pure JS MCTS + RAVE/AMAF + Virtual Bridge (2-Bridge) Defense + Two-Distance Potential.
// Deterministic for Lv.4-6 via seeded Mulberry32 PRNG and fixed node budgets.
const HexAI = (() => {
  const Eng = typeof HexEngine !== 'undefined' ? HexEngine : require('./engine.js');
  const { EMPTY, RED, BLUE, opponent, getNeighbors, getBridges, checkWinnerUF, canSwap, boardHash } = Eng;

  // Deterministic PRNG (Mulberry32)
  function createRng(seed) {
    let s = (seed >>> 0) || 1;
    return function next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Calibrated level profiles (L1..L6).
  // L1-L2: fast heuristic + controlled noise (beginner friendly, never pure random).
  // L3: 0% 1-move blunder + 2-bridge defense + light MCTS+RAVE.
  // L4-L6: deterministic MCTS+RAVE + save-bridge playouts + two-distance prior.
  const LEVEL_CONFIG = {
    1: { mode: 'heuristic', noise: 1.4, randomRate: 0.14, tactical: false, sims: 0, maxMs: 60 },
    2: { mode: 'heuristic', noise: 0.35, tactical: false, sims: 0, maxMs: 80 },
    3: { mode: 'mcts', noise: 0.05, tactical: true, sims: 110, saveBridge: false, edgeBridge: false, useRave: true, usePrior: false, maxMs: 140 },
    4: { mode: 'mcts', noise: 0.0, tactical: true, sims: 340, saveBridge: false, edgeBridge: false, useRave: true, usePrior: true, maxMs: 240 },
    5: { mode: 'mcts', noise: 0.0, tactical: true, sims: 1300, saveBridge: true, edgeBridge: false, useRave: true, usePrior: true, expandAt: 4, maxMs: 360 },
    6: { mode: 'mcts', noise: 0.0, tactical: true, sims: 7500, saveBridge: true, edgeBridge: true, useRave: true, usePrior: true, expandAt: 2, refineRoot: false, maxMs: 850 }
  };

  // Relative strength offset for opponentLevel win-rate calibration in Evaluate mode.
  const OPP_ELO_DELTA = {
    1: 420,
    2: 270,
    3: 150,
    4: 75,
    5: 30,
    6: 0
  };

  // Swap decision map: central / strong opening cells that Blue should swap on ply 1.
  // Returns true if cell (r, c) is strong enough for Red that Blue should invoke Pie Rule.
  function shouldSwapMove(size, idx) {
    const r = (idx / size) | 0;
    const c = idx - r * size;
    // Acute corners (0, size-1) and (size-1, 0) are moderately strong; obtuse corners (0,0) and (size-1,size-1) are very weak.
    // On Hex, any cell not on the outermost ring (r in 1..size-2 and c in 1..size-2) is strongly winning for Red.
    if (r >= 1 && r <= size - 2 && c >= 1 && c <= size - 2) return true;
    // Also swap strong edge cells near the acute corners (e.g. a10/a11/b11 on 11x11)
    if (size >= 9) {
      if ((r === 0 && c >= size - 3) || (r === size - 1 && c <= 2)) return true;
      if ((c === 0 && r >= size - 3) || (c === size - 1 && r <= 2)) return true;
    }
    return false;
  }

  // Balanced swap-fair first moves for Red when Pie Rule is active.
  function getFairOpening(size, rng) {
    // Classic fair Hex openings near the obtuse side edge (not too weak, not auto-swapped)
    const candidates = size === 11
      ? [
          [0, 2], [0, 3], [10, 8], [10, 7],
          [2, 0], [3, 0], [8, 10], [7, 10]
        ]
      : size === 9
        ? [[0, 2], [8, 6], [2, 0], [6, 8]]
        : [[0, 1], [6, 5], [1, 0], [5, 6]];
    const pick = candidates[Math.floor(rng() * candidates.length)];
    return pick[0] * size + pick[1];
  }

  // Fast 0-1 BFS / Dijkstra shortest distance to both edges, plus Two-Distance (2nd shortest) potential!
  // Returns { dist: Int16Array(n2), twoDist: Int16Array(n2), minSum: number, cellScore: Float32Array(n2) }
  const INF = 10000;
  function computeTwoDistance(board, size, player) {
    const n2 = size * size;
    const nbrs = getNeighbors(size);

    function fromEdge(isEndEdge) {
      const d1 = new Int16Array(n2).fill(INF);
      const d2 = new Int16Array(n2).fill(INF);
      // Simple bucket queue (distances are small integers 0..size*2)
      const maxBucket = size * 3 + 4;
      const buckets = Array.from({ length: maxBucket }, () => []);

      for (let i = 0; i < size; i++) {
        const idx = player === RED
          ? (isEndEdge ? (size - 1) * size + i : i)
          : (isEndEdge ? i * size + (size - 1) : i * size);
        if (board[idx] === player) {
          d1[idx] = 0;
          d2[idx] = 0;
          buckets[0].push(idx);
        } else if (board[idx] === EMPTY) {
          d1[idx] = 1;
          d2[idx] = 1;
          buckets[1].push(idx);
        }
      }

      const settled = new Uint8Array(n2);
      for (let dist = 0; dist < maxBucket; dist++) {
        const q = buckets[dist];
        let qi = 0;
        while (qi < q.length) {
          const u = q[qi++];
          if (settled[u]) continue;
          const du = board[u] === player ? d1[u] : d2[u];
          if (du > dist) continue;
          settled[u] = 1;

          const ns = nbrs[u];
          for (let k = 0; k < ns.length; k++) {
            const v = ns[k];
            if (settled[v]) continue;
            const bv = board[v];
            if (bv === opponent(player)) continue;
            const cand = dist + (bv === player ? 0 : 1);
            if (bv === player) {
              if (cand < d1[v]) {
                d1[v] = cand;
                d2[v] = cand;
                if (cand < maxBucket) buckets[cand].push(v);
              }
            } else {
              // Empty cell: two-distance requires 2 distinct neighbors to confirm virtual connection!
              if (cand < d1[v]) {
                d2[v] = d1[v];
                d1[v] = cand;
                if (d2[v] < maxBucket) buckets[d2[v]].push(v);
              } else if (cand < d2[v]) {
                d2[v] = cand;
                if (cand < maxBucket) buckets[cand].push(v);
              }
            }
          }
        }
      }
      return { d1, d2 };
    }

    const a = fromEdge(false);
    const b = fromEdge(true);
    let minTwo = INF;
    let minOne = INF;
    const pot = new Float32Array(n2);
    for (let i = 0; i < n2; i++) {
      if (board[i] === EMPTY) {
        // Effective two-distance through cell i (subtract 1 because cell i is counted in both directions)
        const s2 = Math.min(INF, a.d2[i] + b.d2[i] - 1);
        const s1 = Math.min(INF, a.d1[i] + b.d1[i] - 1);
        const val = s2 * 0.65 + s1 * 0.35;
        pot[i] = val;
        if (s2 < minTwo) minTwo = s2;
        if (s1 < minOne) minOne = s1;
      } else {
        pot[i] = INF;
      }
    }
    return { pot, minTwo, minOne };
  }

  // Evaluate position from `player`'s perspective: positive = player advantage.
  function evaluateBoardPotential(board, size, player) {
    const opp = opponent(player);
    const my = computeTwoDistance(board, size, player);
    const op = computeTwoDistance(board, size, opp);
    const myScore = my.minTwo * 0.65 + my.minOne * 0.35;
    const opScore = op.minTwo * 0.65 + op.minOne * 0.35;
    return {
      diff: opScore - myScore,
      my,
      op
    };
  }

  // Fast 1-move win & 1-move must-block finder.
  function findImmediateTactics(board, size, player) {
    const opp = opponent(player);
    const n2 = size * size;
    const winMoves = [];
    const blockMoves = [];

    // First check if any empty cell wins immediately for player
    for (let i = 0; i < n2; i++) {
      if (board[i] !== EMPTY) continue;
      board[i] = player;
      if (checkWinnerUF(board, size, player)) winMoves.push(i);
      board[i] = EMPTY;
    }
    if (winMoves.length > 0) return { winMoves, blockMoves };

    // Next check if opponent has any 1-move win
    for (let i = 0; i < n2; i++) {
      if (board[i] !== EMPTY) continue;
      board[i] = opp;
      if (checkWinnerUF(board, size, opp)) blockMoves.push(i);
      board[i] = EMPTY;
    }
    return { winMoves, blockMoves };
  }

  // Detect 2-bridge saves in response to the opponent's last move (local tactical reply).
  function findBridgeSaves(board, size, player, lastMoveIdx) {
    if (lastMoveIdx < 0 || lastMoveIdx >= size * size) return [];
    const nbrs = getNeighbors(size);
    const bridges = getBridges(size);
    const saves = [];
    const seen = new Uint8Array(size * size);
    const adj = nbrs[lastMoveIdx];

    // Check stone-to-stone 2-bridges intruded by lastMoveIdx
    for (let k = 0; k < adj.length; k++) {
      const s = adj[k];
      if (board[s] !== player) continue;
      const bs = bridges[s];
      for (let b = 0; b < bs.length; b++) {
        const br = bs[b];
        if (board[br.target] !== player) continue;
        if (br.c1 === lastMoveIdx && board[br.c2] === EMPTY && !seen[br.c2]) {
          seen[br.c2] = 1;
          saves.push(br.c2);
        } else if (br.c2 === lastMoveIdx && board[br.c1] === EMPTY && !seen[br.c1]) {
          seen[br.c1] = 1;
          saves.push(br.c1);
        }
      }
    }

    // Check edge 2-bridges (stone at distance 1 from own edge with 2 carriers on the edge)
    const r = (lastMoveIdx / size) | 0;
    const c = lastMoveIdx - r * size;
    if (player === RED) {
      if (r === 0) {
        // Stone at (1, c) has edge carriers (0, c) and (0, c+1); stone at (1, c-1) has (0, c-1) and (0, c)
        if (c + 1 < size && board[size + c] === RED && board[c + 1] === EMPTY && !seen[c + 1]) {
          seen[c + 1] = 1; saves.push(c + 1);
        }
        if (c - 1 >= 0 && board[size + c - 1] === RED && board[c - 1] === EMPTY && !seen[c - 1]) {
          seen[c - 1] = 1; saves.push(c - 1);
        }
      } else if (r === size - 1) {
        const base = (size - 1) * size;
        const up = (size - 2) * size;
        if (c + 1 < size && board[up + c + 1] === RED && board[base + c + 1] === EMPTY && !seen[base + c + 1]) {
          seen[base + c + 1] = 1; saves.push(base + c + 1);
        }
        if (c - 1 >= 0 && board[up + c] === RED && board[base + c - 1] === EMPTY && !seen[base + c - 1]) {
          seen[base + c - 1] = 1; saves.push(base + c - 1);
        }
      }
    } else {
      if (c === 0) {
        if (r + 1 < size && board[r * size + 1] === BLUE && board[(r + 1) * size] === EMPTY && !seen[(r + 1) * size]) {
          seen[(r + 1) * size] = 1; saves.push((r + 1) * size);
        }
        if (r - 1 >= 0 && board[(r - 1) * size + 1] === BLUE && board[(r - 1) * size] === EMPTY && !seen[(r - 1) * size]) {
          seen[(r - 1) * size] = 1; saves.push((r - 1) * size);
        }
      } else if (c === size - 1) {
        if (r + 1 < size && board[(r + 1) * size + size - 2] === BLUE && board[(r + 1) * size + size - 1] === EMPTY && !seen[(r + 1) * size + size - 1]) {
          seen[(r + 1) * size + size - 1] = 1; saves.push((r + 1) * size + size - 1);
        }
        if (r - 1 >= 0 && board[r * size + size - 2] === BLUE && board[(r - 1) * size + size - 1] === EMPTY && !seen[(r - 1) * size + size - 1]) {
          seen[(r - 1) * size + size - 1] = 1; saves.push((r - 1) * size + size - 1);
        }
      }
    }
    return saves;
  }

  // Score all empty cells using Two-Distance combined attack+defense + center bias + bridge saves.
  function scoreEmptyCells(board, size, player, lastMoveIdx) {
    const n2 = size * size;
    const ev = evaluateBoardPotential(board, size, player);
    const saves = findBridgeSaves(board, size, player, lastMoveIdx);
    const saveSet = new Uint8Array(n2);
    for (let i = 0; i < saves.length; i++) saveSet[saves[i]] = 1;

    const scores = new Float32Array(n2).fill(-1e9);
    const mid = (size - 1) * 0.5;
    let bestPot = INF;
    for (let i = 0; i < n2; i++) {
      if (board[i] !== EMPTY) continue;
      const combined = ev.my.pot[i] + ev.op.pot[i];
      if (combined < bestPot) bestPot = combined;
    }

    for (let i = 0; i < n2; i++) {
      if (board[i] !== EMPTY) continue;
      const r = (i / size) | 0;
      const c = i - r * size;
      const combined = ev.my.pot[i] + ev.op.pot[i];
      const distCenter = Math.abs(r - mid) + Math.abs(c - mid);
      // Lower two-distance sum is better
      let s = (bestPot - combined) * 1.4 - distCenter * 0.04;
      if (saveSet[i]) s += 2.2;
      scores[i] = s;
    }
    return { scores, diff: ev.diff, saves };
  }

  // Fast full-board save-bridge playout (Hex has no draws, so we fill the board and check Union-Find ONCE!).
  function runPlayout(board, size, startTurn, lastIdx, rng, emptyList, emptyCount, redPlayed, bluePlayed, saveBridge = true, edgeBridge = false) {
    const n2 = size * size;
    const sim = new Uint8Array(board);
    const avail = new Int16Array(emptyCount);
    const posInAvail = new Int16Array(n2).fill(-1);
    for (let i = 0; i < emptyCount; i++) {
      const cell = emptyList[i];
      avail[i] = cell;
      posInAvail[cell] = i;
    }

    let rem = emptyCount;
    let turn = startTurn;
    let prev = lastIdx;
    const nbrs = getNeighbors(size);
    const bridges = getBridges(size);

    function removeAvail(cell) {
      const p = posInAvail[cell];
      if (p < 0) return;
      rem--;
      const last = avail[rem];
      avail[p] = last;
      posInAvail[last] = p;
      posInAvail[cell] = -1;
    }

    while (rem > 0) {
      let chosen = -1;
      // Save-bridge response to prev move (fast local check)
      if (saveBridge && prev >= 0) {
        const adj = nbrs[prev];
        for (let k = 0; k < adj.length; k++) {
          const s = adj[k];
          if (sim[s] !== turn) continue;
          const bs = bridges[s];
          for (let b = 0; b < bs.length; b++) {
            const br = bs[b];
            if (sim[br.target] !== turn) continue;
            if (br.c1 === prev && sim[br.c2] === EMPTY) { chosen = br.c2; break; }
            if (br.c2 === prev && sim[br.c1] === EMPTY) { chosen = br.c1; break; }
          }
          if (chosen >= 0) break;
        }
        // Edge-template 2-bridge save in playout (for L6 Grandmaster/Master accuracy)
        if (chosen < 0 && edgeBridge) {
          const r = (prev / size) | 0;
          const c = prev - r * size;
          if (turn === RED) {
            if (r === 0) {
              if (c + 1 < size && sim[size + c] === RED && sim[c + 1] === EMPTY) chosen = c + 1;
              else if (c - 1 >= 0 && sim[size + c - 1] === RED && sim[c - 1] === EMPTY) chosen = c - 1;
            } else if (r === size - 1) {
              const base = (size - 1) * size, up = (size - 2) * size;
              if (c + 1 < size && sim[up + c + 1] === RED && sim[base + c + 1] === EMPTY) chosen = base + c + 1;
              else if (c - 1 >= 0 && sim[up + c] === RED && sim[base + c - 1] === EMPTY) chosen = base + c - 1;
            }
          } else {
            if (c === 0) {
              if (r + 1 < size && sim[r * size + 1] === BLUE && sim[(r + 1) * size] === EMPTY) chosen = (r + 1) * size;
              else if (r - 1 >= 0 && sim[(r - 1) * size + 1] === BLUE && sim[(r - 1) * size] === EMPTY) chosen = (r - 1) * size;
            } else if (c === size - 1) {
              if (r + 1 < size && sim[(r + 1) * size + size - 2] === BLUE && sim[(r + 1) * size + size - 1] === EMPTY) chosen = (r + 1) * size + size - 1;
              else if (r - 1 >= 0 && sim[r * size + size - 2] === BLUE && sim[(r - 1) * size + size - 1] === EMPTY) chosen = (r - 1) * size + size - 1;
            }
          }
        }
      }
      if (chosen < 0) {
        const pick = (rng() * rem) | 0;
        chosen = avail[pick];
      }
      sim[chosen] = turn;
      removeAvail(chosen);
      if (turn === RED) redPlayed[chosen] = 1;
      else bluePlayed[chosen] = 1;
      prev = chosen;
      turn = turn === RED ? BLUE : RED;
    }
    return checkWinnerUF(sim, size, RED) ? RED : BLUE;
  }

  // MCTS + RAVE/AMAF + Progressive Bias (Two-Distance prior or optional external NN prior).
  function runMCTS(st, opts = {}) {
    const size = st.size;
    const n2 = size * size;
    const rootPlayer = st.turn;
    const lastRec = st.moves.length > 0 ? st.moves[st.moves.length - 1] : null;
    const lastIdx = lastRec && !lastRec.swap ? lastRec.idx : -1;

    const maxSims = opts.sims || 1200;
    const maxMs = opts.maxMs || 400;
    const seed = opts.seed !== undefined ? opts.seed : boardHash(st.board, size, rootPlayer, st.swapped);
    const rng = createRng(seed);

    const { scores: heurScores } = scoreEmptyCells(st.board, size, rootPlayer, lastIdx);
    const extPrior = opts.priorProbs || null; // optional Float32Array(n2) in [0, 1] from NN

    // Build root children
    const empties = [];
    for (let i = 0; i < n2; i++) {
      if (st.board[i] === EMPTY) empties.push(i);
    }
    if (empties.length === 0) return { bestIdx: -1, moves: [] };

    // Convert scores into normalized prior weights for progressive bias / PUCT
    const usePrior = opts.usePrior !== false;
    const priors = new Float32Array(n2);
    if (extPrior) {
      let sum = 0;
      for (let i = 0; i < empties.length; i++) {
        const c = empties[i];
        const p = Math.max(1e-4, extPrior[c]);
        priors[c] = p;
        sum += p;
      }
      for (let i = 0; i < empties.length; i++) priors[empties[i]] /= (sum || 1);
    } else if (!usePrior) {
      const u = 1 / Math.max(1, empties.length);
      for (let i = 0; i < empties.length; i++) priors[empties[i]] = u;
    } else {
      let maxS = -1e9;
      for (let i = 0; i < empties.length; i++) {
        if (heurScores[empties[i]] > maxS) maxS = heurScores[empties[i]];
      }
      let sum = 0;
      for (let i = 0; i < empties.length; i++) {
        const c = empties[i];
        const p = Math.exp((heurScores[c] - maxS) * 0.75);
        priors[c] = p;
        sum += p;
      }
      for (let i = 0; i < empties.length; i++) priors[empties[i]] /= (sum || 1);
    }

    function createNode(moveIdx, playerJustMoved, parent, prior) {
      return {
        move: moveIdx,
        player: playerJustMoved, // player who made `move` to reach this node
        parent,
        prior,
        visits: 0,
        wins: 0,
        raveVisits: 0,
        raveWins: 0,
        children: null,
        childMap: null
      };
    }

    const root = createNode(lastIdx, opponent(rootPlayer), null, 1);

    function expand(node, board, availList, availCount, turnToMove) {
      const children = new Array(availCount);
      const childMap = new Map();
      const useRootPrior = node === root;
      const unif = 1 / Math.max(1, availCount);
      for (let i = 0; i < availCount; i++) {
        const m = availList[i];
        const pr = useRootPrior ? priors[m] : unif;
        const ch = createNode(m, turnToMove, node, pr);
        children[i] = ch;
        childMap.set(m, ch);
      }
      node.children = children;
      node.childMap = childMap;
    }

    const useSaveBridge = opts.saveBridge !== false;
    const useEdgeBridge = !!opts.edgeBridge;
    const useRave = opts.useRave !== false;
    const raveBias = 0.0005; // MoHex-style RAVE equivalence parameter
    const cPuct = extPrior ? 1.25 : 0.18;
    const progBiasWeight = extPrior ? 1.5 : 0.45;

    function selectChild(node) {
      const children = node.children;
      const logN = Math.log(node.visits + 1);
      const sqrtN = Math.sqrt(node.visits + 1);
      let best = children[0];
      let bestVal = -1e9;
      for (let i = 0; i < children.length; i++) {
        const ch = children[i];
        const n = ch.visits;
        const rn = useRave ? ch.raveVisits : 0;
        const q = n > 0 ? ch.wins / n : 0.5;
        const rq = rn > 0 ? ch.raveWins / rn : 0.5;
        const beta = rn > 0 ? rn / (n + rn + 4 * n * rn * raveBias) : 0;
        const blended = (1 - beta) * q + beta * rq;
        const explore = extPrior
          ? cPuct * ch.prior * sqrtN / (1 + n)
          : cPuct * Math.sqrt(logN / (n + 1)) + (progBiasWeight * ch.prior) / (n + 1);
        const val = blended + explore;
        if (val > bestVal) {
          bestVal = val;
          best = ch;
        }
      }
      return best;
    }

    const workBoard = new Uint8Array(n2);
    const workAvail = new Int16Array(n2);
    const redPlayed = new Uint8Array(n2);
    const bluePlayed = new Uint8Array(n2);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const checkInterval = 64;

    // Expand root immediately
    for (let i = 0; i < empties.length; i++) workAvail[i] = empties[i];
    expand(root, st.board, workAvail, empties.length, rootPlayer);

    for (let sim = 0; sim < maxSims; sim++) {
      if ((sim & (checkInterval - 1)) === 0 && sim > 0 && !opts.fixedNodes) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - t0 >= maxMs) break;
      }

      workBoard.set(st.board);
      let availCount = empties.length;
      for (let i = 0; i < availCount; i++) workAvail[i] = empties[i];
      redPlayed.fill(0);
      bluePlayed.fill(0);

      let node = root;
      let turn = rootPlayer;
      let prev = lastIdx;
      const path = [root];

      // 1. Selection
      while (node.children && node.children.length > 0) {
        const ch = selectChild(node);
        const mv = ch.move;
        workBoard[mv] = turn;
        if (turn === RED) redPlayed[mv] = 1;
        else bluePlayed[mv] = 1;
        // Remove mv from workAvail
        for (let i = 0; i < availCount; i++) {
          if (workAvail[i] === mv) {
            workAvail[i] = workAvail[--availCount];
            break;
          }
        }
        prev = mv;
        turn = turn === RED ? BLUE : RED;
        node = ch;
        path.push(node);

        // Expand once visited enough
        const expandAt = opts.expandAt || 4;
        if (!node.children && node.visits >= expandAt && availCount > 0) {
          expand(node, workBoard, workAvail, availCount, turn);
          break;
        }
      }

      // 2. Playout
      const winner = runPlayout(workBoard, size, turn, prev, rng, workAvail, availCount, redPlayed, bluePlayed, useSaveBridge, useEdgeBridge);

      // 3. Backpropagation + RAVE
      for (let p = path.length - 1; p >= 0; p--) {
        const cur = path[p];
        cur.visits++;
        if (cur.player === winner) cur.wins++;
        if (cur.children) {
          const nextToMove = opponent(cur.player);
          const played = nextToMove === RED ? redPlayed : bluePlayed;
          const won = nextToMove === winner ? 1 : 0;
          const chs = cur.children;
          for (let i = 0; i < chs.length; i++) {
            const ch = chs[i];
            if (played[ch.move]) {
              ch.raveVisits++;
              ch.raveWins += won;
            }
          }
        }
      }
    }

    // Collect root move stats
    const moves = root.children.map(ch => {
      const wr = ch.visits > 0 ? ch.wins / ch.visits : (ch.raveVisits > 0 ? ch.raveWins / ch.raveVisits : 0.5);
      // Score blends visit count & win rate for robust move selection
      const score = ch.visits > 0 ? wr + Math.min(0.12, ch.visits / Math.max(1, root.visits) * 0.35) : wr * 0.5;
      return {
        idx: ch.move,
        visits: ch.visits,
        winProb: wr,
        prior: ch.prior,
        score
      };
    });
    moves.sort((a, b) => (b.visits - a.visits) || (b.winProb - a.winProb) || (a.idx - b.idx));
    return { bestIdx: moves[0].idx, moves, totalSims: root.visits };
  }

  function applyOpponentWinRate(prob, oppLevel) {
    const lv = Math.max(1, Math.min(6, Number(oppLevel) || 6));
    const delta = OPP_ELO_DELTA[lv] || 0;
    if (delta === 0) return prob;
    // Never mask forced win (>=0.985) or forced loss (<=0.04)
    if (prob >= 0.985 || prob <= 0.04) return prob;
    const clamped = Math.max(0.01, Math.min(0.99, prob));
    const logit = Math.log(clamped / (1 - clamped));
    const shift = (delta / 400) * Math.LN10;
    return 1 / (1 + Math.exp(-(logit + shift)));
  }

  function chooseMove(st, level = 3, opts = {}) {
    if (st.over) return null;
    const lv = Math.max(1, Math.min(6, Number(level) || 3));
    const cfg = LEVEL_CONFIG[lv] || LEVEL_CONFIG[3];
    const size = st.size;
    const player = st.turn;
    const lastRec = st.moves.length > 0 ? st.moves[st.moves.length - 1] : null;
    const lastIdx = lastRec && !lastRec.swap ? lastRec.idx : -1;

    // Seed: deterministic for L4-6; varied for L1-3 unless caller passes explicit seed
    const seed = opts.seed !== undefined
      ? opts.seed
      : (lv >= 4
        ? (boardHash(st.board, size, player, st.swapped) ^ (lv * 2654435761)) >>> 0
        : ((Math.random() * 0xffffffff) >>> 0));
    const rng = createRng(seed);

    // 1. Pie Rule handling on ply 1
    if (canSwap(st)) {
      const firstIdx = st.moves[0].idx;
      if (lv >= 3 && shouldSwapMove(size, firstIdx)) {
        return { swap: true, idx: -1 };
      }
      if (lv === 2 && shouldSwapMove(size, firstIdx) && rng() < 0.6) {
        return { swap: true, idx: -1 };
      }
    }

    // 2. Empty board opening (ply 0)
    if (st.moves.length === 0 && !st.fromSetup) {
      if (st.pieRule && lv >= 4) {
        return { idx: getFairOpening(size, rng), swap: false };
      }
      // Without pie rule (or lower levels), play near center
      const mid = (size >> 1) * size + (size >> 1);
      if (lv >= 3) return { idx: mid, swap: false };
      const offsets = [-size, -1, 0, 1, size];
      const pick = mid + offsets[Math.floor(rng() * offsets.length)];
      return { idx: Math.max(0, Math.min(size * size - 1, pick)), swap: false };
    }

    // 3. Tactical 1-move win / 1-move block (mandatory for L3-6)
    if (cfg.tactical) {
      const tac = findImmediateTactics(st.board, size, player);
      if (tac.winMoves.length > 0) return { idx: tac.winMoves[0], swap: false };
      if (tac.blockMoves.length === 1) return { idx: tac.blockMoves[0], swap: false };
      if (tac.blockMoves.length > 1) {
        // Opponent has multiple 1-move wins; block the one with best potential
        const { scores } = scoreEmptyCells(st.board, size, player, lastIdx);
        tac.blockMoves.sort((a, b) => scores[b] - scores[a]);
        return { idx: tac.blockMoves[0], swap: false };
      }
    } else {
      // L1-L2 still take immediate wins with high probability (L2: 85%, L1: 55%)
      const tac = findImmediateTactics(st.board, size, player);
      if (tac.winMoves.length > 0 && rng() < (lv === 2 ? 0.85 : 0.55)) {
        return { idx: tac.winMoves[0], swap: false };
      }
      if (tac.blockMoves.length > 0 && rng() < (lv === 2 ? 0.65 : 0.3)) {
        return { idx: tac.blockMoves[0], swap: false };
      }
    }

    // 4. Heuristic levels (L1-L2)
    if (cfg.mode === 'heuristic') {
      if (cfg.randomRate && rng() < cfg.randomRate) {
        const empties = [];
        for (let i = 0; i < size * size; i++) if (st.board[i] === EMPTY) empties.push(i);
        return { idx: empties[Math.floor(rng() * empties.length)], swap: false };
      }
      const { scores } = scoreEmptyCells(st.board, size, player, lastIdx);
      let bestIdx = -1;
      let bestVal = -1e9;
      for (let i = 0; i < size * size; i++) {
        if (st.board[i] !== EMPTY) continue;
        // Box-Muller / triangular noise
        const n = (rng() + rng() - 1) * cfg.noise;
        const v = scores[i] + n;
        if (v > bestVal) {
          bestVal = v;
          bestIdx = i;
        }
      }
      return { idx: bestIdx, swap: false };
    }

    // 5. MCTS + RAVE levels (L3-L6)
    const mctsRes = runMCTS(st, {
      sims: opts.sims || cfg.sims,
      maxMs: opts.maxMs || cfg.maxMs,
      saveBridge: cfg.saveBridge !== false,
      edgeBridge: !!cfg.edgeBridge,
      useRave: cfg.useRave !== false,
      usePrior: cfg.usePrior !== false,
      expandAt: cfg.expandAt || 4,
      fixedNodes: lv >= 4, // strict determinism for L4-6
      seed,
      priorProbs: opts.priorProbs || null
    });

    // L6 root refinement: blend MCTS win-rate with 1-ply post-move Two-Distance potential on top 5 candidates
    if (cfg.refineRoot && mctsRes.moves.length > 1) {
      const topK = mctsRes.moves.slice(0, 5);
      let bestIdx = topK[0].idx;
      let bestComb = -1e9;
      for (const cand of topK) {
        st.board[cand.idx] = player;
        const ev = evaluateBoardPotential(st.board, size, player);
        st.board[cand.idx] = EMPTY;
        // Convert two-distance diff into [0,1] bonus
        const potSig = 1 / (1 + Math.exp(-ev.diff * 0.55));
        const comb = cand.winProb * 0.85 + potSig * 0.15;
        if (comb > bestComb) {
          bestComb = comb;
          bestIdx = cand.idx;
        }
      }
      return { idx: bestIdx, swap: false };
    }

    if (lv === 3 && cfg.noise > 0 && mctsRes.moves.length > 1) {
      // L3 tiny controlled variety among top 2 close moves
      const top = mctsRes.moves[0];
      const second = mctsRes.moves[1];
      if (second && (top.winProb - second.winProb) < 0.04 && rng() < 0.18) {
        return { idx: second.idx, swap: false };
      }
    }
    return { idx: mctsRes.bestIdx, swap: false };
  }

  // Evaluate candidate moves for "◎ Evaluate" overlay.
  function evaluateMoves(st, level = 6, opts = {}) {
    if (st.over) return [];
    const size = st.size;
    const player = st.turn;
    const oppLevel = opts.opponentLevel !== undefined ? opts.opponentLevel : 6;
    const lastRec = st.moves.length > 0 ? st.moves[st.moves.length - 1] : null;
    const lastIdx = lastRec && !lastRec.swap ? lastRec.idx : -1;

    // Immediate tactical check first
    const tac = findImmediateTactics(st.board, size, player);
    if (tac.winMoves.length > 0) {
      return tac.winMoves.slice(0, 5).map(idx => ({
        idx,
        swap: false,
        winRate: 100,
        rawWinProb: 1.0,
        tag: 'win'
      }));
    }

    const sims = opts.sims || (opts.profile === 'ultra' ? 4800 : opts.profile === 'fast' ? 900 : 2200);
    const maxMs = opts.maxMs || (opts.profile === 'ultra' ? 1600 : opts.profile === 'fast' ? 250 : 650);
    const seed = (boardHash(st.board, size, player, st.swapped) ^ 0x9e3779b9) >>> 0;

    const mcts = runMCTS(st, {
      sims,
      maxMs,
      fixedNodes: true,
      seed,
      priorProbs: opts.priorProbs || null
    });

    const results = [];
    // If Pie Rule Swap is legal, evaluate swap as well
    if (canSwap(st)) {
      const firstIdx = st.moves[0].idx;
      const swapGood = shouldSwapMove(size, firstIdx);
      const swapRaw = swapGood ? 0.68 : 0.34;
      results.push({
        idx: -1,
        swap: true,
        winRate: Math.round(applyOpponentWinRate(swapRaw, oppLevel) * 100),
        rawWinProb: swapRaw
      });
    }

    const mustBlockSet = new Set(tac.blockMoves);
    const top = mcts.moves.slice(0, 8);
    for (const m of top) {
      let rawP = m.winProb;
      // If there's a unique must-block and this move isn't it, cap win prob near 0 (never mask blunder!)
      if (mustBlockSet.size === 1 && !mustBlockSet.has(m.idx)) {
        rawP = Math.min(rawP, 0.02);
      }
      const adj = applyOpponentWinRate(rawP, oppLevel);
      results.push({
        idx: m.idx,
        swap: false,
        winRate: Math.round(Math.max(0, Math.min(100, adj * 100))),
        rawWinProb: rawP,
        visits: m.visits
      });
    }

    // Ensure must-block move appears at top if present
    if (mustBlockSet.size === 1) {
      const blk = tac.blockMoves[0];
      if (!results.some(r => !r.swap && r.idx === blk)) {
        const rawP = 0.45;
        results.unshift({
          idx: blk,
          swap: false,
          winRate: Math.round(applyOpponentWinRate(rawP, oppLevel) * 100),
          rawWinProb: rawP
        });
      }
    }

    results.sort((a, b) => (b.rawWinProb - a.rawWinProb) || ((b.visits || 0) - (a.visits || 0)));
    return results.slice(0, 6);
  }

  return {
    LEVEL_CONFIG,
    OPP_ELO_DELTA,
    shouldSwapMove,
    computeTwoDistance,
    evaluateBoardPotential,
    findImmediateTactics,
    findBridgeSaves,
    scoreEmptyCells,
    runMCTS,
    applyOpponentWinRate,
    chooseMove,
    evaluateMoves
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HexAI;
