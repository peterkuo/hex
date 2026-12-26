'use strict';

(() => {
  const CFG = typeof HexConfig !== 'undefined' ? HexConfig : {
    id: 'hex', publicUrl: 'https://peterkuo.github.io/hex/', shortUrlLabel: 'peterkuo.github.io/hex',
    downloadPrefix: 'hex', levels: [1, 2, 3, 4, 5, 6], defaultLevel: 3, defaultSize: 11, sizes: [7, 9, 11], isMaster: false
  };
  const Eng = HexEngine;
  const AI = HexAI;
  const Classics = HexClassics;
  const PvP = typeof BoardPvP !== 'undefined' ? BoardPvP : {
    defaultRules: () => ({ undo: 'consent', assist: 'off', assistCap: 3 }),
    normalizeRules: r => r || { undo: 'consent', assist: 'off', assistCap: 3 },
    canUseAssist: () => false,
    generateRoomCode: () => '0000',
    sanitizeRoomCode: s => String(s || '').replace(/[^0-9]/g, '').slice(0, 6),
    openSession: () => ({ send: () => false, broadcastSpectators: () => {}, sendToSpectator: () => false, close: () => {}, isConnected: () => false })
  };

  const STORAGE_PREFIX = CFG.id + '.';
  const STATE_SCHEMA_VERSION = 1;
  const LANG_KEY = STORAGE_PREFIX + 'language';
  const SOUND_KEY = STORAGE_PREFIX + 'sound';
  const THEME_KEY = STORAGE_PREFIX + 'theme';
  const STATE_KEY = STORAGE_PREFIX + 'state';

  function safeGetItem(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSetItem(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function safeRemoveItem(key) {
    try { localStorage.removeItem(key); } catch {}
  }

  const $ = id => document.getElementById(id);

  // DOM refs
  const boardSvg = $('boardSvg');
  const levelSelect = $('levelSelect');
  const languageSelect = $('language');
  const modeBadge = $('modeBadge');
  const statusText = $('statusText');
  const statusMeta = $('statusMeta');
  const moveLog = $('moveLog');
  const pieSwapBtn = $('pieSwapBtn');
  const resumeAiBtn = $('resumeAiBtn');
  const backToStudyBtn = $('backToStudyBtn');
  const gameOverShareBtn = $('gameOverShareBtn');
  const errorBanner = $('errorBanner');
  const errorBannerMsg = $('errorBannerMsg');
  const playBar = $('playBar');
  const setupBar = $('setupBar');
  const studyBar = $('studyBar');
  const undoBtn = $('undoBtn');
  const redoBtn = $('redoBtn');
  const swapBtn = $('swapBtn');
  const evalBtn = $('evalBtn');
  const evalSpeedSelect = $('evalSpeedSelect');
  const newGameQuickBtn = $('newGameQuickBtn');
  const menuBtn = $('menuBtn');
  const quickShareBtn = $('quickShareBtn');
  const helpBtn = $('help');
  const pvpRoomBadge = $('pvpRoomBadge');
  const pvpRulesBtn = $('pvpRulesBtn');
  const pvpConsentBanner = $('pvpConsentBanner');
  const pvpConsentText = $('pvpConsentText');
  const pvpAcceptBtn = $('pvpAcceptBtn');
  const pvpDeclineBtn = $('pvpDeclineBtn');
  const pvpOppAssistBar = $('pvpOppAssistBar');
  const pvpDrawResignBar = $('pvpDrawResignBar');
  const appToast = $('appToast');

  // App state
  let langPref = 'auto';
  let currentLang = 'en';
  let soundEnabled = true;
  let theme = 'paper';
  let mode = 'ai'; // 'ai' | 'local' | 'online' | 'spectate' | 'study' | 'setup'
  let aiLevel = CFG.defaultLevel || 3;
  let humanSide = Eng.RED;
  let state = Eng.createState({ size: CFG.defaultSize || 11, pieRule: true });
  let viewPly = null; // null = live, integer = reviewing history ply
  let showEval = false;
  let evalSpeed = 'deep';
  let evalCache = [];
  let aiThinking = false;
  let aiTimer = null;
  let aiSignal = null;
  let evalSignal = null;
  let evalSeq = 0;
  let reviewPaused = false;
  let localAssist = 'off';

  // Setup mode state
  let setupState = null;
  let setupTool = Eng.RED; // RED | BLUE | EMPTY

  // Study mode state
  let studyItem = null;
  let studyStates = [];
  let studyIdx = 0;
  let studyPlaying = false;
  let studyPlayTimer = null;
  let studyGuess = false;
  let studyCat = 'all';
  let studyReturnSnapshot = null;

  // Online P2P state
  let pvpSession = null;
  let pvpRole = null; // 'host' | 'guest' | 'spectator'
  let pvpMySide = Eng.RED;
  let pvpRoomCode = '';
  let pvpConnected = false;
  let pvpConnState = 'idle'; // 'idle' | 'signaling' | 'waiting' | 'connecting' | 'connected' | 'disconnected' | 'error'
  let pvpErrorMsg = '';
  let pvpRules = PvP.defaultRules();
  let pvpPendingConsent = null;
  let pvpSpectators = 0;

  // Audio synthesis (calm wooden click)
  let audioCtx = null;
  function playStoneSound() {
    if (!soundEnabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.055);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } catch {}
  }

  function t(key) {
    const dict = messages[currentLang] || messages.en;
    return dict[key] || messages.en[key] || key;
  }

  function localizedField(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[currentLang] || obj['zh-TW'] || obj.en || Object.values(obj)[0] || '';
  }

  let toastTimer = null;
  function showToast(msg, anchorEl) {
    if (!appToast) return;
    appToast.textContent = msg;
    appToast.classList.add('is-visible');
    try {
      if (anchorEl && anchorEl.getBoundingClientRect) {
        const rect = anchorEl.getBoundingClientRect();
        const top = Math.max(10, Math.min(window.innerHeight - 52, rect.bottom + 8));
        const right = Math.max(12, Math.min(window.innerWidth - 150, window.innerWidth - rect.right));
        appToast.style.top = top + 'px';
        appToast.style.right = right + 'px';
      } else {
        appToast.style.top = '14px';
        appToast.style.right = '14px';
      }
      if (typeof appToast.showPopover === 'function') {
        if (!appToast.matches(':popover-open')) appToast.showPopover();
      } else {
        appToast.style.display = 'block';
      }
    } catch {}
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      appToast.classList.remove('is-visible');
      try {
        if (typeof appToast.hidePopover === 'function' && appToast.matches(':popover-open')) appToast.hidePopover();
        else appToast.style.display = 'none';
      } catch {}
    }, 1800);
  }

  let errorShown = false;
  function showErrorBanner(err) {
    if (errorShown || !errorBanner) return;
    errorShown = true;
    try {
      if (errorBannerMsg) errorBannerMsg.textContent = t('errorBannerText');
      errorBanner.hidden = false;
    } catch {
      errorBanner.hidden = false;
    }
    if (err) console.warn('Recovered UI error:', err);
  }

  function resetAllSettings() {
    safeRemoveItem(LANG_KEY);
    safeRemoveItem(SOUND_KEY);
    safeRemoveItem(THEME_KEY);
    safeRemoveItem(STATE_KEY);
    langPref = 'auto';
    soundEnabled = true;
    theme = 'paper';
    mode = 'ai';
    aiLevel = CFG.defaultLevel || 3;
    humanSide = Eng.RED;
    localAssist = 'off';
    state = Eng.createState({ size: CFG.defaultSize || 11, pieRule: true });
    viewPly = null;
    reviewPaused = false;
    showEval = false;
    evalCache = [];
    errorShown = false;
    if (errorBanner) errorBanner.hidden = true;
    applyTheme();
    const soundEl = $('soundToggle');
    if (soundEl) soundEl.checked = true;
    applyLanguage();
    showToast(t('errorReset'));
  }

  function effectiveHumanSide() {
    // Role swap flips seats when state.swapped is true
    return state.swapped ? Eng.opponent(humanSide) : humanSide;
  }

  function effectivePvpSide() {
    return state.swapped ? Eng.opponent(pvpMySide) : pvpMySide;
  }

  function activeBoardState() {
    if (mode === 'setup' && setupState) return setupState;
    if (mode === 'study' && studyStates.length > 0) return studyStates[studyIdx] || studyStates[0];
    if (viewPly !== null && viewPly >= 0 && viewPly < state.moves.length) {
      return stateAtPly(state, viewPly);
    }
    return state;
  }

  function stateAtPly(st, ply) {
    const base = Eng.createState({ size: st.size, pieRule: st.pieRule });
    if (st.fromSetup) {
      // Reconstruct by undoing from clone
      const c = Eng.cloneState(st);
      while (c.moves.length > ply) Eng.undoMove(c);
      return c;
    }
    for (let i = 0; i < ply && i < st.moves.length; i++) {
      const m = st.moves[i];
      Eng.applyMove(base, m.swap ? { swap: true } : { idx: m.idx });
    }
    return base;
  }

  function canUseEval() {
    if (mode === 'setup' || mode === 'spectate') return false;
    if (mode === 'local') {
      if (localAssist === 'off') return false;
      if (localAssist === 'both') return true;
      const cur = activeBoardState();
      return (localAssist === 'red' && cur.turn === Eng.RED) || (localAssist === 'blue' && cur.turn === Eng.BLUE);
    }
    if (mode === 'online') {
      return PvP.canUseAssist(pvpRules, effectivePvpSide());
    }
    return true;
  }

  function cancelAiJob() {
    clearTimeout(aiTimer);
    aiTimer = null;
    if (aiSignal) { aiSignal.aborted = true; aiSignal = null; }
    aiThinking = false;
  }

  function cancelEvalJob() {
    if (evalSignal) { evalSignal.aborted = true; evalSignal = null; }
    evalSeq++;
  }

  function computeEvalIfNeeded() {
    cancelEvalJob();
    const cur = activeBoardState();
    if (!showEval || cur.over || aiThinking || mode === 'setup' || !canUseEval()) {
      evalCache = [];
      return;
    }
    const oppLevel = mode === 'ai' ? aiLevel : 6;
    const opts = { profile: evalSpeed, opponentLevel: oppLevel };
    if (typeof AI.evaluateMovesAsync === 'function') {
      // Quick sync preview while async grandmaster engine computes
      evalCache = AI.evaluateMoves(cur, 2, { profile: 'fast', maxMs: 30, sims: 80, opponentLevel: oppLevel });
      const sig = { aborted: false };
      evalSignal = sig;
      const seq = ++evalSeq;
      const snap = Eng.cloneState(cur);
      AI.evaluateMovesAsync(snap, 6, { ...opts, signal: sig }).then(list => {
        if (sig.aborted || seq !== evalSeq || !showEval || !canUseEval() || !list) return;
        evalCache = list;
        renderStatus();
        renderBoard();
      }).catch(() => {});
    } else {
      evalCache = AI.evaluateMoves(cur, 6, opts);
    }
  }

  function saveLocalState() {
    safeSetItem(LANG_KEY, langPref);
    safeSetItem(SOUND_KEY, soundEnabled ? '1' : '0');
    safeSetItem(THEME_KEY, theme);
    if (mode === 'ai' || mode === 'local') {
      safeSetItem(STATE_KEY, JSON.stringify({
        schemaVersion: STATE_SCHEMA_VERSION,
        mode,
        aiLevel,
        humanSide,
        localAssist,
        pos: Eng.encodePosition(state)
      }));
    }
  }

  function loadLocalState() {
    const lp = safeGetItem(LANG_KEY);
    if (lp && (lp === 'auto' || messages[lp])) langPref = lp;
    const snd = safeGetItem(SOUND_KEY);
    if (snd !== null) soundEnabled = snd !== '0';
    const th = safeGetItem(THEME_KEY);
    if (th === 'sage' || th === 'paper') theme = th;
    const saved = safeGetItem(STATE_KEY);
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        safeRemoveItem(STATE_KEY);
        return;
      }
      const ver = Number(parsed.schemaVersion || 0);
      if (ver > STATE_SCHEMA_VERSION) return;
      if (Number.isInteger(parsed.aiLevel) && parsed.aiLevel >= 1 && parsed.aiLevel <= 6) aiLevel = parsed.aiLevel;
      if (parsed.humanSide === Eng.RED || parsed.humanSide === Eng.BLUE) humanSide = parsed.humanSide;
      if (parsed.localAssist === 'off' || parsed.localAssist === 'both' || parsed.localAssist === 'red' || parsed.localAssist === 'blue') {
        localAssist = parsed.localAssist;
      }
      if (parsed.mode === 'local' || parsed.mode === 'ai') mode = parsed.mode;
      if (typeof parsed.pos === 'string' && parsed.pos.length > 0) {
        const decoded = Eng.decodePosition(parsed.pos);
        if (decoded) state = decoded;
        else safeRemoveItem(STATE_KEY);
      }
    } catch {
      safeRemoveItem(STATE_KEY);
    }
  }

  // Geometry helpers for pointy-top hex rhombus
  function computeBoardGeometry(size) {
    const rHex = size === 11 ? 18.5 : size === 9 ? 22 : 27;
    const dx = Math.sqrt(3) * rHex;
    const dy = 1.5 * rHex;
    const padX = 24;
    const padY = 22;
    const width = padX * 2 + (size - 1 + (size - 1) * 0.5) * dx + rHex * 2;
    const height = padY * 2 + (size - 1) * dy + rHex * 2;
    const ox = padX + rHex;
    const oy = padY + rHex;

    function center(r, c) {
      return {
        x: ox + (c + r * 0.5) * dx,
        y: oy + r * dy
      };
    }

    function hexPoints(cx, cy, rad) {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 180) * (60 * i - 30);
        pts.push((cx + rad * Math.cos(ang)).toFixed(2) + ',' + (cy + rad * Math.sin(ang)).toFixed(2));
      }
      return pts.join(' ');
    }

    return { rHex, dx, dy, width, height, center, hexPoints };
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function renderBoard() {
    const cur = activeBoardState();
    const size = cur.size;
    const geom = computeBoardGeometry(size);
    boardSvg.setAttribute('viewBox', `0 0 ${geom.width.toFixed(1)} ${geom.height.toFixed(1)}`);
    boardSvg.textContent = '';

    // Ceramic stone gradients for calm tactile depth
    const defs = svgEl('defs');
    const redGrad = svgEl('radialGradient', { id: 'hexRedGrad', cx: '36%', cy: '32%', r: '70%' });
    redGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#e06f60' }));
    redGrad.appendChild(svgEl('stop', { offset: '55%', 'stop-color': '#c04637' }));
    redGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#8f2e22' }));
    const blueGrad = svgEl('radialGradient', { id: 'hexBlueGrad', cx: '36%', cy: '32%', r: '70%' });
    blueGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#6ea3d1' }));
    blueGrad.appendChild(svgEl('stop', { offset: '55%', 'stop-color': '#2e6496' }));
    blueGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#1f4569' }));
    defs.append(redGrad, blueGrad);
    boardSvg.appendChild(defs);

    // Colored border strips (Red: Top & Bottom, Blue: Left & Right)
    const tl = geom.center(0, 0);
    const tr = geom.center(0, size - 1);
    const bl = geom.center(size - 1, 0);
    const br = geom.center(size - 1, size - 1);
    const edgeOff = geom.rHex * 1.12;

    const borders = svgEl('g', { 'stroke-linecap': 'round', 'stroke-width': Math.max(5, geom.rHex * 0.34).toFixed(1), fill: 'none' });
    // Top Red
    borders.appendChild(svgEl('line', { x1: tl.x - edgeOff * 0.5, y1: tl.y - edgeOff, x2: tr.x + edgeOff * 0.4, y2: tr.y - edgeOff, stroke: 'var(--red)' }));
    // Bottom Red
    borders.appendChild(svgEl('line', { x1: bl.x - edgeOff * 0.4, y1: bl.y + edgeOff, x2: br.x + edgeOff * 0.5, y2: br.y + edgeOff, stroke: 'var(--red)' }));
    // Left Blue
    borders.appendChild(svgEl('line', { x1: tl.x - edgeOff, y1: tl.y - edgeOff * 0.4, x2: bl.x - edgeOff, y2: bl.y + edgeOff * 0.4, stroke: 'var(--blue)' }));
    // Right Blue
    borders.appendChild(svgEl('line', { x1: tr.x + edgeOff, y1: tr.y - edgeOff * 0.4, x2: br.x + edgeOff, y2: br.y + edgeOff * 0.4, stroke: 'var(--blue)' }));
    boardSvg.appendChild(borders);

    // Coordinate labels (a..k on top, 1..11 on left)
    const labelFont = Math.min(13, Math.max(10, geom.rHex * 0.52)).toFixed(1);
    const labelOff = geom.rHex * 1.48;
    const labels = svgEl('g', { fill: 'var(--muted)', 'font-size': labelFont, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    for (let c = 0; c < size; c++) {
      const p = geom.center(0, c);
      const tx = svgEl('text', { x: p.x, y: p.y - labelOff });
      tx.textContent = String.fromCharCode(97 + c);
      labels.appendChild(tx);
    }
    for (let r = 0; r < size; r++) {
      const p = geom.center(r, 0);
      const tx = svgEl('text', { x: p.x - labelOff, y: p.y });
      tx.textContent = String(r + 1);
      labels.appendChild(tx);
    }
    boardSvg.appendChild(labels);

    const winSet = new Set(cur.winningPath || []);
    const lastRec = cur.moves.length > 0 ? cur.moves[cur.moves.length - 1] : null;
    const lastIdx = lastRec && !lastRec.swap ? lastRec.idx : -1;
    const evalMap = new Map();
    if (showEval && evalCache.length > 0) {
      evalCache.forEach((ev, rank) => {
        if (!ev.swap && ev.idx >= 0) evalMap.set(ev.idx, { ...ev, rank });
      });
    }

    const cellsG = svgEl('g');
    const winLineG = svgEl('g', { 'pointer-events': 'none' });
    const stonesG = svgEl('g');
    const overlayG = svgEl('g', { 'pointer-events': 'none' });

    if (cur.winningPath && cur.winningPath.length > 1) {
      const pathPts = cur.winningPath.map(wIdx => {
        const wr = Math.floor(wIdx / size);
        const wc = wIdx % size;
        const wp = geom.center(wr, wc);
        return wp.x.toFixed(1) + ',' + wp.y.toFixed(1);
      }).join(' ');
      winLineG.appendChild(svgEl('polyline', {
        points: pathPts,
        class: 'win-link',
        'stroke-width': Math.max(4, geom.rHex * 0.28).toFixed(1)
      }));
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const idx = r * size + c;
        const p = geom.center(r, c);
        const val = cur.board[idx];
        const cls = 'hex-cell' + (val !== Eng.EMPTY ? ' occupied' : '') + (winSet.has(idx) ? ' win-cell' : '');
        const attrs = {
          points: geom.hexPoints(p.x, p.y, geom.rHex - 0.6),
          class: cls,
          'data-idx': idx,
          'aria-label': Eng.cellToCoord(idx, size)
        };
        if (val === Eng.EMPTY && !cur.over && mode !== 'spectate') {
          attrs.role = 'button';
          attrs.tabindex = '0';
        }
        const poly = svgEl('polygon', attrs);
        poly.addEventListener('click', () => handleCellClick(idx));
        if (val === Eng.EMPTY && !cur.over && mode !== 'spectate') {
          poly.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleCellClick(idx);
            }
          });
        }
        cellsG.appendChild(poly);

        if (val !== Eng.EMPTY) {
          const fill = val === Eng.RED ? 'url(#hexRedGrad)' : 'url(#hexBlueGrad)';
          stonesG.appendChild(svgEl('circle', {
            cx: (p.x + 0.8).toFixed(2),
            cy: (p.y + 1.4).toFixed(2),
            r: (geom.rHex * 0.66).toFixed(2),
            fill: 'rgba(28, 25, 20, 0.18)',
            'pointer-events': 'none'
          }));
          const stone = svgEl('circle', {
            cx: p.x.toFixed(2),
            cy: p.y.toFixed(2),
            r: (geom.rHex * 0.66).toFixed(2),
            fill,
            stroke: winSet.has(idx) ? 'var(--win-gold)' : 'rgba(255,255,255,0.22)',
            'stroke-width': winSet.has(idx) ? '2.8' : '1',
            'pointer-events': 'none'
          });
          stonesG.appendChild(stone);

          if (idx === lastIdx) {
            stonesG.appendChild(svgEl('circle', {
              cx: p.x.toFixed(2),
              cy: p.y.toFixed(2),
              r: (geom.rHex * 0.21).toFixed(2),
              fill: '#ffffff',
              'pointer-events': 'none'
            }));
          }
        } else if (evalMap.has(idx)) {
          const ev = evalMap.get(idx);
          const isTop = ev.rank === 0;
          const badgeR = geom.rHex * 0.56;
          overlayG.appendChild(svgEl('circle', {
            cx: p.x.toFixed(2),
            cy: p.y.toFixed(2),
            r: badgeR.toFixed(2),
            fill: isTop ? 'var(--accent)' : 'rgba(251, 249, 243, 0.9)',
            stroke: 'var(--accent)',
            'stroke-width': isTop ? '1.8' : '1.1'
          }));
          const txt = svgEl('text', {
            x: p.x.toFixed(2),
            y: p.y.toFixed(2),
            fill: isTop ? '#ffffff' : 'var(--ink)',
            'font-size': Math.max(8.5, geom.rHex * 0.44).toFixed(1),
            'font-weight': '700',
            'text-anchor': 'middle',
            'dominant-baseline': 'central'
          });
          txt.textContent = ev.winRate + '%';
          overlayG.appendChild(txt);
        }
      }
    }

    boardSvg.appendChild(cellsG);
    boardSvg.appendChild(winLineG);
    boardSvg.appendChild(stonesG);
    boardSvg.appendChild(overlayG);
  }

  function renderMoveLog() {
    moveLog.textContent = '';
    if (mode === 'setup' || mode === 'study') return;
    for (let i = 0; i < state.moves.length; i++) {
      const m = state.moves[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      const isCurrent = (viewPly === null && i === state.moves.length - 1) || (viewPly === i + 1);
      btn.className = 'move-chip ' + (m.player === Eng.RED ? 'red' : 'blue') + (isCurrent ? ' active' : '');
      btn.textContent = `${i + 1}.${m.swap ? 'Swap' : m.coord}`;
      btn.addEventListener('click', () => {
        if (i === state.moves.length - 1) {
          viewPly = null;
          reviewPaused = false;
        } else {
          viewPly = i + 1;
          reviewPaused = true;
        }
        computeEvalIfNeeded();
        renderAll();
      });
      moveLog.appendChild(btn);
    }
    if (viewPly === null) moveLog.scrollTop = moveLog.scrollHeight;
  }

  function renderStatus() {
    const cur = activeBoardState();
    const badgeMap = {
      ai: t('badgeSolo'),
      local: t('badgeLocal'),
      online: t('badgeOnline'),
      spectate: t('badgeSpectator'),
      study: t('badgeStudy'),
      setup: t('badgeSetup')
    };
    modeBadge.textContent = badgeMap[mode] || '';

    if (mode === 'setup') {
      statusText.textContent = t('setupHint');
      statusMeta.textContent = `${cur.size}×${cur.size}`;
    } else if (cur.over) {
      if (cur.endReason === 'draw') statusText.textContent = t('drawAgreed');
      else if (cur.endReason === 'resign') statusText.textContent = cur.winner === Eng.RED ? t('winResignRed') : t('winResignBlue');
      else if (cur.endReason === 'timeout') statusText.textContent = cur.winner === Eng.RED ? t('winTimeoutRed') : t('winTimeoutBlue');
      else statusText.textContent = cur.winner === Eng.RED ? t('winRed') : t('winBlue');
      statusMeta.textContent = `${cur.size}×${cur.size} · #${cur.moves.length}`;
    } else if ((mode === 'online' || mode === 'spectate') && !pvpConnected) {
      if (pvpConnState === 'error') statusText.textContent = pvpErrorMsg || t('pvpErrNetwork');
      else if (pvpConnState === 'disconnected') statusText.textContent = t('pvpDisconnected');
      else if (pvpConnState === 'connecting' || pvpConnState === 'signaling') statusText.textContent = t('pvpConnecting');
      else statusText.textContent = t('pvpWaiting');
      statusMeta.textContent = `${cur.size}×${cur.size} · #${cur.moves.length}`;
    } else if (aiThinking) {
      statusText.textContent = t('aiThinking');
      statusMeta.textContent = `${cur.size}×${cur.size} · #${cur.moves.length}`;
    } else {
      statusText.textContent = cur.turn === Eng.RED ? t('turnRed') : t('turnBlue');
      statusMeta.textContent = `${cur.size}×${cur.size} · #${cur.moves.length}`;
    }

    // Pie Rule Swap button visibility & eval winRate display
    const showPie = !aiThinking && mode !== 'setup' && mode !== 'study' && mode !== 'spectate' &&
      viewPly === null && Eng.canSwap(state) &&
      (mode === 'local' || (mode === 'ai' && state.turn === effectiveHumanSide()) || (mode === 'online' && pvpConnected && state.turn === effectivePvpSide()));
    pieSwapBtn.hidden = !showPie;
    if (showPie) {
      const swapEval = showEval ? evalCache.find(ev => ev.swap) : null;
      pieSwapBtn.textContent = swapEval ? `${t('pieSwapBtn')} (${swapEval.winRate}%)` : t('pieSwapBtn');
    }

    // Resume AI button when reviewing history in Solo AI mode
    const showResumeAi = mode === 'ai' && !aiThinking && !cur.over &&
      (viewPly !== null || (reviewPaused && state.turn !== effectiveHumanSide()));
    resumeAiBtn.hidden = !showResumeAi;

    // Back to study button if user took over from study mode
    backToStudyBtn.hidden = !(studyReturnSnapshot && mode !== 'study');

    // High-motivation post-game Share pill (R053)
    if (gameOverShareBtn) {
      gameOverShareBtn.hidden = !(cur.over && mode !== 'setup' && mode !== 'study');
    }

    // Mode-specific bars
    playBar.hidden = (mode === 'setup' || mode === 'study');
    setupBar.hidden = (mode === 'setup');
    studyBar.hidden = (mode !== 'study');
    levelSelect.hidden = (mode !== 'ai');

    // Online badges & opponent assist disclosure bar
    const isOnline = mode === 'online' || mode === 'spectate';
    pvpRoomBadge.hidden = !isOnline;
    if (isOnline) {
      pvpRoomBadge.textContent = `#${pvpRoomCode}` + (pvpSpectators > 0 ? ` 👁${pvpSpectators}` : '');
    }
    pvpRulesBtn.hidden = (mode !== 'online');
    if (isOnline && pvpRules && pvpRules.assist && pvpRules.assist !== 'off') {
      const assistKeyMap = { both: 'assistBoth', red: 'assistRed', blue: 'assistBlue' };
      const labelKey = assistKeyMap[pvpRules.assist] || 'assistBoth';
      pvpOppAssistBar.textContent = `${t('assistLabel')}: ${t(labelKey)}`;
      pvpOppAssistBar.hidden = false;
    } else {
      pvpOppAssistBar.hidden = true;
      pvpOppAssistBar.textContent = '';
    }

    // Action button states
    undoBtn.disabled = aiThinking || mode === 'spectate' || state.moves.length === 0;
    redoBtn.disabled = aiThinking || mode === 'spectate' || mode === 'online' || state.redoStack.length === 0;
    swapBtn.hidden = (mode !== 'ai');
    swapBtn.disabled = aiThinking || mode !== 'ai';
    evalBtn.disabled = !canUseEval();
    evalBtn.setAttribute('aria-pressed', showEval ? 'true' : 'false');
    $('studyEvalBtn').setAttribute('aria-pressed', showEval ? 'true' : 'false');
  }

  function renderSetupBar() {
    if (mode !== 'setup' || !setupState) return;
    $('setupSizeBtn').textContent = `${setupState.size}×${setupState.size}`;
    $('setupTurnBtn').textContent = setupState.turn === Eng.RED ? t('toolRed') : t('toolBlue');
    $('toolRedBtn').classList.toggle('active', setupTool === Eng.RED);
    $('toolBlueBtn').classList.toggle('active', setupTool === Eng.BLUE);
    $('toolEraseBtn').classList.toggle('active', setupTool === Eng.EMPTY);
  }

  function renderStudyBar() {
    if (mode !== 'study' || !studyItem) return;
    $('studyTitle').textContent = localizedField(studyItem.title);
    const noteEl = $('studyNote');
    const stepNote = studyIdx > 0 && studyItem.notes && studyItem.notes[studyIdx - 1]
      ? localizedField(studyItem.notes[studyIdx - 1])
      : localizedField(studyItem.summary);
    noteEl.textContent = stepNote;
    noteEl.hidden = !stepNote;

    const movesBox = $('studyMoves');
    movesBox.textContent = '';
    for (let i = 0; i < studyItem.moves.length; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'move-chip' + (studyIdx === i + 1 ? ' active' : '');
      b.textContent = `${i + 1}.${studyItem.moves[i]}`;
      b.addEventListener('click', () => {
        stopStudyPlay();
        studyIdx = i + 1;
        computeEvalIfNeeded();
        renderAll();
      });
      movesBox.appendChild(b);
    }
    $('studyPlayBtn').setAttribute('aria-pressed', studyPlaying ? 'true' : 'false');
    $('studyPlayBtn').querySelector('.btn-label').textContent = studyPlaying ? t('studyPause') : t('studyPlay');
    $('studyGuessBtn').setAttribute('aria-pressed', studyGuess ? 'true' : 'false');
  }

  function renderAll() {
    renderStatus();
    renderMoveLog();
    renderSetupBar();
    renderStudyBar();
    renderBoard();
  }

  function applyAndAdvance(move) {
    if (viewPly !== null) {
      // Branch from historical ply
      while (state.moves.length > viewPly) Eng.undoMove(state);
      state.redoStack = [];
      viewPly = null;
      reviewPaused = false;
    }
    const rec = Eng.applyMove(state, move);
    if (!rec) return false;
    playStoneSound();
    evalCache = [];
    saveLocalState();
    computeEvalIfNeeded();
    renderAll();

    if (mode === 'online' && pvpSession) {
      pvpSession.send({ type: 'move', move });
      broadcastSpectatorState();
    }
    if (mode === 'ai' && !state.over && state.turn !== effectiveHumanSide()) {
      scheduleAiMove();
    }
    return true;
  }

  function scheduleAiMove() {
    cancelAiJob();
    if (mode !== 'ai' || state.over || state.turn === effectiveHumanSide()) return;
    aiThinking = true;
    renderStatus();
    const snap = Eng.cloneState(state);
    const sig = { aborted: false };
    aiSignal = sig;

    aiTimer = setTimeout(() => {
      if (sig.aborted) return;
      if (typeof AI.chooseMoveAsync === 'function' && aiLevel === 6) {
        AI.chooseMoveAsync(snap, aiLevel, { signal: sig }).then(mv => {
          if (sig.aborted) return;
          aiThinking = false;
          if (mv) applyAndAdvance(mv);
          else renderAll();
        }).catch(() => {
          if (sig.aborted) return;
          aiThinking = false;
          const fallback = AI.chooseMove(snap, aiLevel);
          if (fallback) applyAndAdvance(fallback);
          else renderAll();
        });
      } else {
        const mv = AI.chooseMove(snap, aiLevel);
        aiThinking = false;
        if (mv) applyAndAdvance(mv);
        else renderAll();
      }
    }, 35);
  }

  function handleCellClick(idx) {
    if (mode === 'setup' && setupState) {
      setupState.board[idx] = setupState.board[idx] === setupTool ? Eng.EMPTY : setupTool;
      const w = Eng.detectBoardWinner(setupState.board, setupState.size);
      setupState.over = !!w;
      setupState.winner = w;
      setupState.winningPath = w ? Eng.findWinningPath(setupState.board, setupState.size, w) : [];
      playStoneSound();
      renderAll();
      return;
    }

    if (mode === 'study' && studyItem) {
      if (!studyGuess || studyIdx >= studyItem.moves.length) return;
      const expected = studyItem.moves[studyIdx];
      const clickedCoord = Eng.cellToCoord(idx, studyItem.size);
      if (expected.toLowerCase() === clickedCoord.toLowerCase()) {
        studyIdx++;
        playStoneSound();
        $('studyStatus').textContent = t('guessCorrect');
        computeEvalIfNeeded();
        renderAll();
      } else {
        $('studyStatus').textContent = t('guessWrong');
      }
      return;
    }

    if (mode === 'spectate' || aiThinking) return;
    if (mode === 'online') {
      if (!pvpConnected || state.over || state.turn !== effectivePvpSide()) return;
    }
    if (mode === 'ai' && viewPly === null && state.turn !== effectiveHumanSide()) {
      if (!state.over && reviewPaused) showToast(t('resumeAiFromHere'), resumeAiBtn);
      return;
    }

    const cur = activeBoardState();
    if (cur.over || cur.board[idx] !== Eng.EMPTY) return;
    applyAndAdvance({ idx, swap: false });
  }

  // Study mode helpers
  function stopStudyPlay() {
    studyPlaying = false;
    clearInterval(studyPlayTimer);
    studyPlayTimer = null;
  }

  function loadStudyItem(item) {
    stopStudyPlay();
    cancelAiJob();
    studyItem = item;
    mode = 'study';
    studyIdx = 0;
    studyGuess = (item.category === 'puzzle');
    $('studyStatus').textContent = studyGuess ? t('guessPrompt') : '';

    const base = item.setup
      ? Eng.decodePosition(item.setup)
      : Eng.createState({ size: item.size || 11, pieRule: item.pieRule !== false });
    studyStates = [Eng.cloneState(base)];
    const cur = Eng.cloneState(base);
    for (const tok of item.moves) {
      if (tok.toLowerCase() === 'swap') Eng.applyMove(cur, { swap: true });
      else Eng.applyMove(cur, { idx: Eng.coordToCell(tok, cur.size) });
      studyStates.push(Eng.cloneState(cur));
    }
    computeEvalIfNeeded();
    renderAll();
  }

  function renderStudyLibrary() {
    const q = ($('studySearchInput').value || '').trim().toLowerCase();
    const tabs = $('studyCatTabs');
    tabs.textContent = '';
    const catLabels = { all: 'catAll', opening: 'catOpening', tactic: 'catTactic', classic: 'catClassic', puzzle: 'catPuzzle' };
    for (const cat of Classics.categories()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill-btn' + (studyCat === cat ? ' active' : '');
      b.textContent = t(catLabels[cat] || cat);
      b.addEventListener('click', () => { studyCat = cat; renderStudyLibrary(); });
      tabs.appendChild(b);
    }

    const list = $('studyListContainer');
    list.textContent = '';
    const items = Classics.getAll().filter(it => {
      if (studyCat !== 'all' && it.category !== studyCat) return false;
      if (!q) return true;
      return localizedField(it.title).toLowerCase().includes(q) || localizedField(it.summary).toLowerCase().includes(q);
    });
    for (const it of items) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'study-card';
      const titleEl = document.createElement('strong');
      titleEl.textContent = `${localizedField(it.title)} (${it.size}×${it.size})`;
      const descEl = document.createElement('span');
      descEl.textContent = localizedField(it.summary);
      card.append(titleEl, descEl);
      card.addEventListener('click', () => {
        $('studyDialog').close();
        loadStudyItem(it);
      });
      list.appendChild(card);
    }
  }

  // QR rendering helper (HexQR is encodeQR directly; use raw matrix -> crisp native SVG)
  function renderQrSvg(container, url) {
    container.textContent = '';
    if (typeof HexQR !== 'function') return;
    try {
      const matrix = HexQR(url, 'raw');
      const n = matrix.length;
      const pad = 2;
      const dim = n + pad * 2;
      const svg = svgEl('svg', { viewBox: `0 0 ${dim} ${dim}`, role: 'img', 'aria-label': 'QR Code' });
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: dim, height: dim, fill: '#ffffff' }));
      let d = '';
      for (let r = 0; r < n; r++) {
        const row = matrix[r];
        for (let c = 0; c < n; c++) {
          if (row[c]) d += `M${c + pad} ${r + pad}h1v1h-1z`;
        }
      }
      svg.appendChild(svgEl('path', { d, fill: '#111111' }));
      container.appendChild(svg);
    } catch {}
  }

  function buildShareUrl() {
    const base = CFG.publicUrl;
    if (mode === 'online' || mode === 'spectate') {
      return `${base}?room=${encodeURIComponent(pvpRoomCode)}`;
    }
    const cur = activeBoardState();
    if (!cur.fromSetup && cur.moves.length === 0 && mode !== 'study') {
      return base;
    }
    const pos = Eng.encodePosition(cur);
    return `${base}#pos=${encodeURIComponent(pos)}`;
  }

  function shareWithFallback(url, anchor) {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator.share({
        title: t('title'),
        text: t('shareText'),
        url
      }).catch(err => {
        if (err && err.name === 'AbortError') return;
        copyText(url, anchor);
      });
      return;
    }
    copyText(url, anchor);
  }

  function copyText(text, anchor) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(t('copied'), anchor)).catch(() => fallbackCopy(text, anchor));
    } else {
      fallbackCopy(text, anchor);
    }
  }

  function fallbackCopy(text, anchor) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast(t('copied'), anchor); } catch {}
    ta.remove();
  }

  // Online P2P helpers
  function closePvp() {
    if (pvpSession) { pvpSession.close(); pvpSession = null; }
    pvpConnected = false;
    pvpConnState = 'idle';
    pvpErrorMsg = '';
    pvpRole = null;
    pvpPendingConsent = null;
    pvpConsentBanner.hidden = true;
    pvpDrawResignBar.hidden = true;
    pvpOppAssistBar.hidden = true;
    pvpOppAssistBar.textContent = '';
    $('pvpActiveBox').hidden = true;
  }

  function pvpErrorText(reason) {
    if (reason === 'roomNotFound') return t('pvpErrRoomNotFound');
    if (reason === 'roomTaken') return t('pvpErrRoomTaken');
    if (reason === 'invalidCode') return t('pvpErrInvalidCode');
    if (reason === 'unsupported') return t('pvpErrUnsupported');
    return t('pvpErrNetwork');
  }

  function broadcastSpectatorState() {
    if (!pvpSession || pvpRole !== 'host') return;
    pvpSession.broadcastSpectators({
      type: 'sync',
      pos: Eng.encodePosition(state),
      rules: pvpRules
    });
  }

  function startPvp(role, code) {
    closePvp();
    cancelAiJob();
    pvpRole = role;
    pvpRoomCode = code;
    pvpMySide = role === 'host' ? Eng.RED : Eng.BLUE;
    mode = role === 'spectator' ? 'spectate' : 'online';
    pvpConnected = false;
    pvpConnState = 'signaling';
    pvpErrorMsg = '';

    const size = Number($('pvpSizeSelect').value) || 11;
    pvpRules = PvP.normalizeRules({ undo: 'consent', assist: $('pvpAssistSelect').value || 'off', assistCap: 4 });
    if (role === 'host') {
      state = Eng.createState({ size, pieRule: true });
      viewPly = null;
    }

    $('pvpActiveBox').hidden = false;
    $('pvpStatusLine').textContent = t('pvpConnecting');
    const roomUrl = `${CFG.publicUrl}?room=${encodeURIComponent(code)}`;
    renderQrSvg($('pvpQrBox'), roomUrl);

    pvpSession = PvP.openSession(role, CFG.id, code, {
      onStatus(stCode, detail) {
        if (stCode === 'signaling' || stCode === 'connecting') {
          pvpConnState = stCode;
          pvpErrorMsg = '';
          $('pvpStatusLine').textContent = t('pvpConnecting');
        } else if (stCode === 'waiting') {
          pvpConnState = 'waiting';
          pvpErrorMsg = '';
          $('pvpStatusLine').textContent = t('pvpWaiting');
        } else if (stCode === 'connected') {
          pvpConnState = 'connected';
          pvpConnected = true;
          pvpErrorMsg = '';
          $('pvpStatusLine').textContent = t('pvpConnected');
          if (role === 'host') {
            pvpSession.send({ type: 'hello', pos: Eng.encodePosition(state), rules: pvpRules });
            broadcastSpectatorState();
          }
          if ($('pvpDialog').open) $('pvpDialog').close();
        } else if (stCode === 'disconnected' || stCode === 'closed') {
          pvpConnState = 'disconnected';
          pvpConnected = false;
          $('pvpStatusLine').textContent = t('pvpDisconnected');
        } else if (stCode === 'error') {
          pvpConnState = 'error';
          pvpConnected = false;
          pvpErrorMsg = pvpErrorText(detail);
          $('pvpStatusLine').textContent = pvpErrorMsg;
          showToast(pvpErrorMsg);
        }
        renderAll();
      },
      onSpectator(peerId, count) {
        pvpSpectators = count || 0;
        if (peerId && role === 'host') {
          pvpSession.sendToSpectator(peerId, { type: 'sync', pos: Eng.encodePosition(state), rules: pvpRules });
        }
        renderStatus();
      },
      onMessage(msg) {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'hello' || msg.type === 'sync') {
          const dec = Eng.decodePosition(msg.pos);
          if (dec) { state = dec; viewPly = null; }
          if (msg.rules) pvpRules = PvP.normalizeRules(msg.rules);
          renderAll();
        } else if (msg.type === 'move' && msg.move) {
          if (Eng.isLegalMove(state, msg.move)) {
            Eng.applyMove(state, msg.move);
            playStoneSound();
            broadcastSpectatorState();
            computeEvalIfNeeded();
            renderAll();
          }
        } else if (msg.type === 'resign') {
          Eng.resign(state, Eng.opponent(effectivePvpSide()));
          broadcastSpectatorState();
          renderAll();
        } else if (msg.type === 'request' && (msg.action === 'undo' || msg.action === 'draw')) {
          pvpPendingConsent = msg;
          pvpConsentText.textContent = msg.action === 'undo'
            ? t('pvpConsentUndo')
            : t('pvpConsentDraw');
          pvpConsentBanner.hidden = false;
        } else if (msg.type === 'response') {
          pvpConsentBanner.hidden = true;
          if (msg.accepted) {
            if (msg.action === 'undo') { Eng.undoMove(state); renderAll(); }
            else if (msg.action === 'draw') { Eng.agreeDraw(state); broadcastSpectatorState(); renderAll(); }
          }
        }
      }
    });
    renderAll();
  }

  // Localization application
  function populateLanguages() {
    languageSelect.textContent = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = t('auto');
    languageSelect.appendChild(autoOpt);
    for (const [code, label] of Object.entries(LANGUAGE_NAMES)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = label;
      languageSelect.appendChild(opt);
    }
    languageSelect.value = langPref;
  }

  function populateLevels() {
    levelSelect.textContent = '';
    for (const lv of CFG.levels) {
      const opt = document.createElement('option');
      opt.value = String(lv);
      opt.textContent = t('lv' + lv);
      levelSelect.appendChild(opt);
    }
    levelSelect.value = String(aiLevel);
  }

  function applyLanguage() {
    currentLang = langPref === 'auto'
      ? detectLanguage(navigator.languages || [], navigator.language)
      : (messages[langPref] ? langPref : 'en');
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('title');

    document.querySelectorAll('[data-text]').forEach(el => {
      const key = el.getAttribute('data-text');
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll('[data-placeholder]').forEach(el => {
      const key = el.getAttribute('data-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });
    if (moveLog) moveLog.dataset.empty = t('moveLogEmpty');
    populateLanguages();
    populateLevels();
    renderAll();
  }

  function applyTheme() {
    document.body.setAttribute('data-theme', theme);
    $('themeSelect').value = theme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'sage' ? '#e7ede8' : '#f4f1e8');
  }

  // Wire UI events
  function bindEvents() {
    languageSelect.addEventListener('change', () => {
      langPref = languageSelect.value;
      saveLocalState();
      applyLanguage();
    });

    levelSelect.addEventListener('change', () => {
      aiLevel = Number(levelSelect.value) || 3;
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
    });

    $('soundToggle').addEventListener('change', e => {
      soundEnabled = !!e.target.checked;
      saveLocalState();
    });

    $('themeSelect').addEventListener('change', e => {
      theme = e.target.value === 'sage' ? 'sage' : 'paper';
      applyTheme();
      saveLocalState();
    });

    helpBtn.addEventListener('click', () => $('helpDialog').showModal());

    quickShareBtn.addEventListener('click', () => {
      const url = buildShareUrl();
      $('shareUrlText').textContent = url;
      renderQrSvg($('shareQrBox'), url);
      $('shareDialog').showModal();
    });

    $('shareNativeBtn').addEventListener('click', e => shareWithFallback(buildShareUrl(), e.currentTarget));
    $('shareCopyLinkBtn').addEventListener('click', e => copyText(buildShareUrl(), e.currentTarget));
    $('shareCopyRecordBtn').addEventListener('click', e => copyText(Eng.encodePosition(activeBoardState()), e.currentTarget));
    if (gameOverShareBtn) {
      gameOverShareBtn.addEventListener('click', e => shareWithFallback(buildShareUrl(), e.currentTarget));
    }

    if ($('errorResetBtn')) $('errorResetBtn').addEventListener('click', resetAllSettings);
    if ($('errorReloadBtn')) $('errorReloadBtn').addEventListener('click', () => { history.go(0); });
    if ($('errorCloseBtn')) $('errorCloseBtn').addEventListener('click', () => {
      if (errorBanner) errorBanner.hidden = true;
    });

    // Global keyboard shortcuts: ? opens Help, Esc closes popups/bars (Ctrl/⌘+S handled by download.js)
    document.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target && e.target.tagName || '').toUpperCase();
      const editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
      if (e.key === 'Escape') {
        if (pvpDrawResignBar && !pvpDrawResignBar.hidden) pvpDrawResignBar.hidden = true;
        return;
      }
      if (editable) return;
      if (e.key === '?') {
        const helpDlg = $('helpDialog');
        if (helpDlg && !helpDlg.open && !document.querySelector('dialog[open]')) {
          e.preventDefault();
          helpDlg.showModal();
        }
      }
    });

    pieSwapBtn.addEventListener('click', () => {
      if (Eng.canSwap(state)) applyAndAdvance({ swap: true, idx: -1 });
    });

    resumeAiBtn.addEventListener('click', () => {
      if (viewPly !== null) {
        while (state.moves.length > viewPly) Eng.undoMove(state);
        state.redoStack = [];
        viewPly = null;
      }
      reviewPaused = false;
      if (state.turn === effectiveHumanSide()) {
        humanSide = Eng.opponent(humanSide);
      }
      scheduleAiMove();
      renderAll();
    });

    backToStudyBtn.addEventListener('click', () => {
      if (!studyReturnSnapshot) return;
      cancelAiJob();
      mode = 'study';
      studyItem = studyReturnSnapshot.item;
      studyStates = studyReturnSnapshot.states;
      studyIdx = studyReturnSnapshot.idx;
      studyReturnSnapshot = null;
      computeEvalIfNeeded();
      renderAll();
    });

    undoBtn.addEventListener('click', () => {
      if (aiThinking || state.moves.length === 0) return;
      if (mode === 'online' && pvpSession) {
        pvpSession.send({ type: 'request', action: 'undo' });
        showToast(t('pvpWaiting'), undoBtn);
        return;
      }
      viewPly = null;
      reviewPaused = true;
      Eng.undoMove(state);
      if (mode === 'ai' && state.moves.length > 0 && state.turn !== effectiveHumanSide()) {
        Eng.undoMove(state);
      }
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
    });

    redoBtn.addEventListener('click', () => {
      if (aiThinking || state.redoStack.length === 0) return;
      viewPly = null;
      Eng.redoMove(state);
      if (mode === 'ai' && state.redoStack.length > 0 && state.turn !== effectiveHumanSide()) {
        Eng.redoMove(state);
      }
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
    });

    swapBtn.addEventListener('click', () => {
      if (aiThinking || mode !== 'ai') return;
      humanSide = Eng.opponent(humanSide);
      reviewPaused = false;
      saveLocalState();
      if (!state.over && state.turn !== effectiveHumanSide()) {
        scheduleAiMove();
      }
      renderAll();
    });

    evalBtn.addEventListener('click', () => {
      if (!canUseEval()) return;
      showEval = !showEval;
      computeEvalIfNeeded();
      renderAll();
    });

    evalSpeedSelect.addEventListener('change', () => {
      evalSpeed = evalSpeedSelect.value || 'deep';
      computeEvalIfNeeded();
      renderAll();
    });

    newGameQuickBtn.addEventListener('click', () => {
      $('ngSizeSelect').value = String(state.size);
      $('ngSideSelect').value = String(humanSide);
      $('ngPieToggle').checked = state.pieRule;
      $('newGameDialog').showModal();
    });

    $('ngCancelBtn').addEventListener('click', () => $('newGameDialog').close());
    $('ngStartBtn').addEventListener('click', () => {
      cancelAiJob();
      closePvp();
      studyReturnSnapshot = null;
      const size = Number($('ngSizeSelect').value) || 11;
      humanSide = Number($('ngSideSelect').value) === Eng.BLUE ? Eng.BLUE : Eng.RED;
      const pieRule = $('ngPieToggle').checked;
      if (mode !== 'local') mode = 'ai';
      state = Eng.createState({ size, pieRule });
      viewPly = null;
      reviewPaused = false;
      $('newGameDialog').close();
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
      if (mode === 'ai' && state.turn !== effectiveHumanSide()) scheduleAiMove();
    });

    menuBtn.addEventListener('click', () => {
      $('localAssistBox').hidden = (mode !== 'local');
      $('localAssistSelect').value = localAssist;
      $('menuDialog').showModal();
    });

    $('modeSoloBtn').addEventListener('click', () => {
      closePvp();
      stopStudyPlay();
      mode = 'ai';
      $('menuDialog').close();
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
      if (!state.over && state.turn !== effectiveHumanSide()) scheduleAiMove();
    });

    $('modeLocalBtn').addEventListener('click', () => {
      closePvp();
      cancelAiJob();
      stopStudyPlay();
      mode = 'local';
      $('localAssistBox').hidden = false;
      $('localAssistSelect').value = localAssist;
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
    });

    $('localAssistSelect').addEventListener('change', e => {
      localAssist = e.target.value;
      if (!canUseEval()) showEval = false;
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
    });

    $('modeOnlineBtn').addEventListener('click', () => {
      $('menuDialog').close();
      $('pvpDialog').showModal();
    });

    $('modeStudyBtn').addEventListener('click', () => {
      $('menuDialog').close();
      renderStudyLibrary();
      $('studyDialog').showModal();
    });

    $('modeSetupBtn').addEventListener('click', () => {
      $('menuDialog').close();
      cancelAiJob();
      closePvp();
      stopStudyPlay();
      setupState = Eng.createState({ size: state.size, pieRule: false, turn: Eng.RED, fromSetup: true });
      setupTool = Eng.RED;
      mode = 'setup';
      showEval = false;
      renderAll();
    });

    $('modeIoBtn').addEventListener('click', () => {
      $('menuDialog').close();
      const cur = activeBoardState();
      $('ioTextArea').value = Eng.encodePosition(cur);
      $('ioStatus').textContent = '';
      $('ioDialog').showModal();
    });

    // Save/Load #ioDialog
    $('ioCopyBtn').addEventListener('click', e => copyText($('ioTextArea').value, e.currentTarget));
    $('ioDownloadBtn').addEventListener('click', e => {
      const txt = $('ioTextArea').value || Eng.encodePosition(activeBoardState());
      const blob = new Blob([txt + '\n'], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.setAttribute('href', url);
      a.setAttribute('download', `${CFG.downloadPrefix}-record.txt`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(t('copied'), e.currentTarget);
    });
    $('ioImportBtn').addEventListener('click', () => {
      const parsed = Eng.decodePosition($('ioTextArea').value);
      if (!parsed) {
        $('ioStatus').textContent = t('ioInvalid');
        return;
      }
      cancelAiJob();
      closePvp();
      stopStudyPlay();
      state = parsed;
      viewPly = null;
      reviewPaused = true;
      if (mode === 'setup' || mode === 'study' || mode === 'online' || mode === 'spectate') mode = 'ai';
      $('ioStatus').textContent = t('ioImported');
      $('ioDialog').close();
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
    });

    // Setup bar events
    $('setupSizeBtn').addEventListener('click', () => {
      const idx = (Eng.SIZES.indexOf(setupState.size) + 1) % Eng.SIZES.length;
      setupState = Eng.createState({ size: Eng.SIZES[idx], pieRule: false, turn: setupState.turn, fromSetup: true });
      renderAll();
    });
    $('setupTurnBtn').addEventListener('click', () => {
      setupState.turn = Eng.opponent(setupState.turn);
      renderAll();
    });
    $('toolRedBtn').addEventListener('click', () => { setupTool = Eng.RED; renderSetupBar(); });
    $('toolBlueBtn').addEventListener('click', () => { setupTool = Eng.BLUE; renderSetupBar(); });
    $('toolEraseBtn').addEventListener('click', () => { setupTool = Eng.EMPTY; renderSetupBar(); });
    $('setupClearBtn').addEventListener('click', () => {
      setupState = Eng.createState({ size: setupState.size, pieRule: false, turn: setupState.turn, fromSetup: true });
      renderAll();
    });
    $('setupCancelBtn').addEventListener('click', () => {
      setupState = null;
      mode = 'ai';
      renderAll();
    });
    $('setupShareBtn').addEventListener('click', () => {
      const url = buildShareUrl();
      $('shareUrlText').textContent = url;
      renderQrSvg($('shareQrBox'), url);
      $('shareDialog').showModal();
    });
    $('setupStartBtn').addEventListener('click', () => {
      state = Eng.cloneState(setupState);
      setupState = null;
      mode = 'ai';
      humanSide = state.turn;
      viewPly = null;
      reviewPaused = false;
      saveLocalState();
      computeEvalIfNeeded();
      renderAll();
    });

    // Study bar events
    $('studySearchInput').addEventListener('input', renderStudyLibrary);
    $('studyFirstBtn').addEventListener('click', () => { stopStudyPlay(); studyIdx = 0; computeEvalIfNeeded(); renderAll(); });
    $('studyPrevBtn').addEventListener('click', () => { stopStudyPlay(); studyIdx = Math.max(0, studyIdx - 1); computeEvalIfNeeded(); renderAll(); });
    $('studyNextBtn').addEventListener('click', () => { stopStudyPlay(); studyIdx = Math.min(studyStates.length - 1, studyIdx + 1); computeEvalIfNeeded(); renderAll(); });
    $('studyPlayBtn').addEventListener('click', () => {
      if (studyPlaying) {
        stopStudyPlay();
      } else {
        studyPlaying = true;
        studyPlayTimer = setInterval(() => {
          if (studyIdx < studyStates.length - 1) {
            studyIdx++;
            computeEvalIfNeeded();
            renderAll();
          } else {
            stopStudyPlay();
            renderAll();
          }
        }, 900);
      }
      renderStudyBar();
    });
    $('studyEvalBtn').addEventListener('click', () => {
      showEval = !showEval;
      computeEvalIfNeeded();
      renderAll();
    });
    $('studyGuessBtn').addEventListener('click', () => {
      studyGuess = !studyGuess;
      $('studyStatus').textContent = studyGuess ? t('guessPrompt') : '';
      renderStudyBar();
    });
    $('studyTakeoverBtn').addEventListener('click', () => {
      stopStudyPlay();
      studyReturnSnapshot = { item: studyItem, states: studyStates, idx: studyIdx };
      state = Eng.cloneState(studyStates[studyIdx]);
      mode = 'ai';
      humanSide = state.turn;
      viewPly = null;
      reviewPaused = false;
      computeEvalIfNeeded();
      renderAll();
    });
    $('studyShareBtn').addEventListener('click', () => {
      const url = buildShareUrl();
      $('shareUrlText').textContent = url;
      renderQrSvg($('shareQrBox'), url);
      $('shareDialog').showModal();
    });
    $('studyListBtn').addEventListener('click', () => {
      stopStudyPlay();
      renderStudyLibrary();
      $('studyDialog').showModal();
    });
    $('studyExitBtn').addEventListener('click', () => {
      stopStudyPlay();
      studyItem = null;
      studyStates = [];
      mode = 'ai';
      renderAll();
    });

    // P2P dialog & banners
    $('pvpCreateBtn').addEventListener('click', () => {
      const code = PvP.generateRoomCode();
      $('pvpCodeInput').value = code;
      startPvp('host', code);
    });
    $('pvpJoinBtn').addEventListener('click', () => {
      const code = PvP.sanitizeRoomCode($('pvpCodeInput').value);
      if (code.length >= 4) startPvp('guest', code);
    });
    $('pvpSpectateBtn').addEventListener('click', () => {
      const code = PvP.sanitizeRoomCode($('pvpCodeInput').value);
      if (code.length >= 4) startPvp('spectator', code);
    });
    $('pvpCopyRoomBtn').addEventListener('click', e => copyText(`${CFG.publicUrl}?room=${encodeURIComponent(pvpRoomCode)}`, e.currentTarget));
    $('pvpCopySpecBtn').addEventListener('click', e => copyText(`${CFG.publicUrl}?spectate=${encodeURIComponent(pvpRoomCode)}`, e.currentTarget));
    $('pvpLeaveBtn').addEventListener('click', () => {
      closePvp();
      mode = 'ai';
      $('pvpDialog').close();
      renderAll();
    });

    pvpRulesBtn.addEventListener('click', () => {
      pvpDrawResignBar.hidden = !pvpDrawResignBar.hidden;
    });
    $('pvpBarCancelBtn').addEventListener('click', () => { pvpDrawResignBar.hidden = true; });
    $('pvpBarDrawBtn').addEventListener('click', () => {
      pvpDrawResignBar.hidden = true;
      if (pvpSession) {
        pvpSession.send({ type: 'request', action: 'draw' });
        showToast(t('pvpWaiting'), pvpRulesBtn);
      }
    });
    $('pvpBarResignBtn').addEventListener('click', () => {
      pvpDrawResignBar.hidden = true;
      Eng.resign(state, effectivePvpSide());
      if (pvpSession) {
        pvpSession.send({ type: 'resign' });
        broadcastSpectatorState();
      }
      renderAll();
    });

    pvpAcceptBtn.addEventListener('click', () => {
      if (!pvpPendingConsent || !pvpSession) return;
      const req = pvpPendingConsent;
      pvpPendingConsent = null;
      pvpConsentBanner.hidden = true;
      pvpSession.send({ type: 'response', action: req.action, accepted: true });
      if (req.action === 'undo') Eng.undoMove(state);
      else if (req.action === 'draw') { Eng.agreeDraw(state); broadcastSpectatorState(); }
      renderAll();
    });
    pvpDeclineBtn.addEventListener('click', () => {
      if (!pvpPendingConsent || !pvpSession) return;
      const req = pvpPendingConsent;
      pvpPendingConsent = null;
      pvpConsentBanner.hidden = true;
      pvpSession.send({ type: 'response', action: req.action, accepted: false });
    });
  }

  function handleUrlParams() {
    const params = new URLSearchParams(location.search);
    const qLang = params.get('lang');
    if (qLang && messages[qLang]) langPref = qLang;

    const hash = location.hash ? location.hash.slice(1) : '';
    if (hash) {
      const hp = new URLSearchParams(hash);
      const pos = hp.get('pos');
      if (pos) {
        const dec = Eng.decodePosition(pos);
        if (dec) {
          state = dec;
          mode = 'ai';
          humanSide = state.turn;
          viewPly = null;
        }
      }
    }

    const room = params.get('room');
    const spec = params.get('spectate');
    if (room && PvP.sanitizeRoomCode(room).length >= 4) {
      $('pvpCodeInput').value = PvP.sanitizeRoomCode(room);
      startPvp('guest', PvP.sanitizeRoomCode(room));
    } else if (spec && PvP.sanitizeRoomCode(spec).length >= 4) {
      $('pvpCodeInput').value = PvP.sanitizeRoomCode(spec);
      startPvp('spectator', PvP.sanitizeRoomCode(spec));
    }
  }

  // Global error escape hatch (never leave a blank/stuck screen)
  window.addEventListener('error', e => showErrorBanner(e && (e.error || e.message)));
  window.addEventListener('unhandledrejection', e => showErrorBanner(e && e.reason));
  window.hexCanApplyUpdate = () => mode !== 'online' && mode !== 'spectate' && mode !== 'setup' && state.moves.length === 0;

  // Boot
  loadLocalState();
  handleUrlParams();
  applyTheme();
  $('soundToggle').checked = soundEnabled;
  if (typeof RELEASE !== 'undefined') $('version').textContent = RELEASE;
  bindEvents();
  applyLanguage();
})();
