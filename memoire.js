// =====================================================================
// Éducajeux — Jeux de mémoire (dans la Zone de détente, onglet Mémoire)
// Pensés pour les enfants qui ont des difficultés de mémoire :
// on commence très facile, le niveau monte doucement après des réussites,
// jamais de « perdu », des indices et des boutons Plus facile / Plus difficile.
//   🃏 Paires          — mémoire visuelle (avec thèmes éducatifs)
//   🎵 Répète la suite — mémoire de travail / séquences (sons + couleurs)
//   🙈 Qui a disparu ? — attention et mémoire visuelle
//   📍 Où était-il ?   — mémoire des positions
// La progression est sauvegardée dans le profil de chaque enfant.
// =====================================================================

let memoryTimers = [];
function memT(fn, ms) { memoryTimers.push(setTimeout(fn, ms)); }
function memClear() { memoryTimers.forEach(clearTimeout); memoryTimers = []; }

function memProg() {
  const p = currentProfile();
  return Object.assign({ pairsLevel: 1, pairsTheme: 'animaux', peek: true, simonBest: 0, missingLevel: 1, whereLevel: 1 }, (p && p.memory) || {});
}
function memSave(changes) {
  const m = Object.assign(memProg(), changes);
  updateCurrentProfile({ memory: m });
  return m;
}
function memLittle() { return state.age === '5'; }
function memShuffle(a) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
function memSay(t) { speakText(t, true, memLittle() ? 0.85 : 0.95); }
function memLevelBar(level, max, onEasier, onHarder) {
  return `<div class="mem-level">
    <button class="mem-lvl-btn" onclick="${onEasier}" ${level <= 1 ? 'disabled' : ''}>◀ Plus facile</button>
    <span>Niveau <b>${level}</b> / ${max}</span>
    <button class="mem-lvl-btn" onclick="${onHarder}" ${level >= max ? 'disabled' : ''}>Plus difficile ▶</button>
  </div>`;
}

const MEM_GAMES = [
  { id: 'pairs', label: '🃏 Paires' },
  { id: 'simon', label: '🎵 Répète la suite' },
  { id: 'missing', label: '🙈 Qui a disparu ?' },
  { id: 'where', label: '📍 Où était-il ?' }
];

function renderRelaxMemory() {
  const g = state.memoryGame || 'pairs';
  return `
    <div style="text-align:center;">
      <div class="piano-songs mem-tabs">
        ${MEM_GAMES.map(x => `<button class="relax-tab ${g === x.id ? 'active' : ''}" onclick="switchMemoryGame('${x.id}')">${x.label}</button>`).join('')}
      </div>
      <div id="memStage">${({ pairs: renderPairs, simon: renderSimon, missing: renderMissing, where: renderWhere })[g]()}</div>
    </div>`;
}
function switchMemoryGame(id) {
  memClear();
  state.memoryGame = id;
  // Redraw only the memory area (no page jump, the break clock keeps running)
  const box = document.getElementById('relaxStage');
  if (box && state.currentScreen === 'relax' && state.relaxMode === 'memory') {
    box.innerHTML = renderRelaxMemory();
    setTimeout(initMemory, 0);
  } else renderScreen('relax');
}
function initMemory() { memClear(); ({ pairs: initPairs, simon: initSimon, missing: initMissing, where: initWhere })[state.memoryGame || 'pairs'](); }

// ---------------------------------------------------------------------
// 🃏 Paires — niveaux de 3 à 12 paires, thèmes, cartes montrées au début, indice
// ---------------------------------------------------------------------
const PAIR_LEVELS = [3, 4, 5, 6, 8, 10, 12];
const MEM_ANIMALS = ['🐶', '🐱', '🐰', '🦊', '🐻', '🐼', '🐸', '🐵', '🦁', '🐯', '🐮', '🐷', '🐔', '🦉', '🐢', '🐬', '🦋', '🐞'];
const MEM_THINGS = ['🍎', '🍌', '🍓', '🍉', '🍇', '🥕', '🚗', '🚀', '⚽', '🎈', '🌈', '⭐', '🌸', '🍁', '🎁', '☂️', '🎸', '🏠'];
const PAIR_THEMES = [
  { id: 'animaux', label: '🐶 Animaux' },
  { id: 'objets', label: '🍎 Objets' },
  { id: 'lettres', label: '🔤 A ↔ a' },
  { id: 'nombres', label: '🔢 Nombres', little: true },
  { id: 'calculs', label: '✖️ Multiplications', big: true }
];
let pairCards = [];
let pairOpen = [];
let pairMoves = 0;
let pairLock = false;

function pairDots(n) { const rows = []; for (let i = 0; i < n; i += 5) rows.push('●'.repeat(Math.min(5, n - i))); return `<span class="mem-dots">${rows.join('<br>')}</span>`; }
function buildPairDeck(theme, pairs) {
  // Each card: { pid: pair id, face: html }
  if (theme === 'lettres') {
    return memShuffle('ABDEFGHLMNQRT'.split('')).slice(0, pairs)
      .flatMap(L => [{ pid: L, face: `<span class="mem-txt">${L}</span>` }, { pid: L, face: `<span class="mem-txt">${L.toLowerCase()}</span>` }]);
  }
  if (theme === 'nombres') {
    return memShuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, pairs)
      .flatMap(n => [{ pid: n, face: `<span class="mem-txt">${n}</span>` }, { pid: n, face: pairDots(n) }]);
  }
  if (theme === 'calculs') {
    const used = new Set(), facts = [];
    while (facts.length < pairs) {
      const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8);
      if (used.has(a * b)) continue;
      used.add(a * b); facts.push([a, b]);
    }
    return facts.flatMap(([a, b]) => [{ pid: a * b, face: `<span class="mem-txt sm">${a}×${b}</span>` }, { pid: a * b, face: `<span class="mem-txt">${a * b}</span>` }]);
  }
  const pool = theme === 'objets' ? MEM_THINGS : MEM_ANIMALS;
  return memShuffle(pool).slice(0, pairs).flatMap(e => [{ pid: e, face: e }, { pid: e, face: e }]);
}

function renderPairs() {
  const m = memProg();
  const themes = PAIR_THEMES.filter(t => (memLittle() ? !t.big : !t.little));
  if (!themes.some(t => t.id === m.pairsTheme)) m.pairsTheme = 'animaux';
  const intro = 'Retourne deux cartes. Trouve les cartes qui vont ensemble !';
  if (memLittle()) setTimeout(() => memSay(intro), 500);
  return `
    <p class="relax-intro">${intro} ${getAudioButtonHtml(intro)}</p>
    <div class="mem-themes">${themes.map(t => `<button class="mem-chip ${m.pairsTheme === t.id ? 'active' : ''}" onclick="setPairsTheme('${t.id}')">${t.label}</button>`).join('')}</div>
    ${memLevelBar(m.pairsLevel, PAIR_LEVELS.length, 'changePairsLevel(-1)', 'changePairsLevel(1)')}
    <div class="bubble-stats">🔄 Coups : <span id="memoryMoves">0</span> &nbsp; ✅ Paires : <span id="memoryPairs">0</span> / <span id="memoryTotal">${PAIR_LEVELS[m.pairsLevel - 1]}</span></div>
    <div id="memoryGrid" class="memory-grid"></div>
    <div class="mem-actions">
      <button class="btn btn-secondary" onclick="pairHint()">💡 Indice</button>
      <button class="btn btn-secondary" onclick="initPairs()">🔀 Nouvelle partie</button>
      <label class="mem-check"><input type="checkbox" ${m.peek ? 'checked' : ''} onchange="memSave({ peek: this.checked })"> 👀 Voir les cartes au début</label>
    </div>`;
}
function setPairsTheme(id) { memSave({ pairsTheme: id }); switchMemoryGame('pairs'); }
function changePairsLevel(d) {
  const m = memProg();
  memSave({ pairsLevel: Math.max(1, Math.min(PAIR_LEVELS.length, m.pairsLevel + d)) });
  switchMemoryGame('pairs');
}
function initPairs() {
  memClear();
  const m = memProg();
  const pairs = PAIR_LEVELS[m.pairsLevel - 1];
  pairCards = memShuffle(buildPairDeck(m.pairsTheme, pairs)).map((c, i) => Object.assign(c, { id: i, found: false }));
  pairOpen = []; pairMoves = 0; pairLock = false;
  const grid = document.getElementById('memoryGrid');
  if (!grid) return;
  const n = pairCards.length;
  const cols = n <= 6 ? 3 : n <= 8 ? 4 : n <= 10 ? 5 : n <= 16 ? 4 : n <= 20 ? 5 : 6;
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  grid.style.maxWidth = (cols * 110) + 'px';
  grid.innerHTML = pairCards.map(c => `
    <button class="memory-card" id="mc${c.id}" onclick="flipPair(${c.id})">
      <span class="mc-inner"><span class="mc-front">❓</span><span class="mc-back">${c.face}</span></span>
    </button>`).join('');
  const tot = document.getElementById('memoryTotal'); if (tot) tot.textContent = pairCards.length / 2;
  updatePairStats();
  if (m.peek) {
    // Show every card for a moment: easier start for kids who need it
    pairLock = true;
    memT(() => document.querySelectorAll('.memory-card').forEach(c => c.classList.add('flipped')), 300);
    memT(() => { document.querySelectorAll('.memory-card').forEach(c => c.classList.remove('flipped')); pairLock = false; }, 1800 + pairs * 450);
  }
}
function updatePairStats() {
  const mv = document.getElementById('memoryMoves'), p = document.getElementById('memoryPairs');
  if (mv) mv.textContent = pairMoves;
  if (p) p.textContent = pairCards.filter(c => c.found).length / 2;
}
function flipPair(id) {
  const card = pairCards[id];
  if (pairLock || card.found || pairOpen.includes(id)) return;
  document.getElementById('mc' + id).classList.add('flipped');
  playPopSound(500, 0.08);
  pairOpen.push(id);
  if (pairOpen.length < 2) return;
  pairMoves++;
  const [a, b] = pairOpen.map(i => pairCards[i]);
  if (a.pid === b.pid) {
    a.found = b.found = true;
    pairOpen = [];
    memT(() => { [a, b].forEach(c => document.getElementById('mc' + c.id)?.classList.add('found')); playPopSound(880, 0.2, 'triangle'); }, 250);
    updatePairStats();
    if (pairCards.every(c => c.found)) pairsWon();
  } else {
    pairLock = true;
    updatePairStats();
    memT(() => {
      pairOpen.forEach(i => document.getElementById('mc' + i)?.classList.remove('flipped'));
      pairOpen = []; pairLock = false;
    }, memLittle() ? 1300 : 1000);
  }
}
function pairsWon() {
  const m = memProg(), pairs = pairCards.length / 2;
  const levelUp = pairMoves <= pairs * 2 && m.pairsLevel < PAIR_LEVELS.length;
  if (levelUp) memSave({ pairsLevel: m.pairsLevel + 1 });
  memT(() => {
    playWinJingle(); playConfetti();
    const msg = levelUp ? `Bravo ! Toutes les paires en ${pairMoves} coups ! Niveau suivant !` : `Bravo ! Toutes les paires en ${pairMoves} coups !`;
    memSay(msg); showRelaxToast('🎉 ' + msg);
  }, 600);
  memT(() => { if (state.memoryGame === 'pairs' && document.getElementById('memoryGrid')) switchMemoryGame('pairs'); }, 4500);
}
function pairHint() {
  if (pairLock) return;
  const left = pairCards.filter(c => !c.found && !pairOpen.includes(c.id));
  const first = pairOpen.length === 1 ? pairCards[pairOpen[0]] : left[0];
  if (!first) return;
  const mate = pairCards.find(c => c.pid === first.pid && c.id !== first.id && !c.found);
  [first, mate].forEach(c => c && document.getElementById('mc' + c.id)?.classList.add('hint'));
  memT(() => document.querySelectorAll('.memory-card.hint').forEach(c => c.classList.remove('hint')), 1500);
}

// ---------------------------------------------------------------------
// 🎵 Répète la suite (type Simon) — on regarde, on écoute, on répète
// Jamais perdu : en cas d'erreur, on revoit la même suite.
// ---------------------------------------------------------------------
const SIMON_PADS = [
  { e: '🐸', c: '#69DB7C', f: 261.63 }, { e: '🐥', c: '#FFD43B', f: 329.63 },
  { e: '🐳', c: '#4DABF7', f: 392.0 }, { e: '🐞', c: '#FF6B6B', f: 523.25 }
];
let simonSeq = [];
let simonPos = 0;
let simonPlaying = false;
let simonMisses = 0;

function renderSimon() {
  const m = memProg();
  const intro = 'Regarde et écoute les animaux, puis touche-les dans le même ordre !';
  if (memLittle()) setTimeout(() => memSay(intro), 500);
  return `
    <p class="relax-intro">${intro} ${getAudioButtonHtml(intro)}</p>
    <div class="bubble-stats">🔢 Suite : <span id="simonLen">0</span> &nbsp; 🏆 Record : <span id="simonBest">${m.simonBest}</span></div>
    <div id="simonMsg" class="read-feedback" style="min-height:2.2rem;"></div>
    <div class="simon-grid">
      ${SIMON_PADS.map((p, i) => `<button class="simon-pad" id="sp${i}" style="--pad:${p.c}" onpointerdown="simonPress(${i}, event)">${p.e}</button>`).join('')}
    </div>
    <div class="mem-actions">
      <button class="btn btn-primary" onclick="simonStart()">▶️ Commencer</button>
      <button class="btn btn-secondary" onclick="simonReplay()">🔁 Revoir la suite</button>
    </div>`;
}
function initSimon() { simonSeq = []; simonPos = 0; simonPlaying = false; simonMsg('Touche ▶️ Commencer !'); }
function simonMsg(t) { const el = document.getElementById('simonMsg'); if (el) el.textContent = t; }
function simonFlash(i, ms) {
  const pad = document.getElementById('sp' + i);
  if (pad) { pad.classList.add('lit'); memT(() => pad.classList.remove('lit'), ms); }
  playNote(SIMON_PADS[i].f);
}
function simonShow() {
  simonPlaying = true; simonPos = 0;
  const on = memLittle() ? 750 : 550, gap = memLittle() ? 350 : 250;
  simonMsg('👀 Regarde bien…');
  const len = document.getElementById('simonLen'); if (len) len.textContent = simonSeq.length;
  simonSeq.forEach((p, k) => memT(() => simonFlash(p, on), 700 + k * (on + gap)));
  memT(() => { simonPlaying = false; simonMsg('À toi !'); }, 700 + simonSeq.length * (on + gap));
}
function simonStart() {
  memClear();
  const start = memLittle() ? 2 : 3;
  simonSeq = Array.from({ length: start }, () => Math.floor(Math.random() * 4));
  simonMisses = 0;
  simonShow();
}
function simonReplay() { if (simonSeq.length && !simonPlaying) simonShow(); }
function simonPress(i, e) {
  if (e) e.preventDefault();
  if (simonPlaying) return;
  simonFlash(i, 250);
  if (!simonSeq.length) return;
  if (simonSeq[simonPos] === i) {
    simonPos++;
    if (simonPos === simonSeq.length) {
      const m = memProg();
      if (simonSeq.length > m.simonBest) { memSave({ simonBest: simonSeq.length }); const b = document.getElementById('simonBest'); if (b) b.textContent = simonSeq.length; }
      simonMisses = 0;
      simonPlaying = true;
      simonMsg(`🎉 Bravo ! Suite de ${simonSeq.length} !`);
      if (simonSeq.length % 3 === 0) playWinJingle();
      simonSeq.push(Math.floor(Math.random() * 4));
      memT(simonShow, 1300);
    }
  } else {
    simonMisses++;
    simonPlaying = true;
    // Gentle: never game over. After two misses the sequence gets one shorter.
    if (simonMisses >= 2 && simonSeq.length > (memLittle() ? 2 : 3)) { simonSeq.pop(); simonMisses = 0; }
    simonMsg('Oups ! On regarde encore une fois.');
    memSay('Oups ! On regarde encore une fois.');
    memT(simonShow, 1500);
  }
}

// ---------------------------------------------------------------------
// 🙈 Qui a disparu ? — regarde les objets, un objet disparaît, lequel ?
// ---------------------------------------------------------------------
const MISSING_POOL = ['🍎', '🍌', '🚗', '⚽', '🎈', '🐶', '🐱', '⭐', '🌸', '🍦', '🧸', '🎁', '🚀', '🐢', '🍓', '🦋', '🎸', '☂️', '🍪', '🐟', '🏀', '🥕', '🐸', '🌈'];
let missingItems = [];
let missingGone = null;
let missingStreak = 0;
let missingBusy = false;

function missingCount() { const L = memProg().missingLevel; return Math.min(8, (memLittle() ? 2 : 3) + L); }
function renderMissing() {
  const m = memProg();
  return `
    ${memLevelBar(m.missingLevel, 6, 'changeMissingLevel(-1)', 'changeMissingLevel(1)')}
    <div id="missingMsg" class="question-text" style="justify-content:center; display:flex; font-size:1.5rem;"></div>
    <div id="missingRow" class="missing-row"></div>
    <div id="missingOpts" class="answers-grid" style="grid-template-columns:repeat(4,1fr); max-width:480px; margin:1rem auto 0;"></div>
    <div class="mem-actions"><button class="btn btn-secondary" onclick="initMissing()">🔀 Nouvelle manche</button></div>`;
}
function changeMissingLevel(d) { const m = memProg(); memSave({ missingLevel: Math.max(1, Math.min(6, m.missingLevel + d)) }); missingStreak = 0; switchMemoryGame('missing'); }
function initMissing() {
  memClear();
  missingBusy = true;
  const n = missingCount();
  missingItems = memShuffle(MISSING_POOL).slice(0, n);
  missingGone = missingItems[Math.floor(Math.random() * n)];
  const row = document.getElementById('missingRow'), opts = document.getElementById('missingOpts'), msg = document.getElementById('missingMsg');
  if (!row) return;
  opts.innerHTML = '';
  msg.textContent = '👀 Regarde bien et retiens !';
  memSay('Regarde bien et retiens !');
  row.innerHTML = missingItems.map(e => `<span class="missing-item">${e}</span>`).join('');
  const look = (2500 + n * 800) * (memLittle() ? 1.3 : 1);
  memT(() => { msg.textContent = '🙈 Ferme les yeux…'; row.innerHTML = '<span class="missing-curtain">🙈</span>'; }, look);
  memT(() => {
    const level = memProg().missingLevel;
    // easy levels keep the same places with an empty spot; harder levels mix them
    const shown = level <= 3 ? missingItems.map(e => (e === missingGone ? null : e)) : memShuffle(missingItems.filter(e => e !== missingGone));
    row.innerHTML = shown.map(e => e ? `<span class="missing-item">${e}</span>` : `<span class="missing-item empty">?</span>`).join('');
    msg.textContent = 'Qui a disparu ?';
    memSay('Qui a disparu ?');
    const wrong = memShuffle(MISSING_POOL.filter(e => !missingItems.includes(e))).slice(0, 2);
    const others = memShuffle(missingItems.filter(e => e !== missingGone)).slice(0, 1);
    opts.innerHTML = memShuffle([missingGone, ...wrong, ...others]).map(e => `<button class="btn btn-primary answer-btn read-opt-picture" onclick="pickMissing(this, '${e}')">${e}</button>`).join('');
    missingBusy = false;
  }, look + 1300);
}
function pickMissing(btn, e) {
  if (missingBusy) return;
  missingBusy = true;
  const msg = document.getElementById('missingMsg'), row = document.getElementById('missingRow');
  if (e === missingGone) {
    highlightAnswer(btn, true);
    playWinJingle();
    missingStreak++;
    let txt = 'Bravo ! Tu as trouvé !';
    if (missingStreak >= 2 && memProg().missingLevel < 6) { memSave({ missingLevel: memProg().missingLevel + 1 }); missingStreak = 0; txt += ' Niveau suivant !'; }
    msg.textContent = '🎉 ' + txt; memSay(txt);
    memT(() => switchMemoryGame('missing'), 2600);
  } else {
    highlightAnswer(btn, false);
    missingStreak = 0;
    msg.textContent = `C'était celui-ci :`;
    memSay("Regarde, c'était celui-ci !");
    row.innerHTML = missingItems.map(x => `<span class="missing-item ${x === missingGone ? 'was-gone' : ''}">${x}</span>`).join('');
    memT(() => switchMemoryGame('missing'), 3500);
  }
}

// ---------------------------------------------------------------------
// 📍 Où était-il ? — retiens où sont les images, puis retrouve-en une
// ---------------------------------------------------------------------
const WHERE_POOL = ['🐶', '🐱', '🐰', '🦊', '🐸', '🐵', '🦁', '🐷', '🍎', '🍌', '⭐', '🚗', '⚽', '🎈', '🌸', '🐢'];
let whereCells = [];
let whereTarget = null;
let whereStreak = 0;
let whereBusy = true;

function whereSetup() {
  const L = memProg().whereLevel;
  const size = L <= 2 ? 3 : 4;
  const items = Math.min(size * size - 2, (memLittle() ? 1 : 2) + L);
  return { size, items };
}
function renderWhere() {
  const m = memProg();
  return `
    ${memLevelBar(m.whereLevel, 6, 'changeWhereLevel(-1)', 'changeWhereLevel(1)')}
    <div id="whereMsg" class="question-text" style="justify-content:center; display:flex; font-size:1.5rem; min-height:3rem;"></div>
    <div id="whereGrid" class="where-grid"></div>
    <div class="mem-actions"><button class="btn btn-secondary" onclick="initWhere()">🔀 Nouvelle manche</button></div>`;
}
function changeWhereLevel(d) { const m = memProg(); memSave({ whereLevel: Math.max(1, Math.min(6, m.whereLevel + d)) }); whereStreak = 0; switchMemoryGame('where'); }
function initWhere() {
  memClear();
  whereBusy = true;
  const { size, items } = whereSetup();
  const pics = memShuffle(WHERE_POOL).slice(0, items);
  const spots = memShuffle([...Array(size * size).keys()]).slice(0, items);
  whereCells = Array(size * size).fill(null);
  spots.forEach((s, k) => { whereCells[s] = pics[k]; });
  whereTarget = pics[Math.floor(Math.random() * items)];
  const grid = document.getElementById('whereGrid'), msg = document.getElementById('whereMsg');
  if (!grid) return;
  grid.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  grid.style.maxWidth = (size * 95) + 'px';
  grid.innerHTML = whereCells.map((e, i) => `<button class="where-cell" id="wc${i}" onclick="pickWhere(${i})">${e || ''}</button>`).join('');
  msg.textContent = '👀 Retiens où sont les images !';
  memSay('Retiens où sont les images !');
  const look = (2500 + items * 900) * (memLittle() ? 1.3 : 1);
  memT(() => {
    whereCells.forEach((e, i) => { const c = document.getElementById('wc' + i); if (c && e) { c.textContent = '❓'; c.classList.add('hidden-pic'); } });
    msg.innerHTML = `Où était <span class="where-target">${whereTarget}</span> ?`;
    memSay('Où était cette image ?');
    whereBusy = false;
  }, look);
}
function pickWhere(i) {
  if (whereBusy) return;
  whereBusy = true;
  const msg = document.getElementById('whereMsg');
  const reveal = () => whereCells.forEach((e, k) => { const c = document.getElementById('wc' + k); if (c && e) { c.textContent = e; c.classList.remove('hidden-pic'); } });
  const correctIdx = whereCells.indexOf(whereTarget);
  reveal();
  document.getElementById('wc' + correctIdx)?.classList.add('right');
  if (i === correctIdx) {
    playWinJingle();
    whereStreak++;
    let txt = 'Bravo ! Bonne mémoire !';
    if (whereStreak >= 2 && memProg().whereLevel < 6) { memSave({ whereLevel: memProg().whereLevel + 1 }); whereStreak = 0; txt += ' Niveau suivant !'; }
    msg.textContent = '🎉 ' + txt; memSay(txt);
  } else {
    whereStreak = 0;
    document.getElementById('wc' + i)?.classList.add('wrong-cell');
    msg.textContent = 'Il était ici !';
    memSay('Il était ici ! On réessaie.');
  }
  memT(() => switchMemoryGame('where'), 3000);
}
