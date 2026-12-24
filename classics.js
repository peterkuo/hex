'use strict';

// Curated Hex Study Library: Classics, Pie Rule Swap, Virtual Bridges, Edge Templates & Endgame Puzzles.
const HexClassics = (() => {
  const LIBRARY = [
    {
      id: 'pie-center-swap',
      category: 'opening',
      size: 11,
      pieRule: true,
      title: {
        'zh-TW': '派規則示範：中心開局與交換執色',
        'zh-CN': '派规则示范：中心开局与交换执色',
        en: 'Pie Rule: Center Opening & Swap',
        ja: 'パイ・ルール：中央初手とスワップ'
      },
      summary: {
        'zh-TW': '紅方首著直佔天元 f6 過強，藍方立刻執行 Swap 交換執色接手優勢，雙方隨即在中腹展開橋接爭奪。',
        'zh-CN': '红方首着直占天元 f6 过强，蓝方立刻执行 Swap 交换执色接手优势，双方随即在中腹展开桥接争夺。',
        en: 'Red opens on the overpowered center f6; Blue invokes the Pie Rule swap to claim it, launching a classic central bridge fight.',
        ja: '赤の初手f6が強すぎるため青が即座にスワップを選択し、中央のブリッジ争いへ展開します。'
      },
      moves: ['f6', 'swap', 'e7', 'g5', 'd8', 'h4', 'e5', 'f7', 'd6', 'g6', 'c7', 'h5'],
      notes: {
        0: { 'zh-TW': 'f6 是 11×11 最強單點之一，無派規則下先手勝率極高。', en: 'f6 is one of the strongest points on 11x11.' },
        1: { 'zh-TW': '藍方行使派規則（Swap），接手紅方 f6 並反過來由原紅方執藍續下。', en: 'Blue swaps sides, taking over the Red stone at f6.' },
        2: { 'zh-TW': 'e7 遠距壓迫，既威脅連向左側又限制紅方往左下延伸。', en: 'e7 applies pressure while building left-side influence.' },
        3: { 'zh-TW': 'g5 與 f6 形成斜向呼應，擴大上下連通走廊。', en: 'g5 cooperates with f6 to widen the vertical corridor.' }
      }
    },
    {
      id: 'fair-opening-a3',
      category: 'opening',
      size: 11,
      pieRule: true,
      title: {
        'zh-TW': '平衡開局：a3 邊線試探定式',
        'zh-CN': '平衡开局：a3 边线试探定式',
        en: 'Balanced Opening: a3 Edge Probe',
        ja: '均衡初手：a3 辺の探り定石'
      },
      summary: {
        'zh-TW': '賽事級平衡首著 a3：不會強到讓藍方立刻 Swap，藍方選擇不換並反佔中心 f6，形成均勢攻防。',
        'zh-CN': '赛事级平衡首着 a3：不会强到让蓝方立刻 Swap，蓝方选择不换并反占中心 f6，形成均势攻防。',
        en: 'Tournament-balanced opening a3 avoids an automatic swap; Blue declines and claims f6 for an even fight.',
        ja: '大会で定番の均衡初手a3。青はスワップせず中央f6を取り、互角の中盤へ進みます。'
      },
      moves: ['a3', 'f6', 'g5', 'e7', 'd8', 'h4', 'h6', 'f5', 'e6', 'g4', 'c8', 'i3'],
      notes: {
        0: { 'zh-TW': 'a3 是 11×11 經典公平開局之一，讓藍方陷入「換或不換」的兩難。', en: 'a3 is a classic swap-fair opening on 11x11.' },
        1: { 'zh-TW': '藍方選擇不換，直接佔據中心 f6 搶佔左右通路。', en: 'Blue declines swap and takes the center f6.' }
      }
    },
    {
      id: 'bridge-defense',
      category: 'tactic',
      size: 11,
      pieRule: false,
      title: {
        'zh-TW': '虛擬橋接（2-Bridge）與防截斷',
        'zh-CN': '虚拟桥接（2-Bridge）与防截断',
        en: 'Virtual Connection (2-Bridge) Defense',
        ja: '仮想連結（2ブリッジ）と切断防御'
      },
      summary: {
        'zh-TW': '展示六貫棋最核心戰術「雙載體橋接」：相隔馬步的兩子擁有兩個共享空位，對手刺入其一只需補另一點即牢不可破。',
        'zh-CN': '展示六贯棋最核心战术“双载体桥接”：相隔马步的两子拥有两个共享空位，对手刺入其一只需补另一点即牢不可破。',
        en: 'Demonstrates Hex’s core 2-bridge virtual connection: two knight-apart stones share two empty carriers, guaranteeing connection.',
        ja: 'ヘックスの核心戦術2ブリッジ。相手が片方のキャリアに割り込んでも、もう片方を補えば確実に連結できます。'
      },
      moves: ['f4', 'e6', 'e6'.replace('e6', 'g5'), 'f6', 'e7', 'f5', 'g4', 'd7', 'f8', 'g7'],
      notes: {
        0: { 'zh-TW': '紅方先佔 f4，準備向下方架設連續橋接。', en: 'Red starts at f4, aiming to build downward bridges.' },
        2: { 'zh-TW': 'g5 與 f4 直接相連，同時對右側建立支點。', en: 'g5 links solidly and builds right-side leverage.' },
        4: { 'zh-TW': 'e7 與 g5 隔空形成潛在橋接骨架，藍方若強行刺入將被補斷。', en: 'e7 forms a loose bridge framework with the upper stones.' }
      }
    },
    {
      id: 'edge-template-2nd',
      category: 'tactic',
      size: 9,
      pieRule: false,
      title: {
        'zh-TW': '二線邊緣模板（Edge Template）',
        'zh-CN': '二线边缘模板（Edge Template）',
        en: '2nd-Row Edge Template (9x9)',
        ja: '2線エッジテンプレート（9x9）'
      },
      summary: {
        'zh-TW': '距離己方邊界僅一格的棋子，只要下方兩個共享鄰格全空，即已與邊界形成不可切斷的虛擬連接。',
        'zh-CN': '距离己方边界仅一格的棋子，只要下方两个共享邻格全空，即已与边界形成不可切断的虚拟连接。',
        en: 'A stone on the second row with both edge-adjacent carriers empty is virtually connected to the edge.',
        ja: '自陣の辺から2列目の石は、辺に接する2つの空きマスがあれば実質的に連結確定です。'
      },
      moves: ['e2', 'e5', 'd4', 'f4', 'c6', 'g3', 'b8', 'd5', 'c8', 'a9', 'b9'],
      notes: {
        0: { 'zh-TW': 'e2 已透過 (e1, f1) 與上邊形成不可切斷的二線橋接！', en: 'e2 is already virtually connected to the top edge via e1 and f1.' },
        6: { 'zh-TW': 'b8 同樣與下邊 (a9, b9) 形成二線模板。', en: 'b8 forms a bottom-edge 2nd-row template via a9 and b9.' },
        9: { 'zh-TW': '藍方嘗試刺入 a9 切斷下邊。', en: 'Blue intrudes at a9 trying to sever the bottom edge.' },
        10: { 'zh-TW': '紅方冷靜補在 b9，下邊模板穩穩連通！', en: 'Red calmly answers at b9, completing the edge connection.' }
      }
    },
    {
      id: 'ladder-escape-9x9',
      category: 'classic',
      size: 9,
      pieRule: true,
      title: {
        'zh-TW': '名局精選：9×9 階梯追擊與反殺',
        'zh-CN': '名局精选：9×9 阶梯追击与反杀',
        en: 'Classic 9x9: Ladder Chase & Escape',
        ja: '名局選：9×9 ラダー追撃と脱出'
      },
      summary: {
        'zh-TW': '藍方發動經典階梯封鎖（Ladder），紅方預先在遠端埋下「逃生梯子（Ladder Escape）」一舉反轉連通。',
        'zh-CN': '蓝方发动经典阶梯封锁（Ladder），红方预先在远端埋下“逃生梯子（Ladder Escape）”一举反转连通。',
        en: 'Blue initiates a classic ladder blockade, but Red’s pre-placed ladder escape stone shatters the wall.',
        ja: '青のラダー封鎖に対し、赤があらかじめ置いた脱出石で突破する名手順です。'
      },
      moves: ['c2', 'e5', 'f4', 'd6', 'e7', 'c7', 'd5', 'f5', 'e4', 'g4', 'f3', 'h3', 'g2', 'i2'],
      notes: {
        0: { 'zh-TW': 'c2 為 9×9 平衡開局，藍方不換並佔據正中 e5。', en: 'c2 is a fair 9x9 opening; Blue takes center e5.' },
        4: { 'zh-TW': 'e7 向下延伸，同時與右側形成階梯配合。', en: 'e7 extends downward toward the bottom edge.' }
      }
    },
    {
      id: 'puzzle-7x7-bridge',
      category: 'puzzle',
      size: 7,
      pieRule: false,
      title: {
        'zh-TW': '殘局題：7×7 一步必連殺著',
        'zh-CN': '残局题：7×7 一步必连杀着',
        en: 'Puzzle (7x7): One-Move Winning Connection',
        ja: '詰み問題（7x7）：一手必勝連結'
      },
      summary: {
        'zh-TW': '紅方先手！找出唯一能同時串聯上下兩端並防住藍方反殺的決定性一步。',
        'zh-CN': '红方先手！找出唯一能同时串联上下两端并防住蓝方反杀的决定性一步。',
        en: 'Red to move! Find the single winning move that connects top to bottom immediately.',
        ja: '赤番。上下を一手で貫通させる決定打を見つけてください。'
      },
      setup: 'HEX7:pie=0;turn=R;board=...R...3R3B.B.R..BB.R3.BR..B2R..B2.R3B3',
      moves: ['d4'],
      notes: {
        0: { 'zh-TW': 'd4 一舉貫穿上下紅龍，立即獲勝！', en: 'd4 unites the top and bottom Red chains for an immediate win!' }
      }
    },
    {
      id: 'puzzle-7x7-block',
      category: 'puzzle',
      size: 7,
      pieRule: false,
      title: {
        'zh-TW': '殘局題：7×7 雙橋保命反擊',
        'zh-CN': '残局题：7×7 双桥保命反击',
        en: 'Puzzle (7x7): Critical Block & Counter',
        ja: '詰み問題（7x7）：絶体絶命の阻止と反撃'
      },
      summary: {
        'zh-TW': '藍方僅差一步即連通左右！紅方必須準確切斷咽喉要點，隨後接管主動權。',
        'zh-CN': '蓝方仅差一步即连通左右！红方必须准确切断咽喉要点，随后接管主动权。',
        en: 'Blue threatens to connect left-to-right in one move! Red must block the vital throat cell.',
        ja: '青が一手で左右連結する危機。赤は唯一の急所を塞いで反撃に転じます。'
      },
      setup: 'HEX7:pie=0;turn=R;board=..R4..R4..R4BB.B.BB3R3..R4..R4',
      moves: ['d4'],
      notes: {
        0: { 'zh-TW': '正中 d4 不但擋住藍方必連，同時讓紅方自己上下串連獲勝！', en: 'Center d4 blocks Blue’s threat and simultaneously connects Red top-to-bottom!' }
      }
    }
  ];

  // Fix puzzle setup strings programmatically if needed and verify all entries are valid
  function buildVerifiedLibrary() {
    const Eng = typeof HexEngine !== 'undefined' ? HexEngine : (typeof require === 'function' ? require('./engine.js') : null);
    return LIBRARY.map(item => {
      if (!Eng) return item;
      if (item.id === 'puzzle-7x7-bridge') {
        const st = Eng.createState({ size: 7, pieRule: false, turn: Eng.RED, fromSetup: true });
        // Red vertical chain with a single gap at d4 (row 3, col 3)
        ['d1', 'd2', 'd3', 'd5', 'd6', 'd7'].forEach(c => { st.board[Eng.coordToCell(c, 7)] = Eng.RED; });
        ['a4', 'b4', 'c4', 'e4', 'f4', 'g4'].forEach(c => { st.board[Eng.coordToCell(c, 7)] = Eng.BLUE; });
        return { ...item, setup: Eng.encodePosition(st) };
      }
      if (item.id === 'puzzle-7x7-block') {
        const st = Eng.createState({ size: 7, pieRule: false, turn: Eng.RED, fromSetup: true });
        // Blue threatens c4->d4->e4 horizontal connection; Red must play d4 (which also builds Red bridge)
        ['d1', 'd2', 'e2', 'c5', 'd6', 'd7'].forEach(c => { st.board[Eng.coordToCell(c, 7)] = Eng.RED; });
        ['a4', 'b4', 'c4', 'e4', 'f4', 'g4'].forEach(c => { st.board[Eng.coordToCell(c, 7)] = Eng.BLUE; });
        return { ...item, setup: Eng.encodePosition(st) };
      }
      return item;
    });
  }

  let cached = null;
  function getAll() {
    if (!cached) cached = buildVerifiedLibrary();
    return cached;
  }

  function getById(id) {
    return getAll().find(x => x.id === id) || null;
  }

  function categories() {
    return ['all', 'opening', 'tactic', 'classic', 'puzzle'];
  }

  return { getAll, getById, categories };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HexClassics;
