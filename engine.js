'use strict';

// Hex Game Engine — pure deterministic rules for 7x7, 9x9, 11x11 rhombus boards.
// Red (1) connects Top (row 0) <-> Bottom (row size-1).
// Blue (2) connects Left (col 0) <-> Right (col size-1).
// Pie Rule (Swap): on ply 1 (after Red's first stone), Blue may choose { swap: true }
// to swap player roles (stone remains Red; turn stays Blue for the former Red player).
const HexEngine = (() => {
  const EMPTY = 0;
  const RED = 1;
  const BLUE = 2;
  const SIZES = [7, 9, 11];
  const DIRS = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];

  const neighborCache = new Map();
  const bridgeCache = new Map();

  function getNeighbors(size) {
    let table = neighborCache.get(size);
    if (table) return table;
    const n2 = size * size;
    table = new Array(n2);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const list = [];
        for (let d = 0; d < 6; d++) {
          const nr = r + DIRS[d][0];
          const nc = c + DIRS[d][1];
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            list.push(nr * size + nc);
          }
        }
        table[r * size + c] = Int16Array.from(list);
      }
    }
    neighborCache.set(size, table);
    return table;
  }

  // Precompute 2-bridge patterns: for each cell i, list of { target, c1, c2 }
  // where i and target are at hex knight's-move distance and share 2 common neighbors c1, c2.
  function getBridges(size) {
    let table = bridgeCache.get(size);
    if (table) return table;
    const n2 = size * size;
    const BDIRS = [
      [-1, 2, -1, 1, 0, 1],
      [1, 1, 0, 1, 1, 0],
      [2, -1, 1, 0, 1, -1],
      [1, -2, 1, -1, 0, -1],
      [-1, -1, 0, -1, -1, 0],
      [-2, 1, -1, 0, -1, 1]
    ];
    table = new Array(n2);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const list = [];
        for (let d = 0; d < 6; d++) {
          const [dr, dc, r1, c1, r2, c2] = BDIRS[d];
          const tr = r + dr, tc = c + dc;
          if (tr >= 0 && tr < size && tc >= 0 && tc < size) {
            list.push({
              target: tr * size + tc,
              c1: (r + r1) * size + (c + c1),
              c2: (r + r2) * size + (c + c2)
            });
          }
        }
        table[r * size + c] = list;
      }
    }
    bridgeCache.set(size, table);
    return table;
  }

  function opponent(player) {
    return player === RED ? BLUE : RED;
  }

  function cellToCoord(idx, size) {
    const r = Math.floor(idx / size);
    const c = idx % size;
    return String.fromCharCode(97 + c) + (r + 1);
  }

  function coordToCell(str, size) {
    if (typeof str !== 'string') return -1;
    const m = /^([a-zA-Z])(\d{1,2})$/.exec(str.trim());
    if (!m) return -1;
    const c = m[1].toLowerCase().charCodeAt(0) - 97;
    const r = parseInt(m[2], 10) - 1;
    if (c < 0 || c >= size || r < 0 || r >= size) return -1;
    return r * size + c;
  }

  function createState(options = {}) {
    const size = SIZES.includes(Number(options.size)) ? Number(options.size) : 11;
    const pieRule = options.pieRule !== undefined ? !!options.pieRule : true;
    const turn = options.turn === BLUE ? BLUE : RED;
    return {
      size,
      board: new Uint8Array(size * size),
      turn,
      pieRule,
      swapped: false,
      fromSetup: !!options.fromSetup,
      moves: [],
      redoStack: [],
      over: false,
      winner: 0, // 0 = none or agreed draw, 1 = RED, 2 = BLUE
      endReason: '', // '' | 'connect' | 'resign' | 'draw' | 'timeout'
      winningPath: []
    };
  }

  function cloneState(st) {
    return {
      size: st.size,
      board: new Uint8Array(st.board),
      turn: st.turn,
      pieRule: st.pieRule,
      swapped: st.swapped,
      fromSetup: st.fromSetup,
      moves: st.moves.map(m => ({ ...m })),
      redoStack: st.redoStack.map(m => ({ ...m })),
      over: st.over,
      winner: st.winner,
      endReason: st.endReason,
      winningPath: st.winningPath.slice()
    };
  }

  function canSwap(st) {
    return !st.over && st.pieRule && !st.swapped && !st.fromSetup && st.moves.length === 1 && st.turn === BLUE;
  }

  // Union-Find connectivity check for a given player on a raw board array.
  function checkWinnerUF(board, size, player) {
    const n2 = size * size;
    const EDGE_A = n2;
    const EDGE_B = n2 + 1;
    const parent = new Int16Array(n2 + 2);
    for (let i = 0; i < n2 + 2; i++) parent[i] = i;

    function find(x) {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    }
    function unite(a, b) {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    }

    const nbrs = getNeighbors(size);
    for (let idx = 0; idx < n2; idx++) {
      if (board[idx] !== player) continue;
      const r = (idx / size) | 0;
      const c = idx - r * size;
      if (player === RED) {
        if (r === 0) unite(idx, EDGE_A);
        if (r === size - 1) unite(idx, EDGE_B);
      } else {
        if (c === 0) unite(idx, EDGE_A);
        if (c === size - 1) unite(idx, EDGE_B);
      }
      const ns = nbrs[idx];
      for (let k = 0; k < ns.length; k++) {
        const nb = ns[k];
        if (nb > idx && board[nb] === player) unite(idx, nb);
      }
    }
    return find(EDGE_A) === find(EDGE_B);
  }

  // Extract a shortest winning path (BFS) for UI highlighting.
  function findWinningPath(board, size, player) {
    const n2 = size * size;
    const prev = new Int16Array(n2).fill(-2);
    const queue = new Int16Array(n2);
    let head = 0, tail = 0;

    for (let i = 0; i < size; i++) {
      const idx = player === RED ? i : i * size;
      if (board[idx] === player) {
        prev[idx] = -1;
        queue[tail++] = idx;
      }
    }

    const nbrs = getNeighbors(size);
    let endIdx = -1;
    while (head < tail) {
      const cur = queue[head++];
      const r = (cur / size) | 0;
      const c = cur - r * size;
      if ((player === RED && r === size - 1) || (player === BLUE && c === size - 1)) {
        endIdx = cur;
        break;
      }
      const ns = nbrs[cur];
      for (let k = 0; k < ns.length; k++) {
        const nb = ns[k];
        if (board[nb] === player && prev[nb] === -2) {
          prev[nb] = cur;
          queue[tail++] = nb;
        }
      }
    }
    if (endIdx === -1) return [];
    const path = [];
    for (let cur = endIdx; cur !== -1; cur = prev[cur]) path.push(cur);
    path.reverse();
    return path;
  }

  function detectBoardWinner(board, size) {
    if (checkWinnerUF(board, size, RED)) return RED;
    if (checkWinnerUF(board, size, BLUE)) return BLUE;
    return 0;
  }

  function legalMoves(st) {
    if (st.over) return [];
    const list = [];
    if (canSwap(st)) list.push({ swap: true, idx: -1 });
    const n2 = st.size * st.size;
    for (let i = 0; i < n2; i++) {
      if (st.board[i] === EMPTY) list.push({ idx: i, swap: false });
    }
    return list;
  }

  function isLegalMove(st, move) {
    if (st.over || !move) return false;
    if (move.swap) return canSwap(st);
    const idx = typeof move === 'number' ? move : move.idx;
    return Number.isInteger(idx) && idx >= 0 && idx < st.size * st.size && st.board[idx] === EMPTY;
  }

  function applyMove(st, move, opts = {}) {
    if (!isLegalMove(st, move)) return null;
    const keepRedo = !!opts.keepRedo;
    const player = st.turn;

    if (move.swap) {
      st.swapped = true;
      const rec = { swap: true, idx: -1, player, coord: 'swap' };
      st.moves.push(rec);
      if (!keepRedo) st.redoStack = [];
      // Role swap: stone stays Red, turn stays Blue (now controlled by the other player).
      return rec;
    }

    const idx = typeof move === 'number' ? move : move.idx;
    st.board[idx] = player;
    const rec = { swap: false, idx, player, coord: cellToCoord(idx, st.size) };
    st.moves.push(rec);
    if (!keepRedo) st.redoStack = [];

    if (checkWinnerUF(st.board, st.size, player)) {
      st.over = true;
      st.winner = player;
      st.endReason = 'connect';
      st.winningPath = findWinningPath(st.board, st.size, player);
    } else {
      st.turn = opponent(player);
    }
    return rec;
  }

  function undoMove(st) {
    if (st.moves.length === 0) return null;
    const rec = st.moves.pop();
    st.redoStack.push(rec);
    st.over = false;
    st.winner = 0;
    st.endReason = '';
    st.winningPath = [];
    if (rec.swap) {
      st.swapped = false;
      st.turn = BLUE;
    } else {
      st.board[rec.idx] = EMPTY;
      st.turn = rec.player;
    }
    return rec;
  }

  function redoMove(st) {
    if (st.redoStack.length === 0) return null;
    const rec = st.redoStack.pop();
    return applyMove(st, rec.swap ? { swap: true } : { idx: rec.idx }, { keepRedo: true });
  }

  function resign(st, side) {
    if (st.over) return false;
    st.over = true;
    st.winner = opponent(side);
    st.endReason = 'resign';
    st.winningPath = [];
    return true;
  }

  function agreeDraw(st) {
    if (st.over) return false;
    st.over = true;
    st.winner = 0;
    st.endReason = 'draw';
    st.winningPath = [];
    return true;
  }

  function timeoutLoss(st, side) {
    if (st.over) return false;
    st.over = true;
    st.winner = opponent(side);
    st.endReason = 'timeout';
    st.winningPath = [];
    return true;
  }

  function boardHash(board, size, turn, swapped) {
    let h = 2166136261 >>> 0;
    h = Math.imul(h ^ size, 16777619) >>> 0;
    h = Math.imul(h ^ turn, 16777619) >>> 0;
    h = Math.imul(h ^ (swapped ? 1 : 0), 16777619) >>> 0;
    for (let i = 0; i < board.length; i++) {
      if (board[i]) {
        h = Math.imul(h ^ ((i << 2) | board[i]), 16777619) >>> 0;
      }
    }
    return h >>> 0;
  }

  function rotateBoard180(board, size) {
    const n2 = size * size;
    const out = new Uint8Array(n2);
    for (let i = 0; i < n2; i++) out[n2 - 1 - i] = board[i];
    return out;
  }

  function rotateIdx180(idx, size) {
    return size * size - 1 - idx;
  }

  // Encode / decode compact position or game record string.
  // Game format:  HEX11:pie=1;a1 swap f6 e5 ...
  // Setup format: HEX11:pie=0;turn=R;board=...(R/B/. per cell, RLE optional)
  function encodeBoardRLE(board) {
    const chars = ['.', 'R', 'B'];
    let out = '';
    let i = 0;
    while (i < board.length) {
      const ch = chars[board[i]] || '.';
      let run = 1;
      while (i + run < board.length && (chars[board[i + run]] || '.') === ch) run++;
      out += run > 2 ? ch + run : ch.repeat(run);
      i += run;
    }
    return out;
  }

  function decodeBoardRLE(str, size) {
    const n2 = size * size;
    const board = new Uint8Array(n2);
    let pos = 0;
    const re = /([.RB])(\d*)/gi;
    let m;
    while ((m = re.exec(str)) !== null) {
      const ch = m[1].toUpperCase();
      const val = ch === 'R' ? RED : ch === 'B' ? BLUE : EMPTY;
      const count = m[2] ? parseInt(m[2], 10) : 1;
      for (let k = 0; k < count && pos < n2; k++) board[pos++] = val;
    }
    return pos === n2 ? board : null;
  }

  function encodePosition(st) {
    if (st.fromSetup || st.moves.length === 0) {
      const hasStones = st.board.some(v => v !== EMPTY);
      if (hasStones) {
        return `HEX${st.size}:pie=${st.pieRule ? 1 : 0};turn=${st.turn === RED ? 'R' : 'B'};board=${encodeBoardRLE(st.board)}`;
      }
    }
    const tokens = st.moves.map(m => m.swap ? 'swap' : m.coord).join(' ');
    return `HEX${st.size}:pie=${st.pieRule ? 1 : 0}${tokens ? ';' + tokens : ''}`;
  }

  function decodePosition(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;

    // 1. Standard HEX header format
    const hdr = /^HEX(7|9|11)\s*:\s*(.*)$/i.exec(text);
    if (hdr) {
      const size = parseInt(hdr[1], 10);
      const body = hdr[2].trim();
      const parts = body.split(';').map(s => s.trim()).filter(Boolean);
      let pieRule = true;
      let turn = RED;
      let boardStr = null;
      const moveTokens = [];

      for (const p of parts) {
        const kv = /^([a-z]+)\s*=\s*(.+)$/i.exec(p);
        if (kv) {
          const k = kv[1].toLowerCase();
          const v = kv[2].trim();
          if (k === 'pie') pieRule = v !== '0' && v.toLowerCase() !== 'false';
          else if (k === 'turn') turn = v.toUpperCase() === 'B' ? BLUE : RED;
          else if (k === 'board') boardStr = v;
        } else {
          for (const tok of p.split(/[\s,]+/)) {
            if (tok) moveTokens.push(tok);
          }
        }
      }

      if (boardStr) {
        const board = decodeBoardRLE(boardStr, size);
        if (!board) return null;
        const st = createState({ size, pieRule, turn, fromSetup: true });
        st.board = board;
        const w = detectBoardWinner(board, size);
        if (w) {
          st.over = true;
          st.winner = w;
          st.endReason = 'connect';
          st.winningPath = findWinningPath(board, size, w);
        }
        return st;
      }

      const st = createState({ size, pieRule });
      for (const tok of moveTokens) {
        const clean = tok.replace(/^\d+\./, '').trim();
        if (!clean) continue;
        if (clean.toLowerCase() === 'swap' || clean.toLowerCase() === 'swap-pieces') {
          if (!applyMove(st, { swap: true })) return null;
        } else {
          const idx = coordToCell(clean, size);
          if (idx < 0 || !applyMove(st, { idx })) return null;
        }
      }
      return st;
    }

    // 2. Free-form move list fallback (e.g. "1. f6 2. swap 3. e5 ..." or "e5 f6 g4")
    const cleaned = text
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\b\d+\./g, ' ')
      .split(/[\s,;]+/)
      .map(s => s.trim())
      .filter(Boolean);
    if (cleaned.length === 0) return null;

    // Infer smallest valid size that fits all coordinates, defaulting to 11
    let maxCoord = 0;
    for (const tok of cleaned) {
      if (tok.toLowerCase() === 'swap') continue;
      const m = /^([a-zA-Z])(\d{1,2})$/.exec(tok);
      if (!m) return null;
      const c = m[1].toLowerCase().charCodeAt(0) - 97;
      const r = parseInt(m[2], 10) - 1;
      if (c < 0 || r < 0 || c >= 11 || r >= 11) return null;
      maxCoord = Math.max(maxCoord, c, r);
    }
    const size = 11;
    const st = createState({ size, pieRule: true });
    for (const tok of cleaned) {
      if (tok.toLowerCase() === 'swap') {
        if (!applyMove(st, { swap: true })) return null;
      } else {
        const idx = coordToCell(tok, size);
        if (idx < 0 || !applyMove(st, { idx })) return null;
      }
    }
    return st;
  }

  function formatMoveList(st) {
    const out = [];
    for (let i = 0; i < st.moves.length; i++) {
      const m = st.moves[i];
      out.push(`${i + 1}. ${m.swap ? 'swap' : m.coord}`);
    }
    return out.join(' ');
  }

  function countStones(board) {
    let red = 0, blue = 0;
    for (let i = 0; i < board.length; i++) {
      if (board[i] === RED) red++;
      else if (board[i] === BLUE) blue++;
    }
    return { red, blue, empty: board.length - red - blue };
  }

  return {
    EMPTY, RED, BLUE, SIZES, DIRS,
    getNeighbors, getBridges, opponent,
    cellToCoord, coordToCell,
    createState, cloneState, canSwap,
    checkWinnerUF, findWinningPath, detectBoardWinner,
    legalMoves, isLegalMove, applyMove, undoMove, redoMove,
    resign, agreeDraw, timeoutLoss,
    boardHash, rotateBoard180, rotateIdx180,
    encodeBoardRLE, decodeBoardRLE, encodePosition, decodePosition,
    formatMoveList, countStones
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HexEngine;
