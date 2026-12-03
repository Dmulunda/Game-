// =====================================================================
// Éducajeux — Zone de détente
// Pause de 10 minutes maximum, gagnée en étudiant (10 bonnes réponses).
// Jeux : Blocs, Bulles, Dessin, Mémoire, Piano, Tic-tac-toe
// Ce fichier remplace les fonctions de détente de script.js (chargé après).
// =====================================================================

const RELAX_MINUTES = 10;         // durée maximale d'une pause
const RELAX_UNLOCK_CORRECT = 10;  // bonnes réponses pour gagner une nouvelle pause

const RELAX_GAMES = [
  { id: 'blocks', label: '🧱 Blocs' },
  { id: 'bubbles', label: '🫧 Bulles' },
  { id: 'draw', label: '🎨 Dessin' },
  { id: 'memory', label: '🃏 Mémoire' },
  { id: 'piano', label: '🎹 Piano' },
  { id: 'ttt', label: '⭕ Tic-tac-toe' }
];

// ---------------------------------------------------------------------
// Minuterie de pause (sauvegardée dans le profil de l'enfant)
// ---------------------------------------------------------------------
let relaxTimerId = null;
let relaxLastTick = 0;
let relaxWarned = false;
let relaxEndTimeout = null;

function getRelax() {
  const p = currentProfile();
  if (!p) return null; // no profile: no limit
  return Object.assign({ msLeft: 0, progress: 0, unlimited: false }, p.relax || {});
}
function setRelax(r) { updateCurrentProfile({ relax: r }); }
function relaxUnlocked() { const r = getRelax(); return !r || r.unlimited || r.msLeft > 0; }
function fmtClock(ms) { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

// Called on every correct answer (see handleCorrectAnswer)
function relaxOnCorrectAnswer() {
  const r = getRelax();
  if (!r || r.unlimited || r.msLeft > 0) return;
  r.progress = (r.progress || 0) + 1;
  if (r.progress >= RELAX_UNLOCK_CORRECT) {
    r.progress = 0;
    r.msLeft = RELAX_MINUTES * 60000;
    showRelaxToast(`🧘 Bravo ! Tu as gagné ${RELAX_MINUTES} minutes de pause !`);
    setTimeout(() => speakText(`Bravo ! Tu as gagné ${RELAX_MINUTES} minutes de pause !`, true), 1200);
  }
  setRelax(r);
  updateRelaxBadge();
}

function relaxBadgeText() {
  const r = getRelax();
  if (!r) return '';
  if (r.unlimited) return '♾️';
  return r.msLeft > 0 ? fmtClock(r.msLeft) : `🔒${r.progress}/${RELAX_UNLOCK_CORRECT}`;
}
function updateRelaxBadge() {
  const b = document.getElementById('relaxBadge');
  if (b) { b.textContent = relaxBadgeText(); b.classList.toggle('open', relaxUnlocked()); }
}

function showRelaxToast(text) {
  const t = document.createElement('div');
  t.className = 'relax-toast';
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 20);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 4500);
}

function startRelaxTimer() {
  const r = getRelax();
  if (!r || r.unlimited || r.msLeft <= 0 || relaxTimerId) return;
  relaxLastTick = Date.now();
  relaxWarned = r.msLeft <= 60000;
  relaxTimerId = setInterval(relaxTick, 1000);
}
function stopRelaxTimer() {
  if (relaxTimerId) { clearInterval(relaxTimerId); relaxTimerId = null; }
}
function relaxTick() {
  const now = Date.now();
  const dt = Math.min(now - relaxLastTick, 5000);
  relaxLastTick = now;
  if (document.hidden) return; // the break only counts while the game is on screen
  const r = getRelax();
  if (!r || r.unlimited) return stopRelaxTimer();
  r.msLeft = Math.max(0, r.msLeft - dt);
  setRelax(r);
  const clock = document.getElementById('relaxClock');
  if (clock) { clock.textContent = '⏳ ' + fmtClock(r.msLeft); clock.classList.toggle('warn', r.msLeft <= 60000); }
  if (!relaxWarned && r.msLeft > 0 && r.msLeft <= 60000) {
    relaxWarned = true;
    speakText('Encore une minute de pause !', true);
    showRelaxToast('⏳ Encore 1 minute de pause !');
  }
  if (r.msLeft <= 0) endRelax();
}

function endRelax() {
  if (relaxEndTimeout) clearTimeout(relaxEndTimeout);
  stopRelaxTimer();
  stopRelaxGames();
  const box = document.getElementById('relaxStage');
  if (box) {
    box.innerHTML = `
      <div class="relax-over">
        <div style="font-size:4rem;">⏰</div>
        <h2>La pause est finie !</h2>
        <p>Bravo, tu t'es bien reposé. On retourne apprendre !</p>
        <button class="btn btn-primary" onclick="leaveRelax()">📚 Retour aux études</button>
        ${parentKeyButton()}
      </div>`;
  }
  speakText("La pause est finie ! On retourne apprendre.", true);
  relaxEndTimeout = setTimeout(() => { if (state.currentScreen === 'relax') leaveRelax(); }, 8000);
}

function leaveRelax() {
  if (relaxEndTimeout) { clearTimeout(relaxEndTimeout); relaxEndTimeout = null; }
  const prev = state.previousScreen && state.previousScreen !== 'relax' && state.previousScreen !== 'welcome' ? state.previousScreen : 'subjectSelect';
  renderScreen(prev);
}

// ---------------------------------------------------------------------
// Écran de détente
// ---------------------------------------------------------------------
function openRelax() {
  if (state.currentScreen !== 'relax') state.previousScreen = state.currentScreen;
  renderScreen('relax');
}

function renderRelax() {
  const r = getRelax();
  if (r && !r.unlimited && r.msLeft <= 0) {
    const left = RELAX_UNLOCK_CORRECT - (r.progress || 0);
    const msg = `La pause se gagne en apprenant ! Encore ${left} bonne${left > 1 ? 's' : ''} réponse${left > 1 ? 's' : ''} pour gagner ${RELAX_MINUTES} minutes de pause.`;
    setTimeout(() => speakText(msg), 400);
    return `
      <div class="slide">
        <div class="glass-card relax-over">
          <div style="font-size:4rem;">🔒</div>
          <h2 style="display:flex; align-items:center; gap:.5rem;">Pause fermée ${getAudioButtonHtml(msg)}</h2>
          <p>${msg}</p>
          <div class="read-bar" style="width:100%; max-width:360px; height:16px; border-radius:8px;"><div style="width:${Math.round((r.progress || 0) / RELAX_UNLOCK_CORRECT * 100)}%; border-radius:8px;"></div></div>
          <p style="font-weight:800;">⭐ ${r.progress || 0} / ${RELAX_UNLOCK_CORRECT}</p>
          <button class="btn btn-primary" onclick="leaveRelax()">📚 Aller apprendre</button>
          ${parentKeyButton()}
        </div>
      </div>`;
  }
  if (!RELAX_GAMES.some(g => g.id === state.relaxMode)) state.relaxMode = 'blocks';
  return `
    <div class="slide">
      <h2 style="display:flex; align-items:center; justify-content:center; gap:0.5rem; margin-bottom:0.25rem;">🧘 Zone de détente</h2>
      <div class="relax-topline">
        ${r ? (r.unlimited ? `<div class="relax-clock unlimited">♾️ Pause sans limite</div>` : `<div id="relaxClock" class="relax-clock ${r.msLeft <= 60000 ? 'warn' : ''}">⏳ ${fmtClock(r.msLeft)}</div>`) : ''}
        ${parentKeyButton()}
      </div>
      <div class="relax-tabs">
        ${RELAX_GAMES.map(g => `<button class="relax-tab ${state.relaxMode === g.id ? 'active' : ''}" onclick="switchRelaxMode('${g.id}')">${g.label}</button>`).join('')}
      </div>
      <div class="glass-card relax-stage" id="relaxStage">
        ${({ blocks: renderRelaxBlocks, bubbles: renderRelaxBubbles, draw: renderRelaxDraw, memory: renderRelaxMemory, piano: renderRelaxPiano, ttt: renderRelaxTTT })[state.relaxMode]()}
      </div>
    </div>`;
}

function switchRelaxMode(mode) {
  stopRelaxGames();
  state.relaxMode = mode;
  renderScreen('relax');
}

// Called after the relax screen is drawn
function initRelaxScreen() {
  if (!relaxUnlocked()) return;
  startRelaxTimer();
  ({ blocks: initBlocksCanvas, bubbles: initBubbles, draw: initDraw, memory: initMemory, piano: () => {}, ttt: initTTT })[state.relaxMode]();
}

function stopRelaxGames() {
  stopBubbles();
  memoryTimers.forEach(clearTimeout); memoryTimers = [];
  tttTimers.forEach(clearTimeout); tttTimers = [];
  if (pianoSongTimer) { clearTimeout(pianoSongTimer); pianoSongTimer = null; }
}

function relaxIntro(text) {
  // Short spoken instruction for the little one; button for everyone
  if (state.age === '5') setTimeout(() => speakText(text), 500);
  return `<p class="relax-intro">${text} ${getAudioButtonHtml(text)}</p>`;
}

// ---------------------------------------------------------------------
// Sons
// ---------------------------------------------------------------------
let relaxAudioCtx = null;
function audioCtx() {
  if (!relaxAudioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    relaxAudioCtx = new AC();
  }
  if (relaxAudioCtx.state === 'suspended') relaxAudioCtx.resume();
  return relaxAudioCtx;
}
function playPopSound(freq, duration, type = 'sine', vol = 0.15) {
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (e) { /* no sound available */ }
}
function playWinJingle() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => playPopSound(f, 0.25, 'triangle', 0.18), i * 120)); }

// ---------------------------------------------------------------------
// 🧱 Blocs : touche pour poser, les blocs s'empilent ; gomme et annuler
// ---------------------------------------------------------------------
const BLOCK_UNIT = 20;
const BLOCK_COLORS = ['#FF6B6B', '#FFA94D', '#FFD43B', '#69DB7C', '#4ECDC4', '#4DABF7', '#9775FA', '#F783AC', '#8D6E63'];
const BLOCK_SHAPES = [
  { id: 'square', wUnits: 2, hUnits: 2 },
  { id: 'wide', wUnits: 4, hUnits: 2 },
  { id: 'tall', wUnits: 2, hUnits: 4 },
  { id: 'triangle', wUnits: 2, hUnits: 2 },
  { id: 'circle', wUnits: 2, hUnits: 2 },
  { id: 'arch', wUnits: 4, hUnits: 2 }
];
let selectedBlockColor = BLOCK_COLORS[0];
let selectedBlockShapeId = 'square';
let blockTool = 'build'; // 'build' | 'erase'
let blockHeightMap = [];
let blockGridColumns = 0;
let placedBlocks = [];

function renderRelaxBlocks() {
  return `
    <div style="text-align:center;">
      ${relaxIntro("Touche la zone pour poser un bloc. Les blocs s'empilent !")}
      <div class="shape-palette">
        ${BLOCK_SHAPES.map(s => `<button class="shape-swatch ${blockTool === 'build' && s.id === selectedBlockShapeId ? 'active' : ''}" onclick="selectBlockShape('${s.id}', this)"><span class="shape-preview shape-${s.id}"></span></button>`).join('')}
        <button class="shape-swatch ${blockTool === 'erase' ? 'active' : ''}" id="eraserBtn" onclick="selectBlockEraser(this)" title="Gomme">🧽</button>
      </div>
      <div class="color-palette">
        ${BLOCK_COLORS.map(c => `<button class="color-swatch ${c === selectedBlockColor ? 'active' : ''}" style="background:${c};" onclick="selectBlockColor('${c}', this)"></button>`).join('')}
      </div>
      <div id="blocksCanvas" class="blocks-canvas ${blockTool === 'erase' ? 'erasing' : ''}" onpointerdown="handleBlocksCanvasClick(event)"></div>
      <div style="display:flex; gap:1rem; justify-content:center; flex-wrap:wrap; margin-top:1.25rem;">
        <button class="btn btn-secondary" onclick="undoBlock()">↩️ Annuler</button>
        <button class="btn btn-secondary" onclick="clearBlocks()">🧹 Tout effacer</button>
      </div>
    </div>`;
}

function selectBlockColor(color, btn) {
  selectedBlockColor = color;
  if (blockTool === 'erase') selectBlockShape(selectedBlockShapeId);
  document.querySelectorAll('.color-swatch').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
}
function selectBlockShape(shapeId, btn) {
  selectedBlockShapeId = shapeId;
  blockTool = 'build';
  document.querySelectorAll('.shape-swatch').forEach(el => el.classList.remove('active'));
  const target = btn || [...document.querySelectorAll('.shape-swatch')].find(b => b.querySelector('.shape-' + shapeId));
  if (target) target.classList.add('active');
  const c = document.getElementById('blocksCanvas'); if (c) c.classList.remove('erasing');
}
function selectBlockEraser(btn) {
  blockTool = 'erase';
  document.querySelectorAll('.shape-swatch').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const c = document.getElementById('blocksCanvas'); if (c) c.classList.add('erasing');
  if (state.age === '5') speakText('Touche un bloc pour l\'enlever.');
}

function initBlocksCanvas() {
  const canvas = document.getElementById('blocksCanvas');
  if (!canvas) return;
  const width = canvas.clientWidth || 300;
  blockGridColumns = Math.max(4, Math.floor(width / BLOCK_UNIT));
  blockHeightMap = new Array(blockGridColumns).fill(0);
  placedBlocks = [];
  canvas.innerHTML = '';
}

function handleBlocksCanvasClick(evt) {
  const canvas = document.getElementById('blocksCanvas');
  if (!canvas) return;
  evt.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  if (blockTool === 'erase') {
    const col = Math.max(0, Math.min(blockGridColumns - 1, Math.floor(x / BLOCK_UNIT)));
    eraseTopBlockAt(col);
    return;
  }
  const shape = BLOCK_SHAPES.find(s => s.id === selectedBlockShapeId) || BLOCK_SHAPES[0];
  let startCol = Math.round(x / BLOCK_UNIT - shape.wUnits / 2);
  startCol = Math.max(0, Math.min(blockGridColumns - shape.wUnits, startCol));
  placeBlock(shape, startCol);
}

function placeBlock(shape, startCol) {
  const canvas = document.getElementById('blocksCanvas');
  if (!canvas) return;
  const maxRowUnits = Math.floor(canvas.clientHeight / BLOCK_UNIT);
  let landingRow = 0;
  for (let c = startCol; c < startCol + shape.wUnits; c++) landingRow = Math.max(landingRow, blockHeightMap[c] || 0);
  if (landingRow + shape.hUnits > maxRowUnits) { // tower reached the top
    playPopSound(160, 0.2, 'triangle');
    canvas.classList.add('wrong-shake'); setTimeout(() => canvas.classList.remove('wrong-shake'), 400);
    return;
  }
  for (let c = startCol; c < startCol + shape.wUnits; c++) blockHeightMap[c] = landingRow + shape.hUnits;

  const block = document.createElement('div');
  block.className = 'block-item shape-' + shape.id;
  block.style.left = (startCol * BLOCK_UNIT) + 'px';
  block.style.bottom = (landingRow * BLOCK_UNIT) + 'px';
  block.style.width = (shape.wUnits * BLOCK_UNIT - 2) + 'px';
  block.style.height = (shape.hUnits * BLOCK_UNIT - 2) + 'px';
  block.style.background = selectedBlockColor;
  block.style.setProperty('--wiggle', (Math.random() * 4 - 2) + 'deg');
  Object.assign(block.dataset, { startCol, span: shape.wUnits, row: landingRow, hUnits: shape.hUnits });
  canvas.appendChild(block);
  placedBlocks.push(block);
  playPopSound(300 + landingRow * 10, 0.15);
}

function blockIsFree(block) {
  const s = +block.dataset.startCol, span = +block.dataset.span, top = +block.dataset.row + +block.dataset.hUnits;
  for (let c = s; c < s + span; c++) if (blockHeightMap[c] !== top) return false;
  return true;
}
function removeBlock(block) {
  if (!blockIsFree(block)) {
    block.classList.add('wrong-shake'); setTimeout(() => block.classList.remove('wrong-shake'), 400);
    return false;
  }
  const s = +block.dataset.startCol, span = +block.dataset.span, row = +block.dataset.row;
  for (let c = s; c < s + span; c++) blockHeightMap[c] = row;
  placedBlocks = placedBlocks.filter(b => b !== block);
  block.classList.add('block-pop-out');
  playPopSound(220, 0.12);
  setTimeout(() => block.remove(), 150);
  return true;
}
function eraseTopBlockAt(col) {
  const inCol = placedBlocks.filter(b => col >= +b.dataset.startCol && col < +b.dataset.startCol + +b.dataset.span);
  if (!inCol.length) return;
  const top = inCol.reduce((a, b) => (+b.dataset.row > +a.dataset.row ? b : a));
  if (!removeBlock(top)) {
    // Something wider is resting on it: remove what is on top first
    const above = placedBlocks.filter(b => +b.dataset.row >= +top.dataset.row + +top.dataset.hUnits && blockIsFree(b) &&
      +b.dataset.startCol < +top.dataset.startCol + +top.dataset.span && +b.dataset.startCol + +b.dataset.span > +top.dataset.startCol);
    if (above.length) removeBlock(above[0]);
  }
}
function undoBlock() {
  const last = placedBlocks[placedBlocks.length - 1];
  if (last) removeBlock(last);
}
function clearBlocks() {
  const canvas = document.getElementById('blocksCanvas');
  if (canvas) canvas.innerHTML = '';
  blockHeightMap = new Array(blockGridColumns).fill(0);
  placedBlocks = [];
}

// ---------------------------------------------------------------------
// 🫧 Bulles : fais éclater les bulles avant qu'elles touchent le sol
// ---------------------------------------------------------------------
const BUBBLE_COLORS = ['#FFADAD', '#FFD6A5', '#FDFFB6', '#CAFFBF', '#9BF6FF', '#A0C4FF', '#BDB2FF', '#FFC6FF'];
let fallingBubbles = [];
let bubbleRAF = null;
let bubbleLastTick = null;
let bubbleNextSpawn = 0;
let bubblesPopped = 0;
let bubblesMissed = 0;

function renderRelaxBubbles() {
  return `
    <div style="text-align:center;">
      ${relaxIntro("Touche les bulles pour les faire éclater ! L'étoile dorée vaut 3 points.")}
      <div class="bubble-stats">🎯 Éclatées : <span id="bubblesPoppedCount">0</span> &nbsp; 💧 Tombées : <span id="bubblesMissedCount">0</span></div>
      <div id="bubblesCanvas" class="bubbles-canvas">
        <div class="bubbles-ground"></div>
        <div class="bubble-shooter">🪄</div>
      </div>
    </div>`;
}
function updateBubbleStats() {
  const p = document.getElementById('bubblesPoppedCount');
  const m = document.getElementById('bubblesMissedCount');
  if (p) p.innerText = bubblesPopped;
  if (m) m.innerText = bubblesMissed;
}
function stopBubbles() {
  if (bubbleRAF) { cancelAnimationFrame(bubbleRAF); bubbleRAF = null; }
  bubbleLastTick = null;
  fallingBubbles = [];
}
function initBubbles() {
  const canvas = document.getElementById('bubblesCanvas');
  if (!canvas) return;
  stopBubbles();
  bubblesPopped = 0; bubblesMissed = 0;
  updateBubbleStats();
  bubbleNextSpawn = 0;
  bubbleRAF = requestAnimationFrame(bubbleTick);
}
function spawnFallingBubble(canvas) {
  const little = state.age === '5';
  const size = little ? 56 + Math.random() * 30 : 40 + Math.random() * 30;
  const x = Math.random() * Math.max(0, canvas.clientWidth - size);
  const golden = Math.random() < 0.08;
  const el = document.createElement('div');
  el.className = 'bubble-item' + (golden ? ' golden' : '');
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  el.style.left = x + 'px';
  el.style.top = -size + 'px';
  if (golden) el.textContent = '⭐';
  else el.style.background = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)];
  // a little faster as the score grows, gentler for the little one
  const base = little ? 25 : 35;
  const bubbleObj = { el, x, y: -size, size, golden, speed: base + Math.random() * base + Math.min(bubblesPopped, 40) * (little ? 0.3 : 0.8), popped: false };
  el.addEventListener('pointerdown', e => { e.preventDefault(); shootBubble(bubbleObj, canvas); });
  canvas.insertBefore(el, canvas.firstChild);
  fallingBubbles.push(bubbleObj);
}
function bubbleTick(ts) {
  const canvas = document.getElementById('bubblesCanvas');
  if (!canvas) { bubbleRAF = null; bubbleLastTick = null; return; }
  if (!bubbleLastTick) bubbleLastTick = ts;
  const dt = Math.min((ts - bubbleLastTick) / 1000, 0.1);
  bubbleLastTick = ts;
  const target = state.age === '5' ? 6 : 8;
  if (ts >= bubbleNextSpawn && fallingBubbles.length < target) {
    spawnFallingBubble(canvas);
    bubbleNextSpawn = ts + 500 + Math.random() * 700;
  }
  const groundY = canvas.clientHeight - 14;
  fallingBubbles.forEach(b => {
    if (b.popped) return;
    b.y += b.speed * dt;
    b.el.style.top = b.y + 'px';
    if (b.y + b.size >= groundY) landBubble(b);
  });
  fallingBubbles = fallingBubbles.filter(b => !b.popped);
  bubbleRAF = requestAnimationFrame(bubbleTick);
}
function shootBubble(b, canvas) {
  if (b.popped) return;
  b.popped = true;
  bubblesPopped += b.golden ? 3 : 1;
  updateBubbleStats();
  if (b.golden) playWinJingle(); else playPopSound(550 + Math.random() * 300, 0.18);
  spawnProjectile(canvas, b.x + b.size / 2, b.y + b.size / 2);
  b.el.classList.add('popping');
  setTimeout(() => b.el.remove(), 200);
}
function landBubble(b) {
  if (b.popped) return;
  b.popped = true;
  if (!b.golden) bubblesMissed++;
  updateBubbleStats();
  b.el.classList.add('splash');
  setTimeout(() => b.el.remove(), 250);
}
function spawnProjectile(canvas, targetX, targetY) {
  const shooter = canvas.querySelector('.bubble-shooter');
  const startX = shooter ? shooter.offsetLeft : canvas.clientWidth / 2;
  const startY = canvas.clientHeight - 10;
  const p = document.createElement('div');
  p.className = 'projectile';
  p.style.left = startX + 'px';
  p.style.top = startY + 'px';
  canvas.appendChild(p);
  requestAnimationFrame(() => {
    p.style.transform = `translate(${targetX - startX}px, ${targetY - startY}px)`;
    p.style.opacity = '0';
  });
  setTimeout(() => p.remove(), 220);
}

// ---------------------------------------------------------------------
// 🎨 Dessin : pinceau, couleurs, tampons, gomme, télécharger
// ---------------------------------------------------------------------
const DRAW_COLORS = ['#2d3436', '#FF6B6B', '#FFA94D', '#FFD43B', '#69DB7C', '#4ECDC4', '#4DABF7', '#9775FA', '#F783AC', '#8D6E63', '#ffffff'];
const DRAW_STAMPS = ['⭐', '❤️', '🌸', '🦋', '🐶', '🐱', '🌈', '☀️', '🚗', '🍁'];
let drawColor = '#2d3436';
let drawSize = 8;
let drawTool = 'brush'; // 'brush' | 'eraser' | stamp emoji
let drawing = false;
let drawLast = null;

function renderRelaxDraw() {
  return `
    <div style="text-align:center;">
      ${relaxIntro('Dessine avec ton doigt ! Choisis une couleur ou un tampon.')}
      <div class="color-palette">
        ${DRAW_COLORS.map(c => `<button class="color-swatch draw-color ${drawTool === 'brush' && c === drawColor ? 'active' : ''}" style="background:${c};" onclick="setDrawColor('${c}', this)"></button>`).join('')}
      </div>
      <div class="draw-tools">
        ${[4, 8, 16].map(s => `<button class="shape-swatch draw-size ${drawSize === s ? 'active' : ''}" onclick="setDrawSize(${s}, this)"><span style="width:${s + 2}px; height:${s + 2}px; border-radius:50%; background:#2d3436; display:block;"></span></button>`).join('')}
        <button class="shape-swatch draw-tool ${drawTool === 'eraser' ? 'active' : ''}" onclick="setDrawTool('eraser', this)" title="Gomme">🧽</button>
        ${DRAW_STAMPS.map(s => `<button class="shape-swatch draw-tool ${drawTool === s ? 'active' : ''}" onclick="setDrawTool('${s}', this)">${s}</button>`).join('')}
      </div>
      <canvas id="drawCanvas" class="draw-canvas"></canvas>
      <div style="display:flex; gap:1rem; justify-content:center; flex-wrap:wrap; margin-top:1.25rem;">
        <button class="btn btn-secondary" onclick="clearDraw()">🧹 Tout effacer</button>
        <button class="btn btn-secondary" onclick="saveDraw()">💾 Garder mon dessin</button>
      </div>
    </div>`;
}
function setDrawColor(c, btn) {
  drawColor = c; drawTool = 'brush';
  document.querySelectorAll('.draw-color, .draw-tool').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
}
function setDrawSize(s, btn) {
  drawSize = s;
  if (drawTool !== 'eraser') drawTool = 'brush';
  document.querySelectorAll('.draw-size').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.querySelectorAll('.draw-tool').forEach(el => el.classList.remove('active'));
}
function setDrawTool(t, btn) {
  drawTool = t;
  document.querySelectorAll('.draw-color, .draw-tool').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
}
function initDraw() {
  const cv = document.getElementById('drawCanvas');
  if (!cv) return;
  const ratio = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  cv.width = w * ratio; cv.height = h * ratio;
  const ctx = cv.getContext('2d');
  ctx.scale(ratio, ratio);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.onpointerdown = e => {
    e.preventDefault();
    const p = pos(e);
    if (drawTool !== 'brush' && drawTool !== 'eraser') {
      ctx.font = `${drawSize * 4 + 20}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(drawTool, p.x, p.y);
      playPopSound(600, 0.12);
      return;
    }
    drawing = true; drawLast = p;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    ctx.beginPath(); ctx.fillStyle = drawTool === 'eraser' ? '#fff' : drawColor;
    ctx.arc(p.x, p.y, (drawTool === 'eraser' ? drawSize * 2 : drawSize) / 2, 0, Math.PI * 2); ctx.fill();
  };
  cv.onpointermove = e => {
    if (!drawing) return;
    const p = pos(e);
    ctx.strokeStyle = drawTool === 'eraser' ? '#fff' : drawColor;
    ctx.lineWidth = drawTool === 'eraser' ? drawSize * 2 : drawSize;
    ctx.beginPath(); ctx.moveTo(drawLast.x, drawLast.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    drawLast = p;
  };
  cv.onpointerup = cv.onpointercancel = cv.onpointerleave = () => { drawing = false; };
}
function clearDraw() { initDraw(); }
function saveDraw() {
  const cv = document.getElementById('drawCanvas');
  if (!cv) return;
  const a = document.createElement('a');
  a.href = cv.toDataURL('image/png');
  a.download = `dessin-${(state.playerName || 'enfant').replace(/\s+/g, '-')}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  showRelaxToast('💾 Dessin enregistré !');
}

// 🃏 Mémoire : voir memoire.js (4 jeux de mémoire)

// ---------------------------------------------------------------------
// 🎹 Piano : jeu libre ou chanson guidée (do ré mi)
// Chansons traditionnelles du domaine public.
// ---------------------------------------------------------------------
const PIANO_KEYS = [
  { n: 'do', f: 261.63, c: '#FF6B6B' }, { n: 'ré', f: 293.66, c: '#FFA94D' }, { n: 'mi', f: 329.63, c: '#FFD43B' }, { n: 'fa', f: 349.23, c: '#69DB7C' },
  { n: 'sol', f: 392.0, c: '#4ECDC4' }, { n: 'la', f: 440.0, c: '#4DABF7' }, { n: 'si', f: 493.88, c: '#9775FA' }, { n: 'do²', f: 523.25, c: '#F783AC' }
];
const PIANO_SONGS = {
  'Au clair de la lune': [0, 0, 0, 1, 2, 1, 0, 2, 1, 1, 0, 0, 0, 0, 1, 2, 1, 0, 2, 1, 1, 0],
  'Frère Jacques': [0, 1, 2, 0, 0, 1, 2, 0, 2, 3, 4, 2, 3, 4, 4, 5, 4, 3, 2, 0, 4, 5, 4, 3, 2, 0, 0, 4, 0, 0, 4, 0],
  'Ah ! vous dirai-je, maman': [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0, 4, 4, 3, 3, 2, 2, 1, 4, 4, 3, 3, 2, 2, 1, 0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0]
};
let pianoSong = null;
let pianoPos = 0;
let pianoSongTimer = null;

function renderRelaxPiano() {
  return `
    <div style="text-align:center;">
      ${relaxIntro('Joue de la musique ! Choisis une chanson et touche la touche qui brille.')}
      <div class="piano-songs">
        <button class="relax-tab ${!pianoSong ? 'active' : ''}" onclick="choosePianoSong(null)">🎵 Jeu libre</button>
        ${Object.keys(PIANO_SONGS).map(s => `<button class="relax-tab ${pianoSong === s ? 'active' : ''}" onclick="choosePianoSong('${s.replace(/'/g, "\\'")}')">${s}</button>`).join('')}
      </div>
      <div id="pianoProgress" class="bubble-stats">${pianoSong ? `🎼 ${pianoSong} : ${pianoPos} / ${PIANO_SONGS[pianoSong].length}` : '&nbsp;'}</div>
      <div class="piano">
        ${PIANO_KEYS.map((k, i) => `<button class="piano-key" id="pk${i}" style="--key:${k.c}" onpointerdown="pressPianoKey(${i}, event)"><span>${k.n}</span></button>`).join('')}
      </div>
    </div>`;
}
function choosePianoSong(name) {
  pianoSong = name; pianoPos = 0;
  renderScreen('relax');
  setTimeout(highlightPianoKey, 50);
}
function highlightPianoKey() {
  document.querySelectorAll('.piano-key').forEach(k => k.classList.remove('next'));
  if (!pianoSong) return;
  const seq = PIANO_SONGS[pianoSong];
  if (pianoPos < seq.length) document.getElementById('pk' + seq[pianoPos])?.classList.add('next');
  const prog = document.getElementById('pianoProgress');
  if (prog) prog.textContent = `🎼 ${pianoSong} : ${pianoPos} / ${seq.length}`;
}
function playNote(f) {
  try {
    const ctx = audioCtx(); if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.95);
  } catch (e) {}
}
function pressPianoKey(i, e) {
  if (e) e.preventDefault();
  playNote(PIANO_KEYS[i].f);
  const key = document.getElementById('pk' + i);
  if (key) { key.classList.add('down'); setTimeout(() => key.classList.remove('down'), 180); }
  if (!pianoSong) return;
  const seq = PIANO_SONGS[pianoSong];
  if (seq[pianoPos] === i) {
    pianoPos++;
    if (pianoPos >= seq.length) {
      highlightPianoKey();
      pianoSongTimer = setTimeout(() => {
        playConfetti();
        speakText(`Bravo ! Tu as joué ${pianoSong} !`, true);
        showRelaxToast(`🎉 Bravo ! Tu as joué « ${pianoSong} » !`);
        pianoPos = 0;
        highlightPianoKey();
      }, 700);
      return;
    }
  }
  highlightPianoKey();
}

// ---------------------------------------------------------------------
// ⭕ Tic-tac-toe contre l'ordinateur
// ---------------------------------------------------------------------
let tttBoard = [];
let tttOver = false;
let tttScore = { kid: 0, cpu: 0, tie: 0 };
let tttKidStarts = true;
let tttTurn = 'kid';
let tttTimers = [];
const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

function tttKidIcon() { const p = currentProfile(); return (p && p.avatar) || '😀'; }
function renderRelaxTTT() {
  return `
    <div style="text-align:center;">
      ${relaxIntro('Aligne 3 images pour gagner contre le robot !')}
      <div class="bubble-stats">${tttKidIcon()} Toi : <span id="tttKid">${tttScore.kid}</span> &nbsp; 🤖 Robot : <span id="tttCpu">${tttScore.cpu}</span> &nbsp; 🤝 Égalité : <span id="tttTie">${tttScore.tie}</span></div>
      <div id="tttMsg" class="read-feedback" style="min-height:2.2rem;"></div>
      <div class="ttt-grid" id="tttGrid">
        ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<button class="ttt-cell" id="ttt${i}" onclick="tttPlay(${i})"></button>`).join('')}
      </div>
      <button class="btn btn-secondary" style="margin-top:1.25rem;" onclick="initTTT()">🔄 Nouvelle partie</button>
    </div>`;
}
function initTTT() {
  tttTimers.forEach(clearTimeout); tttTimers = [];
  tttBoard = Array(9).fill(null); tttOver = false;
  document.querySelectorAll('.ttt-cell').forEach(c => { c.textContent = ''; c.classList.remove('win'); });
  const msg = document.getElementById('tttMsg');
  tttTurn = tttKidStarts ? 'kid' : 'cpu';
  if (tttTurn === 'kid') { if (msg) msg.textContent = 'À toi de commencer !'; }
  else { if (msg) msg.textContent = 'Le robot commence…'; tttTimers.push(setTimeout(tttCpuMove, 700)); }
  tttKidStarts = !tttKidStarts; // take turns starting
}
function tttWinner(b) {
  for (const l of TTT_LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { who: b[l[0]], line: l };
  return b.every(Boolean) ? { who: 'tie' } : null;
}
function tttPlay(i) {
  if (tttOver || tttBoard[i] || tttTurn !== 'kid') return;
  tttSet(i, 'kid');
  if (!tttCheckEnd()) tttTimers.push(setTimeout(tttCpuMove, 550));
}
function tttSet(i, who) {
  tttBoard[i] = who;
  tttTurn = who === 'kid' ? 'cpu' : 'kid';
  const c = document.getElementById('ttt' + i);
  if (c) { c.textContent = who === 'kid' ? tttKidIcon() : '🤖'; c.classList.add('placed'); setTimeout(() => c.classList.remove('placed'), 250); }
  playPopSound(who === 'kid' ? 600 : 400, 0.1);
  const msg = document.getElementById('tttMsg');
  if (msg && who === 'cpu') msg.textContent = 'À toi !';
}
function tttCpuMove() {
  if (tttOver) return;
  const free = tttBoard.map((v, i) => v ? null : i).filter(v => v !== null);
  const smart = state.age === '5' ? 0.35 : 0.75; // the robot sometimes makes mistakes so kids can win
  const findLine = who => {
    for (const l of TTT_LINES) {
      const vals = l.map(i => tttBoard[i]);
      if (vals.filter(v => v === who).length === 2 && vals.includes(null)) return l[vals.indexOf(null)];
    }
    return null;
  };
  let move = null;
  if (Math.random() < smart) move = findLine('cpu');
  if (move === null && Math.random() < smart) move = findLine('kid');
  if (move === null && Math.random() < smart && tttBoard[4] === null) move = 4;
  if (move === null) move = free[Math.floor(Math.random() * free.length)];
  tttSet(move, 'cpu');
  tttCheckEnd();
}
function tttCheckEnd() {
  const w = tttWinner(tttBoard);
  if (!w) return false;
  tttOver = true;
  const msg = document.getElementById('tttMsg');
  if (w.line) w.line.forEach(i => document.getElementById('ttt' + i)?.classList.add('win'));
  if (w.who === 'kid') { tttScore.kid++; if (msg) msg.textContent = '🎉 Tu as gagné !'; playWinJingle(); playConfetti(); speakText('Bravo, tu as gagné !', true); }
  else if (w.who === 'cpu') { tttScore.cpu++; if (msg) msg.textContent = '🤖 Le robot a gagné. Essaie encore !'; speakText('Le robot a gagné. Essaie encore !', true); }
  else { tttScore.tie++; if (msg) msg.textContent = '🤝 Égalité !'; speakText('Égalité !', true); }
  ['kid', 'cpu', 'tie'].forEach(k => { const el = document.getElementById('ttt' + k[0].toUpperCase() + k.slice(1)); if (el) el.textContent = tttScore[k]; });
  tttTimers.push(setTimeout(() => { if (document.getElementById('tttGrid')) initTTT(); }, 2600));
  return true;
}

// ---------------------------------------------------------------------
// 🔑 Clé parent : ouvrir la pause sans étudier, ou enlever la limite de temps.
// Le parent crée son propre code (4 chiffres). Il est gardé seulement sur cet
// appareil (jamais dans les fichiers du jeu, qui sont publics sur GitHub).
// ---------------------------------------------------------------------
const PARENT_CODE_KEY = 'educajeux_parent_code';
let pkMode = 'verify'; // verify | create | confirm
let pkEntry = '';
let pkFirst = '';
let pkFails = 0;
let pkBlockedUntil = 0;

function codeHash(code) { let h = 5381; for (const ch of 'educajeux:' + code) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return String(h >>> 0); }
function parentKeyButton() { return `<button class="parent-key-btn" onclick="openParentKey()" title="Réservé aux parents">🔑 Parent</button>`; }
function pkModal() {
  let m = document.getElementById('pkModal');
  if (!m) { m = document.createElement('div'); m.id = 'pkModal'; m.className = 'pk-overlay'; document.body.appendChild(m); }
  return m;
}
function closePk() { const m = document.getElementById('pkModal'); if (m) m.remove(); pkEntry = ''; pkFirst = ''; }
function openParentKey() {
  pkEntry = ''; pkFirst = '';
  pkMode = localStorage.getItem(PARENT_CODE_KEY) ? 'verify' : 'create';
  showPkPad();
}
function showPkPad(msg) {
  const titles = { verify: '🔑 Code parent', create: '🔑 Crée ton code parent', confirm: '🔑 Confirme le code' };
  const hints = { verify: 'Réservé aux parents.', create: 'Choisis 4 chiffres que les enfants ne connaissent pas.', confirm: 'Tape le même code encore une fois.' };
  pkModal().innerHTML = `
    <div class="pk-box" id="pkBox">
      <h3>${titles[pkMode]}</h3>
      <p class="pk-msg">${msg || hints[pkMode]}</p>
      <div class="pk-dots">${[0, 1, 2, 3].map(i => `<span class="${i < pkEntry.length ? 'on' : ''}"></span>`).join('')}</div>
      <div class="pk-pad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button onclick="pkPress('${n}')">${n}</button>`).join('')}
        <button onclick="closePk()" title="Fermer">✕</button><button onclick="pkPress('0')">0</button><button onclick="pkPress('back')" title="Effacer">⌫</button>
      </div>
    </div>`;
}
function pkPress(k) {
  if (k === 'back') { pkEntry = pkEntry.slice(0, -1); return showPkPad(); }
  if (pkEntry.length >= 4) return;
  pkEntry += k;
  showPkPad();
  if (pkEntry.length === 4) setTimeout(pkSubmit, 150);
}
function pkSubmit() {
  if (pkMode === 'create') { pkFirst = pkEntry; pkEntry = ''; pkMode = 'confirm'; return showPkPad(); }
  if (pkMode === 'confirm') {
    if (pkEntry === pkFirst) {
      localStorage.setItem(PARENT_CODE_KEY, codeHash(pkEntry));
      pkEntry = ''; pkFirst = '';
      return showParentPanel('✅ Code enregistré ! Gardez-le secret.');
    }
    pkMode = 'create'; pkEntry = ''; pkFirst = '';
    return showPkPad('Les deux codes ne sont pas pareils. Recommencez.');
  }
  if (Date.now() < pkBlockedUntil) { pkEntry = ''; return showPkPad('⏳ Trop d\'essais. Attendez 30 secondes.'); }
  if (codeHash(pkEntry) === localStorage.getItem(PARENT_CODE_KEY)) { pkFails = 0; pkEntry = ''; return showParentPanel(); }
  pkEntry = '';
  pkFails++;
  if (pkFails >= 3) { pkFails = 0; pkBlockedUntil = Date.now() + 30000; }
  showPkPad('❌ Mauvais code');
  const box = document.getElementById('pkBox'); if (box) { box.classList.add('wrong-shake'); setTimeout(() => box.classList.remove('wrong-shake'), 450); }
}
function showParentPanel(msg) {
  const r = getRelax();
  pkModal().innerHTML = `
    <div class="pk-box">
      <h3>👨‍👩‍👧 Mode parent</h3>
      ${msg ? `<p class="pk-msg">${msg}</p>` : ''}
      ${r ? `
        <p>Pour <b>${escapeHtml(state.playerName || '')}</b> :</p>
        <button class="btn btn-primary pk-act" onclick="parentGiveBreak()">⏩ Ouvrir ${RELAX_MINUTES} minutes de pause maintenant</button>
        <button class="btn btn-primary pk-act" onclick="parentToggleUnlimited()">${r.unlimited ? `⏱️ Remettre la limite de ${RELAX_MINUTES} minutes` : '♾️ Pause sans limite de temps'}</button>
        <p class="pk-note">${r.unlimited ? 'En ce moment : pause sans limite, pas besoin d\'étudier.' : `En ce moment : ${r.msLeft > 0 ? fmtClock(r.msLeft) + ' de pause restantes' : `pause fermée (${r.progress || 0}/${RELAX_UNLOCK_CORRECT} bonnes réponses)`}.`}</p>`
      : '<p>Choisissez d\'abord un joueur.</p>'}
      <button class="btn btn-secondary pk-act" onclick="pkMode='create'; pkEntry=''; pkFirst=''; showPkPad('Choisissez un nouveau code.')">🔁 Changer le code</button>
      <button class="btn btn-secondary pk-act" onclick="closePk()">Fermer</button>
    </div>`;
}
function parentGiveBreak() {
  const r = getRelax(); if (!r) return;
  r.msLeft = RELAX_MINUTES * 60000; r.progress = 0;
  setRelax(r);
  closePk();
  showRelaxToast(`🔑 Pause de ${RELAX_MINUTES} minutes ouverte`);
  if (state.currentScreen === 'relax') { stopRelaxTimer(); renderScreen('relax'); } else openRelax();
}
function parentToggleUnlimited() {
  const r = getRelax(); if (!r) return;
  r.unlimited = !r.unlimited;
  setRelax(r);
  closePk();
  stopRelaxTimer();
  showRelaxToast(r.unlimited ? '♾️ Pause sans limite activée' : `⏱️ Limite de ${RELAX_MINUTES} minutes remise`);
  if (state.currentScreen === 'relax') renderScreen('relax'); else updateRelaxBadge();
}
