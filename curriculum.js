// =====================================================================
// Éducajeux — activités alignées sur le Programme de formation de l'école québécoise
//  • Maternelle : Programme-cycle de l'éducation préscolaire (2021)
//    conscience phonologique (rimes, syllabes), lettres (nom, majuscules/minuscules),
//    nombres, comparer des quantités, suites logiques
//  • 4e année : Progression des apprentissages, 2e cycle du primaire
//    fractions, nombres < 100 000, décimaux et argent, géométrie et mesure,
//    conjugaison (présent, imparfait, futur simple, passé composé), homophones,
//    pluriels, accords, vocabulaire
// Chaque activité génère des questions variées ; les questions déjà vues par
// l'enfant sont mémorisées dans son profil pour éviter les répétitions.
// =====================================================================

// ---------- Outils ----------
const RQ = {
  int: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
  pick: arr => arr[Math.floor(Math.random() * arr.length)],
  shuffle: arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  sample: (arr, n) => RQ.shuffle(arr).slice(0, n)
};
function fmtNum(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }           // 47 285
function fmtDec(x, d = 2) { return x.toFixed(d).replace('.', ','); }                       // 3,25
function fmtMoney(c) { return fmtDec(c / 100) + ' $'; }                                   // 1,75 $ (cents in)
function fracHtml(a, b) { return `<span class="frac"><span>${a}</span><span>${b}</span></span>`; }
function escQ(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// Build options from a correct value + wrong values (unique, shuffled)
function makeOptions(correct, wrongs, n = 4, label = v => String(v)) {
  const seen = new Set([String(correct)]);
  const opts = [correct];
  for (const w of wrongs) {
    if (opts.length >= n) break;
    if (w === undefined || w === null || seen.has(String(w))) continue;
    seen.add(String(w)); opts.push(w);
  }
  return RQ.shuffle(opts).map(v => ({ value: String(v), label: label(v) }));
}

// ---------- Moteur de quiz commun ----------
let curQuiz = null;
let curQuizKey = '';
let quizFirstTry = true;

function freshQuestion(gameKey, gen) {
  const rk = 'recent_' + gameKey;
  const recent = state.shuffledDecks[rk] || [];
  let q = null;
  for (let i = 0; i < 60; i++) {
    q = gen();
    if (!recent.includes(q.key)) break;
    if (i === 59) recent.splice(0, Math.ceil(recent.length / 2)); // pool exhausted: forget the oldest half
  }
  recent.push(q.key);
  while (recent.length > 150) recent.shift();
  state.shuffledDecks[rk] = recent;
  return q;
}

function renderQuiz(gameKey, gen) {
  const q = freshQuestion(gameKey, gen);
  curQuiz = q; curQuizKey = gameKey; quizFirstTry = true;
  const little = state.age === '5';
  if (q.spoken && (little || q.autoSpeak)) setTimeout(() => speakText(q.spoken, false, little ? 0.8 : 0.9), 400);
  const cols = q.cols || (q.options.length === 2 ? '1fr 1fr' : q.options.length === 3 ? 'repeat(3, 1fr)' : '');
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        ${q.badge ? `<div class="read-step-badge">${q.badge}</div>` : ''}
        <div class="question-text quiz-prompt" style="display:flex; align-items:center; justify-content:center; ${little ? '' : 'font-size:1.7rem;'}">
          <span>${q.prompt}</span> ${q.spoken ? getAudioButtonHtml(q.spoken) : ''}
        </div>
        ${q.visual ? `<div class="quiz-visual">${q.visual}</div>` : ''}
        <div id="quizFeedback" class="read-feedback quiz-feedback"></div>
        <div class="answers-grid" style="${cols ? `grid-template-columns:${cols};` : ''}">
          ${q.options.map((o, i) => `<button class="btn btn-primary answer-btn quiz-opt ${q.optClass || ''}" onclick="checkQuiz(this, ${i})">${o.label}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}

window.checkQuiz = function(btn, i) {
  const q = curQuiz;
  if (!q) return;
  const fb = document.getElementById('quizFeedback');
  if (q.options[i].value === q.answer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer();
    if (fb && q.explain) fb.innerHTML = q.explain;
    if (q.reward) setTimeout(() => speakText(q.reward, true, 0.85), 700);
    setTimeout(() => { if (state.currentScreen === 'game') renderScreen('game'); }, q.explain ? 4200 : (q.reward ? 3000 : 2200));
  } else {
    quizFirstTry = false;
    highlightAnswer(btn, false);
    handleWrongAnswer();
    if (state.age === '5') speakText(q.retry || "Essaie encore !");
    if (fb && q.hint) fb.innerHTML = '💡 ' + q.hint;
  }
};

// =====================================================================
// MATERNELLE
// =====================================================================

// ---------- Les lettres (nom, majuscules / minuscules, ordre) ----------
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const LETTER_LOOKALIKE = { b: ['d', 'p', 'q'], d: ['b', 'p', 'q'], p: ['q', 'b', 'd'], q: ['p', 'd', 'b'], m: ['n', 'u', 'w'], n: ['m', 'u', 'h'], u: ['n', 'v', 'w'], i: ['l', 'j', 't'], l: ['i', 't', 'f'], j: ['i', 'g', 'y'], f: ['t', 'l', 'k'], t: ['f', 'l', 'i'], h: ['n', 'k', 'b'], v: ['w', 'u', 'y'], w: ['v', 'm', 'u'], g: ['q', 'j', 'y'], c: ['o', 'e', 'a'], o: ['c', 'a', 'e'], a: ['o', 'e', 'd'], e: ['c', 'a', 'o'] };
// How the voice should say each letter name
const LETTER_NAME = { A: 'a', B: 'bé', C: 'cé', D: 'dé', E: 'e', F: 'èfe', G: 'jé', H: 'ache', I: 'i', J: 'ji', K: 'ka', L: 'èle', M: 'ème', N: 'ène', O: 'o', P: 'pé', Q: 'ku', R: 'ère', S: 'èsse', T: 'té', U: 'u', V: 'vé', W: 'double vé', X: 'ixe', Y: 'i grec', Z: 'zède' };

function genAlphabet5() {
  const type = RQ.pick(['name', 'name', 'case', 'case', 'next']);
  if (type === 'name') {
    const L = RQ.pick(ALPHA);
    const spoken = `Trouve la lettre ${LETTER_NAME[L]}`;
    return { key: 'n' + L, prompt: 'Trouve la lettre…', spoken, optClass: 'read-text read-opt-letter',
      visual: `<button class="btn read-listen" onclick="speakText('${LETTER_NAME[L]}', true, 0.7)">🔊 Écouter la lettre</button>`,
      options: makeOptions(L, RQ.shuffle(ALPHA.filter(x => x !== L))), answer: L,
      reward: `Oui ! C'est la lettre ${LETTER_NAME[L]}` };
  }
  if (type === 'case') {
    const L = RQ.pick(ALPHA), l = L.toLowerCase();
    const wrong = RQ.shuffle([...(LETTER_LOOKALIKE[l] || []), ...RQ.sample('abcdefghijklmnopqrstuvwxyz'.split(''), 4)]);
    return { key: 'c' + L, prompt: `Trouve la même lettre en minuscule`, spoken: `Trouve la lettre ${LETTER_NAME[L]} en minuscule`,
      visual: `<div class="big-letter read-text">${L}</div>`, optClass: 'read-text read-opt-letter',
      options: makeOptions(l, wrong), answer: l, reward: `Oui ! ${LETTER_NAME[L]} majuscule et ${LETTER_NAME[L]} minuscule` };
  }
  const i = RQ.int(0, 24), L = ALPHA[i], N = ALPHA[i + 1];
  return { key: 'x' + L, prompt: `Quelle lettre vient après ?`, spoken: `Quelle lettre vient après la lettre ${LETTER_NAME[L]} ?`,
    visual: `<div class="big-letter read-text">${L} → ?</div>`, optClass: 'read-text read-opt-letter',
    options: makeOptions(N, RQ.shuffle([ALPHA[i - 1], ALPHA[i + 2], ...RQ.sample(ALPHA, 5)].filter(x => x && x !== L))), answer: N,
    reward: `Oui ! Après ${LETTER_NAME[L]}, il y a ${LETTER_NAME[N]}` };
}

// ---------- Les rimes ----------
const RHYMES = [
  [['chat', '🐱'], ['rat', '🐀'], ['plat', '🍽️']],
  [['bonbon', '🍬'], ['cochon', '🐖'], ['mouton', '🐑'], ['camion', '🚚'], ['citron', '🍋'], ['avion', '✈️'], ['ballon', '🎈']],
  [['bateau', '⛵'], ['gâteau', '🎂'], ['chapeau', '🎩'], ['oiseau', '🐦'], ['château', '🏰'], ['cadeau', '🎁'], ['seau', '🪣']],
  [['hibou', '🦉'], ['loup', '🐺'], ['kangourou', '🦘'], ['genou', '🦵']],
  [['souris', '🐭'], ['lit', '🛏️'], ['riz', '🍚'], ['fourmi', '🐜']],
  [['lapin', '🐰'], ['sapin', '🌲'], ['pain', '🍞'], ['train', '🚂'], ['raisin', '🍇'], ['main', '✋'], ['poussin', '🐥']],
  [['cerise', '🍒'], ['valise', '🧳'], ['chemise', '👔']],
  [['fusée', '🚀'], ['épée', '🗡️'], ['poupée', '🪆']],
  [['canard', '🦆'], ['renard', '🦊'], ['homard', '🦞']],
  [['nuage', '☁️'], ['fromage', '🧀'], ['plage', '🏖️']],
  [['bébé', '👶'], ['café', '☕'], ['clé', '🔑'], ['dé', '🎲']],
  [['moto', '🏍️'], ['vélo', '🚲'], ['piano', '🎹'], ['robot', '🤖']],
  [['fourchette', '🍴'], ['trompette', '🎺'], ['chaussette', '🧦'], ['lunettes', '👓']],
  [['coccinelle', '🐞'], ['échelle', '🪜'], ['poubelle', '🗑️']],
  [['tortue', '🐢'], ['laitue', '🥬']]
];
function genRhymes5() {
  let fi, fam;
  do { fi = RQ.int(0, RHYMES.length - 1); fam = RHYMES[fi]; } while (fam.length < 2);
  const [target, good] = RQ.sample(fam, 2);
  const others = RQ.sample(RHYMES.filter((_, j) => j !== fi).map(f => RQ.pick(f)), 2);
  const choices = RQ.shuffle([good, ...others]);
  return { key: target[0] + '>' + good[0], prompt: `Quel mot rime avec <b>${target[0]}</b> ?`,
    spoken: `Quel mot rime avec ${target[0]} ? ${choices.map(c => c[0]).join(', ')} ?`,
    visual: `<div class="read-picture" onclick="speakText('${target[0]}', true, 0.8)">${target[1]}</div>`,
    cols: 'repeat(3, 1fr)', optClass: 'pic-opt',
    options: choices.map(c => ({ value: c[0], label: `${c[1]}<small>${c[0]}</small>` })), answer: good[0],
    reward: `Oui ! ${target[0]}, ${good[0]} : ça rime !` };
}

// ---------- Compter les syllabes (taper dans les mains) ----------
const SYL_WORDS = [
  ['chat', '🐱', 1], ['chien', '🐕', 1], ['pain', '🍞', 1], ['train', '🚂', 1], ['main', '✋', 1], ['lait', '🥛', 1], ['nez', '👃', 1], ['pied', '🦶', 1],
  ['feu', '🔥', 1], ['loup', '🐺', 1], ['ours', '🐻', 1], ['clé', '🔑', 1], ['bus', '🚌', 1], ['jus', '🧃', 1], ['œuf', '🥚', 1], ['cœur', '❤️', 1], ['fleur', '🌸', 1], ['lit', '🛏️', 1],
  ['lapin', '🐰', 2], ['ballon', '🎈', 2], ['bateau', '⛵', 2], ['maison', '🏠', 2], ['vélo', '🚲', 2], ['moto', '🏍️', 2], ['camion', '🚚', 2], ['cadeau', '🎁', 2],
  ['gâteau', '🎂', 2], ['poisson', '🐟', 2], ['bébé', '👶', 2], ['citron', '🍋', 2], ['sapin', '🌲', 2], ['cochon', '🐖', 2], ['mouton', '🐑', 2], ['canard', '🦆', 2], ['robot', '🤖', 2], ['chapeau', '🎩', 2], ['avion', '✈️', 2],
  ['éléphant', '🐘', 3], ['papillon', '🦋', 3], ['dinosaure', '🦕', 3], ['kangourou', '🦘', 3], ['chocolat', '🍫', 3], ['parapluie', '☔', 3], ['ananas', '🍍', 3], ['escargot', '🐌', 3], ['champignon', '🍄', 3], ['crocodile', '🐊', 3],
  ['ordinateur', '💻', 4], ['hélicoptère', '🚁', 4], ['télévision', '📺', 4], ['hippopotame', '🦛', 4]
];
function genSyllables5() {
  const [w, e, n] = RQ.pick(SYL_WORDS);
  return { key: w, prompt: `Combien de syllabes ? Tape dans tes mains ! 👏`, spoken: `${w}. Combien de syllabes dans ${w} ? Tape dans tes mains !`,
    visual: `<div class="read-picture" onclick="speakText('${w}', true, 0.6)">${e}</div>
             <button class="btn read-listen" onclick="speakText('${w}', true, 0.5)">🔊 ${w}</button>`,
    options: [1, 2, 3, 4].map(k => ({ value: String(k), label: `${k}<small>${'👏'.repeat(k)}</small>` })), answer: String(n),
    optClass: 'pic-opt', reward: `Oui ! ${w} : ${n} syllabe${n > 1 ? 's' : ''}` };
}

// ---------- Les nombres (0 à 10) ----------
const NUM_WORDS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
const COUNT_EMOJIS = ['🍎', '⭐', '🐟', '🎈', '🍓', '🐞', '🌸', '🚗', '🍪', '🦆', '🐸', '⚽'];
function dotsHtml(n) {
  // dice-like layout for 1–6
  const pos = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[n];
  return `<div class="dice">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<span class="${pos.includes(i) ? 'on' : ''}"></span>`).join('')}</div>`;
}
function groupHtml(e, n) {
  let s = '';
  for (let i = 0; i < n; i++) { s += e; if (i === 4 && n > 5) s += '<br>'; }
  return s;
}
function genNumbers5() {
  const type = RQ.pick(['hear', 'hear', 'match', 'dice']);
  if (type === 'hear') {
    const n = RQ.int(0, 10);
    return { key: 'h' + n, prompt: 'Trouve le nombre…', spoken: `Trouve le nombre ${NUM_WORDS[n]}`,
      visual: `<button class="btn read-listen" onclick="speakText('${NUM_WORDS[n]}', true, 0.7)">🔊 Écouter</button>`,
      optClass: 'read-opt-letter', options: makeOptions(n, RQ.shuffle([n - 1, n + 1, ...RQ.sample([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 6)]).filter(x => x >= 0 && x <= 10)),
      answer: String(n), reward: `Oui ! ${NUM_WORDS[n]}` };
  }
  if (type === 'match') {
    const n = RQ.int(1, 9), e = RQ.pick(COUNT_EMOJIS);
    const wrongs = RQ.shuffle([n - 1, n + 1, n + 2, n - 2]).filter(x => x >= 1 && x <= 10);
    const opts = makeOptions(n, wrongs, 3, v => `<span class="grp">${groupHtml(e, v)}</span>`);
    return { key: 'm' + n + e, prompt: `Où y a-t-il <b>${n}</b> ${e} ?`, spoken: `Trouve le groupe où il y a ${NUM_WORDS[n]} ${e === '⭐' ? 'étoiles' : 'objets'}`,
      visual: `<div class="big-letter">${n}</div>`, options: opts, answer: String(n), cols: '1fr', optClass: 'grp-opt', reward: `Oui ! ${NUM_WORDS[n]}` };
  }
  const n = RQ.int(1, 6);
  return { key: 'd' + n, prompt: `Combien de points sur le dé ?`, spoken: `Combien de points sur le dé ?`, visual: dotsHtml(n),
    optClass: 'read-opt-letter', options: makeOptions(n, RQ.shuffle([1, 2, 3, 4, 5, 6])), answer: String(n), reward: `Oui ! ${NUM_WORDS[n]}` };
}

// ---------- Plus ou moins / plus grand ou plus petit ----------
function genMoreLess5() {
  const type = RQ.pick(['qty', 'qty', 'size', 'num']);
  if (type === 'qty') {
    const most = Math.random() < 0.5;
    let a = RQ.int(1, 9), b; do { b = RQ.int(1, 9); } while (Math.abs(a - b) < 1);
    const [e1, e2] = RQ.sample(COUNT_EMOJIS, 2);
    const ans = (most ? (a > b) : (a < b)) ? 'A' : 'B';
    return { key: `q${most}${a}-${b}`, prompt: `Où y en a-t-il <b>${most ? 'le plus' : 'le moins'}</b> ?`, spoken: `Où y en a-t-il ${most ? 'le plus' : 'le moins'} ?`,
      options: [{ value: 'A', label: `<span class="grp">${groupHtml(e1, a)}</span>` }, { value: 'B', label: `<span class="grp">${groupHtml(e2, b)}</span>` }],
      answer: ans, cols: '1fr 1fr', optClass: 'grp-opt', reward: most ? 'Oui ! C\'est le plus.' : 'Oui ! C\'est le moins.' };
  }
  if (type === 'size') {
    const big = Math.random() < 0.5, e = RQ.pick(['🐘', '🌳', '🏠', '🐶', '🍎', '⭐', '🚗', '🐟']);
    const sizes = RQ.shuffle([1.6, 2.6, 4.2]);
    const target = big ? Math.max(...sizes) : Math.min(...sizes);
    return { key: `s${big}${e}${sizes.join()}`, prompt: `Trouve le <b>${big ? 'plus grand' : 'plus petit'}</b>`, spoken: `Trouve le ${big ? 'plus grand' : 'plus petit'}`,
      options: sizes.map(s => ({ value: String(s), label: `<span style="font-size:${s}rem; line-height:1">${e}</span>` })), answer: String(target), cols: 'repeat(3, 1fr)', optClass: 'grp-opt',
      reward: big ? 'Oui ! Le plus grand.' : 'Oui ! Le plus petit.' };
  }
  const big = Math.random() < 0.5;
  let a = RQ.int(0, 10), b; do { b = RQ.int(0, 10); } while (a === b);
  return { key: `n${big}${a}-${b}`, prompt: `Quel nombre est le <b>${big ? 'plus grand' : 'plus petit'}</b> ?`, spoken: `Quel nombre est le ${big ? 'plus grand' : 'plus petit'} ? ${NUM_WORDS[a]} ou ${NUM_WORDS[b]} ?`,
    options: [{ value: String(a), label: String(a) }, { value: String(b), label: String(b) }], answer: String(big ? Math.max(a, b) : Math.min(a, b)), cols: '1fr 1fr', optClass: 'read-opt-letter',
    reward: `Oui ! ${NUM_WORDS[big ? Math.max(a, b) : Math.min(a, b)]}` };
}

// ---------- Les suites logiques ----------
const PATTERN_SETS = [['🔴', '🔵', '🟡', '🟢'], ['⭐', '🌙', '☀️', '☁️'], ['🐶', '🐱', '🐭', '🐰'], ['🍎', '🍌', '🍇', '🍓'], ['🔺', '🟦', '🟣', '🔶'], ['🚗', '🚲', '🚂', '✈️']];
const PATTERNS = ['AB', 'AAB', 'ABB', 'ABC', 'AABB', 'ABAC'];
function genPatterns5() {
  const set = RQ.pick(PATTERN_SETS), pat = RQ.pick(PATTERNS);
  const syms = RQ.sample(set, 3);
  const map = { A: syms[0], B: syms[1], C: syms[2] };
  const len = pat.length * 2 + RQ.int(0, pat.length - 1);
  const seq = []; for (let i = 0; i <= len; i++) seq.push(map[pat[i % pat.length]]);
  const ans = seq.pop();
  const used = [...new Set(Object.values(map).filter((_, i) => pat.includes('ABC'[i])))];
  const extra = set.filter(s => !used.includes(s));
  const opts = makeOptions(ans, RQ.shuffle([...used, ...extra]), 3);
  return { key: pat + syms.join('') + len, prompt: `Qu'est-ce qui vient après ?`, spoken: `Regarde la suite. Qu'est-ce qui vient après ?`,
    visual: `<div class="pattern-row">${seq.map(s => `<span>${s}</span>`).join('')}<span class="pattern-q">?</span></div>`,
    options: opts, answer: ans, cols: 'repeat(3, 1fr)', optClass: 'read-opt-picture', reward: 'Bravo ! Tu as trouvé la suite.' };
}

// ---------- Apprendre à lire : plus de mots et de phrases ----------
if (typeof READ_WORDS !== 'undefined') {
  READ_WORDS.push(
    { s: ['pa', 'pa'], e: '👨' }, { s: ['so', 'da'], e: '🥤' }, { s: ['ri', 're'], e: '😂' }, { s: ['ca', 'na', 'ri'], e: '🐤' },
    { s: ['a', 'vo', 'ca(t)'], e: '🥑' }, { s: ['o', 'li', 've'], e: '🫒' }, { s: ['ki', 'mo', 'no'], e: '👘' }, { s: ['pa', 'ra', 'sol'], e: '⛱️' },
    { s: ['é', 'pé(e)'], e: '🗡️' }, { s: ['lé', 'zar(d)'], e: '🦎' }, { s: ['pi', 'zza'], e: '🍕' }, { s: ['fu', 'sé(e)'], e: '🚀' },
    { s: ['ca', 'mé', 'ra'], e: '📹' }, { s: ['pi', 'lo', 'te'], e: '🧑‍✈️' }, { s: ['mé', 'tro'], e: '🚇' }, { s: ['bo', 'bo'], e: '🩹' },
    { s: ['tu', 'ba'], e: '🎺' }, { s: ['do', 'mi', 'no'], e: '🁫' }
  );
  // the domino emoji is not on every device: drop it
  READ_WORDS.splice(READ_WORDS.findIndex(w => w.e === '🁫'), 1);
}
// Sentence generator for step 5: "Zoé a une moto.", "Hugo a vu un lama.", "La pizza est là."
const READ_NAMES = ['Léo', 'Lili', 'Mila', 'Tom', 'Nina', 'Sami', 'Lola', 'Ali', 'Lina', 'Rémi', 'Zoé', 'Hugo', 'Malik', 'Inès', 'Noé', 'Maya'];
const READ_OBJECTS = [
  ['moto', 'une', '🏍️'], ['vélo', 'un', '🚲'], ['valise', 'une', '🧳'], ['tomate', 'une', '🍅'], ['radio', 'une', '📻'], ['robe', 'une', '👗'],
  ['banane', 'une', '🍌'], ['piano', 'un', '🎹'], ['taxi', 'un', '🚕'], ['tulipe', 'une', '🌷'], ['ananas', 'un', '🍍'], ['avocat', 'un', '🥑'],
  ['olive', 'une', '🫒'], ['kimono', 'un', '👘'], ['parasol', 'un', '⛱️'], ['soda', 'un', '🥤'], ['pizza', 'une', '🍕'], ['canapé', 'un', '🛋️'],
  ['café', 'un', '☕'], ['salade', 'une', '🥗'], ['lama', 'un', '🦙'], ['canari', 'un', '🐤'], ['lézard', 'un', '🦎'], ['robot', 'un', '🤖'], ['fusée', 'une', '🚀']
];
function makeReadSentence() {
  const [w, art, e] = RQ.pick(READ_OBJECTS), name = RQ.pick(READ_NAMES);
  const t = RQ.int(0, 3);
  const def = /^[aeiouéèh]/i.test(w) ? "L'" : (art === 'une' ? 'La' : 'Le');
  const text = [
    `${name} a ${art} ${w}.`,
    `${name} a vu ${art} ${w}.`,
    `${def}${def === "L'" ? '' : ' '}${w} est là.`,
    `Papa a ${art} ${w}.`
  ][t];
  return { t: text, e };
}

// =====================================================================
// 4e ANNÉE — MATHÉMATIQUE
// =====================================================================

// ---------- Fractions ----------
const FRAC_NAMES = { 2: 'demi', 3: 'tiers', 4: 'quart', 5: 'cinquième', 6: 'sixième', 8: 'huitième', 10: 'dixième' };
function fracBarSvg(k, n) {
  const w = 300, h = 50, pw = w / n;
  let s = `<svg viewBox="0 0 ${w + 4} ${h + 4}" class="frac-svg">`;
  for (let i = 0; i < n; i++) s += `<rect x="${2 + i * pw}" y="2" width="${pw}" height="${h}" fill="${i < k ? '#4ECDC4' : '#fff'}" stroke="#2d3436" stroke-width="2"/>`;
  return s + '</svg>';
}
function fracPieSvg(k, n) {
  const r = 70, cx = 75, cy = 75;
  let s = `<svg viewBox="0 0 150 150" class="frac-svg" style="max-width:170px">`;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    s += `<path d="M${cx},${cy} L${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${1 / n > 0.5 ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z" fill="${i < k ? '#FF6B6B' : '#fff'}" stroke="#2d3436" stroke-width="2"/>`;
  }
  return s + '</svg>';
}
function fracWord(a, b) {
  if (b === 2) return a === 1 ? 'un demi' : `${NUM_WORDS[a] || a} demis`;
  const name = FRAC_NAMES[b] || (b === 7 ? 'septième' : b === 9 ? 'neuvième' : b + 'e');
  const plural = a > 1 && !name.endsWith('s') ? name + 's' : name;
  return `${a === 1 ? 'un' : NUM_WORDS[a]} ${plural}`;
}
function genFractions9() {
  const type = RQ.pick(['shade', 'shade', 'compare', 'equiv', 'ofset', 'word']);
  if (type === 'shade') {
    const n = RQ.pick([2, 3, 4, 5, 6, 8, 10]), k = RQ.int(1, n - 1), pie = Math.random() < 0.5 && n <= 8;
    const wrong = [[n - k, n], [k, n + 1], [n, k], [k + 1, n], [k, n - 1]].filter(([a, b]) => a > 0 && b > 1).map(([a, b]) => `${a}/${b}`);
    return { key: `s${k}/${n}${pie}`, prompt: 'Quelle fraction est coloriée ?', visual: pie ? fracPieSvg(k, n) : fracBarSvg(k, n),
      options: makeOptions(`${k}/${n}`, wrong, 4, v => fracHtml(...v.split('/'))), answer: `${k}/${n}`,
      explain: `${k} partie${k > 1 ? 's' : ''} coloriée${k > 1 ? 's' : ''} sur ${n} parties égales = ${fracHtml(k, n)}` };
  }
  if (type === 'compare') {
    if (Math.random() < 0.5) {
      const n = RQ.pick([4, 5, 6, 8, 10]), nums = RQ.sample([1, 2, 3, 4, 5, 6, 7, 8, 9].filter(x => x < n), 3), big = Math.random() < 0.6;
      const ans = big ? Math.max(...nums) : Math.min(...nums);
      return { key: `c${n}${nums.join()}${big}`, prompt: `Quelle fraction est la <b>${big ? 'plus grande' : 'plus petite'}</b> ?`,
        options: nums.map(a => ({ value: String(a), label: fracHtml(a, n) })), answer: String(ans), cols: 'repeat(3, 1fr)',
        explain: `Même dénominateur (${n}) : on compare les numérateurs.` };
    }
    const dens = RQ.sample([2, 3, 4, 5, 6, 8, 10], 3), big = Math.random() < 0.5;
    const ans = big ? Math.min(...dens) : Math.max(...dens);
    return { key: `u${dens.join()}${big}`, prompt: `Quelle fraction est la <b>${big ? 'plus grande' : 'plus petite'}</b> ?`,
      options: dens.map(d => ({ value: String(d), label: fracHtml(1, d) })), answer: String(ans), cols: 'repeat(3, 1fr)',
      explain: `Plus on coupe en morceaux, plus chaque morceau est petit : ${fracHtml(1, Math.min(...dens))} > ${fracHtml(1, Math.max(...dens))}` };
  }
  if (type === 'equiv') {
    const [a, b] = RQ.pick([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5]]), m = RQ.int(2, 4);
    const good = `${a * m}/${b * m}`;
    const wrong = [`${a * m}/${b * m + 1}`, `${a + m}/${b + m}`, `${a * m}/${b}`, `${a}/${b * m}`, `${a * m + 1}/${b * m}`];
    return { key: `e${a}/${b}x${m}`, prompt: `Quelle fraction est équivalente à ${fracHtml(a, b)} ?`,
      options: makeOptions(good, wrong, 4, v => fracHtml(...v.split('/'))), answer: good,
      explain: `${fracHtml(a, b)} = ${fracHtml(a * m, b * m)} : on multiplie le haut et le bas par ${m}.` };
  }
  if (type === 'ofset') {
    const b = RQ.pick([2, 3, 4, 5]), q = RQ.int(2, 6), total = b * q, a = b === 2 ? 1 : RQ.int(1, b - 1);
    const item = RQ.pick([['billes', '🔵'], ['pommes', '🍎'], ['étoiles', '⭐'], ['poissons', '🐟']]);
    const ans = a * q;
    return { key: `o${a}/${b}of${total}${item[0]}`, prompt: `Combien font ${fracHtml(a, b)} de ${total} ${item[0]} ?`,
      visual: `<div class="grp" style="font-size:1.8rem; max-width:420px; margin:auto;">${item[1].repeat(total)}</div>`,
      options: makeOptions(ans, [q, ans + q, total - ans, ans - 1, ans + 1].filter(x => x > 0)), answer: String(ans),
      explain: `${total} ÷ ${b} = ${q}, puis ${q} × ${a} = ${ans}` };
  }
  const n = RQ.pick([2, 3, 4, 5, 6, 8, 10]), k = RQ.int(1, n - 1);
  const good = fracWord(k, n);
  const wrongs = [fracWord(n - k > 0 ? n - k : 1, n), `${NUM_WORDS[n]} ${FRAC_NAMES[k + 1] || 'tiers'}`, fracWord(k, n === 10 ? 8 : n + (n === 6 ? 2 : 1)), fracWord(k + 1 < n ? k + 1 : 1, n)];
  return { key: `w${k}/${n}`, prompt: `Comment lit-on cette fraction ?`, visual: `<div class="big-frac">${fracHtml(k, n)}</div>`,
    options: makeOptions(good, wrongs), answer: good, cols: '1fr 1fr', explain: `${fracHtml(k, n)} se lit « ${good} ».` };
}

// ---------- Nombres jusqu'à 100 000 ----------
const PLACES = [['unités', 1], ['dizaines', 10], ['centaines', 100], ['unités de mille', 1000], ['dizaines de mille', 10000]];
function genNumbers9() {
  const type = RQ.pick(['digit', 'value', 'compare', 'compose', 'parity', 'multiple']);
  if (type === 'digit') {
    let n; do { n = RQ.int(10000, 99999); } while (new Set(String(n)).size < 5);
    const p = RQ.int(0, 4), d = Math.floor(n / PLACES[p][1]) % 10;
    const others = String(n).split('').map(Number).filter(x => x !== d);
    return { key: `d${n}${p}`, prompt: `Dans <b>${fmtNum(n)}</b>, quel est le chiffre des <b>${PLACES[p][0]}</b> ?`,
      options: makeOptions(d, others), answer: String(d), explain: placeTable(n) };
  }
  if (type === 'value') {
    let n; do { n = RQ.int(10000, 99999); } while (new Set(String(n)).size < 5 || String(n).includes('0'));
    const p = RQ.int(1, 4), d = Math.floor(n / PLACES[p][1]) % 10, v = d * PLACES[p][1];
    return { key: `v${n}${p}`, prompt: `Dans <b>${fmtNum(n)}</b>, que vaut le chiffre <b>${d}</b> ?`,
      options: makeOptions(v, [d * PLACES[p][1] * 10, d * PLACES[p][1] / 10, d, d * PLACES[(p + 2) % 5][1]].filter(x => x >= 1 && x < 1000000), 4, fmtNum),
      answer: String(v), explain: placeTable(n) };
  }
  if (type === 'compare') {
    const base = RQ.int(10000, 98000), big = Math.random() < 0.5;
    const swap = s => { const a = s.split(''); const i = RQ.int(1, 3); [a[i], a[i + 1]] = [a[i + 1], a[i]]; return Number(a.join('')); };
    const set = [...new Set([base, swap(String(base)), base + RQ.int(1, 90), base - RQ.int(100, 900), base + 1000 * RQ.int(1, 3)])].slice(0, 4);
    const ans = big ? Math.max(...set) : Math.min(...set);
    return { key: `c${set.join()}${big}`, prompt: `Quel est le <b>${big ? 'plus grand' : 'plus petit'}</b> nombre ?`,
      options: RQ.shuffle(set).map(v => ({ value: String(v), label: fmtNum(v) })), answer: String(ans), cols: '1fr 1fr',
      explain: `On compare les chiffres de gauche à droite, en commençant par les dizaines de mille.` };
  }
  if (type === 'compose') {
    const digits = [RQ.int(1, 9), RQ.int(0, 9), RQ.int(0, 9), RQ.int(0, 9), RQ.int(0, 9)];
    const n = Number(digits.join(''));
    const parts = digits.map((d, i) => d * 10 ** (4 - i)).filter(x => x > 0);
    const wrong = [Number(digits.filter(x => x).join('')), n + 1000, n - 100 > 0 ? n - 100 : n + 100, Number([digits[0], digits[1], digits[3], digits[2], digits[4]].join(''))];
    return { key: `p${n}`, prompt: `${parts.map(fmtNum).join(' + ')} = ?`, options: makeOptions(n, wrong, 4, fmtNum), answer: String(n), cols: '1fr 1fr',
      explain: placeTable(n) };
  }
  if (type === 'parity') {
    const even = Math.random() < 0.5, nums = [];
    while (nums.length < 4) { const x = RQ.int(100, 9999); if (!nums.includes(x)) nums.push(x); }
    const fix = (x, wantEven) => (x % 2 === 0) === wantEven ? x : x + 1;
    const ans = fix(nums[0], even), others = nums.slice(1).map(x => fix(x, !even));
    return { key: `e${ans}${even}`, prompt: `Lequel est un nombre <b>${even ? 'pair' : 'impair'}</b> ?`, options: makeOptions(ans, others, 4, fmtNum), answer: String(ans), cols: '1fr 1fr',
      explain: `Un nombre ${even ? 'pair' : 'impair'} se termine par ${even ? '0, 2, 4, 6 ou 8' : '1, 3, 5, 7 ou 9'}.` };
  }
  const m = RQ.pick([2, 3, 4, 5, 10]), k = RQ.int(3, 12), ans = m * k;
  const wrongs = [ans + 1, ans - 1, ans + 2, ans + m + 1].filter(x => x % m !== 0);
  return { key: `m${m}x${k}`, prompt: `Lequel est un <b>multiple de ${m}</b> ?`, options: makeOptions(ans, wrongs), answer: String(ans),
    explain: `${m} × ${k} = ${ans}` };
}
function placeTable(n) {
  const s = String(n).padStart(5, ' ');
  const heads = ['DM', 'UM', 'C', 'D', 'U'];
  return `<table class="place-table"><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr><tr>${s.split('').map(c => `<td>${c.trim()}</td>`).join('')}</tr></table>`;
}

// ---------- Décimaux et argent ----------
const PRICES = [['un jus', '🧃'], ['une pomme', '🍎'], ['un crayon', '✏️'], ['une gomme à effacer', '🧽'], ['un biscuit', '🍪'], ['un cahier', '📒'], ['une balle', '⚾'], ['un muffin', '🧁'], ['un livre', '📕'], ['une règle', '📏']];
function genDecimals9() {
  const type = RQ.pick(['compare', 'place', 'change', 'total', 'fraction']);
  if (type === 'compare') {
    const whole = RQ.int(0, 9), big = Math.random() < 0.5;
    const t = RQ.int(1, 8), h = RQ.int(1, 9);
    const set = [...new Set([whole + t / 10, whole + t / 10 + h / 100, whole + (t + 1) / 100, whole + (t - 1) / 10 + RQ.int(5, 9) / 100].map(x => Math.round(x * 100) / 100))].slice(0, 4);
    const ans = big ? Math.max(...set) : Math.min(...set);
    const show = x => (Math.round(x * 100) % 10 === 0 ? fmtDec(x, 1) : fmtDec(x, 2));
    return { key: `c${set.join()}${big}`, prompt: `Quel nombre est le <b>${big ? 'plus grand' : 'plus petit'}</b> ?`,
      options: RQ.shuffle(set).map(v => ({ value: String(v), label: show(v) })), answer: String(ans), cols: '1fr 1fr',
      explain: `Compare d'abord les dixièmes, puis les centièmes. Ex. : 0,4 = 0,40 > 0,35` };
  }
  if (type === 'place') {
    const n = RQ.int(1, 99), t = RQ.int(1, 9), h = RQ.int(1, 9), x = `${n},${t}${h}`;
    const dixiemes = Math.random() < 0.5;
    return { key: `p${x}${dixiemes}`, prompt: `Dans <b>${x}</b>, quel est le chiffre des <b>${dixiemes ? 'dixièmes' : 'centièmes'}</b> ?`,
      options: makeOptions(dixiemes ? t : h, [dixiemes ? h : t, n % 10, Math.floor(n / 10) || RQ.int(1, 9), RQ.int(0, 9)]), answer: String(dixiemes ? t : h),
      explain: `Après la virgule : 1er chiffre = dixièmes, 2e chiffre = centièmes.` };
  }
  if (type === 'change') {
    const [item, e] = RQ.pick(PRICES), price = RQ.int(5, 79) * 5, paid = price <= 200 ? RQ.pick([200, 500]) : 500;
    const ans = paid - price;
    return { key: `ch${item}${price}${paid}`, prompt: `${e} ${item[0].toUpperCase() + item.slice(1)} coûte <b>${fmtMoney(price)}</b>. Tu paies avec <b>${fmtMoney(paid)}</b>. Combien te remet-on ?`,
      options: makeOptions(ans, [ans + 10, ans - 5, ans + 100, paid - price - 50, ans + 25].filter(x => x > 0), 4, fmtMoney), answer: String(ans), cols: '1fr 1fr',
      explain: `${fmtMoney(paid)} − ${fmtMoney(price)} = ${fmtMoney(ans)}` };
  }
  if (type === 'total') {
    const [[i1, e1], [i2, e2]] = RQ.sample(PRICES, 2), p1 = RQ.int(2, 60) * 5, p2 = RQ.int(2, 60) * 5, ans = p1 + p2;
    return { key: `t${i1}${p1}${i2}${p2}`, prompt: `${e1} ${i1[0].toUpperCase() + i1.slice(1)} à <b>${fmtMoney(p1)}</b> et ${e2} ${i2} à <b>${fmtMoney(p2)}</b>. Combien en tout ?`,
      options: makeOptions(ans, [ans + 10, ans - 10, ans + 100, ans - 100, ans + 5].filter(x => x > 0), 4, fmtMoney), answer: String(ans), cols: '1fr 1fr',
      explain: `${fmtMoney(p1)} + ${fmtMoney(p2)} = ${fmtMoney(ans)}` };
  }
  const pairs = [['1/2', '0,5'], ['1/4', '0,25'], ['3/4', '0,75'], ['1/10', '0,1'], ['3/10', '0,3'], ['7/10', '0,7'], ['1/100', '0,01'], ['25/100', '0,25'], ['9/10', '0,9'], ['45/100', '0,45']];
  const [f, d] = RQ.pick(pairs);
  const wrongs = RQ.shuffle(pairs.filter(p => p[1] !== d).map(p => p[1]));
  return { key: `f${f}`, prompt: `${fracHtml(...f.split('/'))} = ?`, options: makeOptions(d, [...wrongs, f.replace('/', ',')]), answer: d,
    explain: `${fracHtml(...f.split('/'))} = ${d}` };
}

// ---------- Géométrie et mesure ----------
function angleSvg(deg) {
  const r = 110, cx = 30, cy = 140, rad = deg * Math.PI / 180;
  const x = cx + r * Math.cos(-rad), y = cy + r * Math.sin(-rad);
  const ax = cx + 30 * Math.cos(-rad / 2), ay = cy + 30 * Math.sin(-rad / 2);
  return `<svg viewBox="-10 0 ${deg > 90 ? 220 : 180} 160" class="geo-svg">
    <line x1="${cx}" y1="${cy}" x2="${cx + r + 20}" y2="${cy}" stroke="#2d3436" stroke-width="5" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#2d3436" stroke-width="5" stroke-linecap="round"/>
    <path d="M${cx + 30},${cy} A30,30 0 0 0 ${(cx + 30 * Math.cos(-rad)).toFixed(1)},${(cy + 30 * Math.sin(-rad)).toFixed(1)}" fill="none" stroke="#FF6B6B" stroke-width="4"/>
  </svg>`.replace(/(\d+\.\d)\d*/g, '$1');
}
const SHAPES = {
  'carré': '20,20 120,20 120,120 20,120',
  'rectangle': '10,35 190,35 190,115 10,115',
  'losange': '100,8 165,75 100,142 35,75',
  'parallélogramme': '50,30 190,30 150,120 10,120',
  'trapèze': '60,30 140,30 190,120 10,120',
  'triangle': '100,15 185,130 15,130',
  'pentagone': '100,10 180,68 150,140 50,140 20,68',
  'hexagone': '55,15 145,15 190,80 145,145 55,145 10,80'
};
const SHAPE_CLUES = {
  'carré': '4 côtés égaux et 4 angles droits',
  'rectangle': '4 angles droits et des côtés opposés égaux (pas tous égaux)',
  'losange': '4 côtés égaux, mais pas d\'angle droit',
  'parallélogramme': '2 paires de côtés parallèles, sans angle droit',
  'trapèze': 'une seule paire de côtés parallèles'
};
const SOLIDS = [
  ['cube', 6, 12, 8], ['prisme à base rectangulaire', 6, 12, 8], ['prisme à base triangulaire', 5, 9, 6],
  ['pyramide à base carrée', 5, 8, 5], ['pyramide à base triangulaire', 4, 6, 4]
];
const UNITS = [['m', 'cm', 100], ['cm', 'mm', 10], ['dm', 'cm', 10], ['m', 'dm', 10], ['m', 'mm', 1000]];
function fmtTime(min) { min = ((min % 1440) + 1440) % 1440; const h = Math.floor(min / 60), m = min % 60; return `${h} h ${String(m).padStart(2, '0')}`; }
function genGeometry9() {
  const type = RQ.pick(['angle', 'shape', 'clue', 'perim', 'area', 'solid', 'time', 'units']);
  if (type === 'angle') {
    const kind = RQ.pick(['droit', 'aigu', 'obtus']);
    const deg = kind === 'droit' ? 90 : kind === 'aigu' ? RQ.int(25, 65) : RQ.int(115, 155);
    return { key: `a${deg}`, prompt: `Quel type d'angle ?`, visual: angleSvg(deg),
      options: ['aigu', 'droit', 'obtus'].map(v => ({ value: v, label: `angle ${v}` })), answer: kind, cols: 'repeat(3, 1fr)',
      explain: `Aigu : plus petit qu'un angle droit. Droit : comme le coin d'une feuille. Obtus : plus grand qu'un angle droit.` };
  }
  if (type === 'shape') {
    const name = RQ.pick(Object.keys(SHAPES));
    return { key: `s${name}`, prompt: `Comment s'appelle cette figure ?`, visual: `<svg viewBox="0 0 200 150" class="geo-svg"><polygon points="${SHAPES[name]}" fill="#FFE66D" stroke="#2d3436" stroke-width="4"/></svg>`,
      options: makeOptions(name, RQ.shuffle(Object.keys(SHAPES))), answer: name, cols: '1fr 1fr', explain: SHAPE_CLUES[name] ? `${name[0].toUpperCase() + name.slice(1)} : ${SHAPE_CLUES[name]}.` : '' };
  }
  if (type === 'clue') {
    const name = RQ.pick(Object.keys(SHAPE_CLUES));
    return { key: `q${name}`, prompt: `Quel quadrilatère a <b>${SHAPE_CLUES[name]}</b> ?`, options: makeOptions(name, RQ.shuffle(Object.keys(SHAPE_CLUES))), answer: name, cols: '1fr 1fr' };
  }
  if (type === 'perim') {
    const L = RQ.int(4, 15), l = RQ.int(2, L - 1), ans = 2 * (L + l);
    return { key: `p${L}x${l}`, prompt: `Quel est le <b>périmètre</b> de ce rectangle ?`,
      visual: `<svg viewBox="0 0 260 150" class="geo-svg"><rect x="40" y="20" width="180" height="${40 + l * 6}" fill="#E3FAFC" stroke="#2d3436" stroke-width="4"/>
        <text x="130" y="14" text-anchor="middle" font-size="18" font-weight="bold">${L} cm</text><text x="30" y="${25 + (40 + l * 6) / 2}" text-anchor="end" font-size="18" font-weight="bold">${l} cm</text></svg>`,
      options: makeOptions(ans, [L * l, L + l, 2 * L + l, ans + 2], 4, v => `${v} cm`), answer: String(ans),
      explain: `Périmètre = tour de la figure : ${L} + ${l} + ${L} + ${l} = ${ans} cm` };
  }
  if (type === 'area') {
    const a = RQ.int(2, 7), b = RQ.int(2, 5), ans = a * b, c = 30;
    let grid = `<svg viewBox="0 0 ${a * c + 4} ${b * c + 4}" class="geo-svg" style="max-width:${a * 40}px">`;
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) grid += `<rect x="${2 + i * c}" y="${2 + j * c}" width="${c}" height="${c}" fill="#FFE3E3" stroke="#2d3436" stroke-width="1.5"/>`;
    return { key: `r${a}x${b}`, prompt: `Quelle est l'<b>aire</b> de ce rectangle (en carrés-unités) ?`, visual: grid + '</svg>',
      options: makeOptions(ans, [2 * (a + b), a + b, ans + a, ans - b].filter(x => x > 0)), answer: String(ans),
      explain: `${b} rangées de ${a} carrés : ${a} × ${b} = ${ans} carrés-unités` };
  }
  if (type === 'solid') {
    const [name, f, e, v] = RQ.pick(SOLIDS), what = RQ.pick([['faces', f], ['arêtes', e], ['sommets', v]]);
    return { key: `o${name}${what[0]}`, prompt: `Combien de <b>${what[0]}</b> a un ${name} ?`,
      options: makeOptions(what[1], [f, e, v, what[1] + 1, what[1] - 1, what[1] + 2].filter(x => x > 0)), answer: String(what[1]),
      explain: `${name[0].toUpperCase() + name.slice(1)} : ${f} faces, ${e} arêtes, ${v} sommets.` };
  }
  if (type === 'time') {
    const start = RQ.int(7 * 12, 19 * 12) * 5, dur = RQ.pick([15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90]), ans = start + dur;
    const act = RQ.pick(['Le film', 'La partie de soccer', 'Le cours de natation', 'La récréation', 'Le spectacle', 'La pratique de hockey']);
    const fem = act.startsWith('La');
    return { key: `t${start}+${dur}`, prompt: `${act} commence à <b>${fmtTime(start)}</b> et dure <b>${dur} minutes</b>. À quelle heure ${fem ? 'finit-elle' : 'finit-il'} ?`,
      options: makeOptions(fmtTime(ans), [fmtTime(ans + 10), fmtTime(ans - 10), fmtTime(ans + 60), fmtTime(start + dur % 60), fmtTime(ans + 5)]), answer: fmtTime(ans), cols: '1fr 1fr',
      explain: `${fmtTime(start)} + ${dur} min = ${fmtTime(ans)}` };
  }
  const [from, to, f] = RQ.pick(UNITS), q = RQ.int(2, 9), ans = q * f;
  return { key: `u${q}${from}${to}`, prompt: `${q} ${from} = ? ${to}`, options: makeOptions(ans, [q * f * 10, q * f / 10, q + f, q * 10 === ans ? q * 100 : q * 10].filter(x => x >= 1 && Number.isInteger(x)), 4, v => `${fmtNum(v)} ${to}`),
    answer: String(ans), cols: '1fr 1fr', explain: `1 ${from} = ${fmtNum(f)} ${to}, donc ${q} ${from} = ${fmtNum(ans)} ${to}` };
}

// =====================================================================
// 4e ANNÉE — FRANÇAIS
// =====================================================================

// ---------- Conjugaison : présent, imparfait, futur simple, passé composé ----------
const PRONOUNS = [['je', 0], ['tu', 1], ['il', 2], ['elle', 2], ['nous', 3], ['vous', 4], ['ils', 5], ['elles', 5]];
const TENSES = ['présent', 'imparfait', 'futur simple', 'passé composé'];
const AVOIR_PRES = ['ai', 'as', 'a', 'avons', 'avez', 'ont'];
const ETRE_PRES = ['suis', 'es', 'est', 'sommes', 'êtes', 'sont'];
const IMP_END = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'];
const FUT_END = ['ai', 'as', 'a', 'ons', 'ez', 'ont'];
const ER_VERBS = ['chanter', 'jouer', 'parler', 'marcher', 'danser', 'regarder', 'dessiner', 'sauter', 'chercher', 'trouver', 'aimer', 'écouter', 'demander', 'raconter'];
const IR_VERBS = ['finir', 'choisir', 'grandir', 'réussir', 'remplir', 'rougir', 'bâtir', 'nourrir'];
function conj(verb, tense, p) {
  const irr = {
    'être': { 'présent': ETRE_PRES, 'imparfait': IMP_END.map(e => 'ét' + e), 'futur simple': FUT_END.map(e => 'ser' + e), pp: 'été' },
    'avoir': { 'présent': AVOIR_PRES, 'imparfait': IMP_END.map(e => 'av' + e), 'futur simple': FUT_END.map(e => 'aur' + e), pp: 'eu' },
    'aller': { 'présent': ['vais', 'vas', 'va', 'allons', 'allez', 'vont'], 'imparfait': IMP_END.map(e => 'all' + e), 'futur simple': FUT_END.map(e => 'ir' + e), pp: 'allé' },
    'faire': { 'présent': ['fais', 'fais', 'fait', 'faisons', 'faites', 'font'], 'imparfait': IMP_END.map(e => 'fais' + e), 'futur simple': FUT_END.map(e => 'fer' + e), pp: 'fait' }
  };
  if (irr[verb]) {
    if (tense === 'passé composé') {
      if (verb === 'aller') return ETRE_PRES[p] + ' ' + ['allé(e)', 'allé(e)', 'allé', 'allé(e)s', 'allé(e)s', 'allés'][p];
      return AVOIR_PRES[p] + ' ' + irr[verb].pp;
    }
    return irr[verb][tense][p];
  }
  if (verb.endsWith('ir')) {
    const st = verb.slice(0, -2);
    if (tense === 'présent') return st + ['is', 'is', 'it', 'issons', 'issez', 'issent'][p];
    if (tense === 'imparfait') return st + 'iss' + IMP_END[p];
    if (tense === 'futur simple') return verb + FUT_END[p];
    return AVOIR_PRES[p] + ' ' + st + 'i';
  }
  const st = verb.slice(0, -2);
  if (tense === 'présent') return st + ['e', 'es', 'e', 'ons', 'ez', 'ent'][p];
  if (tense === 'imparfait') return st + IMP_END[p];
  if (tense === 'futur simple') return verb + FUT_END[p];
  return AVOIR_PRES[p] + ' ' + st + 'é';
}
function withPronoun(pron, form) {
  let txt = pron === 'je' && /^[aeiouéèêh]/i.test(form) ? "j'" + form : pron + ' ' + form;
  if (pron === 'elle' && form.includes('allé')) txt = txt.replace('allé', 'allée');
  if (pron === 'elles' && form.includes('allés')) txt = txt.replace('allés', 'allées');
  return txt;
}
function genConjugation9() {
  const verb = RQ.pick([...ER_VERBS, ...ER_VERBS, ...IR_VERBS, 'être', 'avoir', 'aller', 'faire', 'être', 'avoir', 'aller', 'faire']);
  const [pron, p] = RQ.pick(PRONOUNS), tense = RQ.pick(TENSES);
  const type = RQ.pick(['form', 'form', 'which', 'infinitive']);
  const good = withPronoun(pron, conj(verb, tense, p));
  if (type === 'form') {
    const otherTenses = TENSES.filter(t => t !== tense).map(t => withPronoun(pron, conj(verb, t, p)));
    const otherP = [0, 1, 2, 3, 4, 5].filter(x => x !== p && conj(verb, tense, x) !== conj(verb, tense, p));
    const wrongPerson = withPronoun(pron, conj(verb, tense, RQ.pick(otherP)));
    return { key: `f${verb}${tense}${pron}`, prompt: `Conjugue <b>${verb}</b> ${tense === 'imparfait' ? "à l'" : 'au '}<b>${tense}</b> :`, visual: `<div class="big-word read-text">${pron === 'je' ? 'je / j\'' : pron} …</div>`,
      options: makeOptions(good, RQ.shuffle([wrongPerson, ...RQ.sample(otherTenses, 2), ...otherTenses])), answer: good, cols: '1fr 1fr', optClass: 'read-text text-opt',
      explain: `${verb[0].toUpperCase() + verb.slice(1)}, ${tense} : ${good}` };
  }
  if (type === 'which') {
    return { key: `w${verb}${tense}${pron}`, prompt: `À quel temps est ce verbe ?`, visual: `<div class="big-word read-text">${good[0].toUpperCase() + good.slice(1)}</div>`,
      options: TENSES.map(t => ({ value: t, label: t })), answer: tense, cols: '1fr 1fr', optClass: 'text-opt',
      explain: tenseHint(tense) };
  }
  const pool = [...ER_VERBS, ...IR_VERBS, 'être', 'avoir', 'aller', 'faire'].filter(v => v !== verb);
  const lookalike = { 'être': ['étudier', 'avoir'], 'avoir': ['aller', 'être'], 'aller': ['avoir', 'allumer'], 'faire': ['finir', 'fermer'] }[verb] || [];
  return { key: `i${verb}${tense}${pron}`, prompt: `Quel est l'<b>infinitif</b> de ce verbe ?`, visual: `<div class="big-word read-text">${good[0].toUpperCase() + good.slice(1)}</div>`,
    options: makeOptions(verb, [...lookalike, ...RQ.sample(pool, 4)]), answer: verb, cols: '1fr 1fr', optClass: 'read-text text-opt',
    explain: `« ${good} » vient du verbe ${verb}.` };
}
function tenseHint(t) {
  return {
    'présent': 'Présent : maintenant (je chante, nous finissons).',
    'imparfait': 'Imparfait : terminaisons -ais, -ait, -ions, -iez, -aient.',
    'futur simple': 'Futur simple : plus tard (je chanterai, ils feront).',
    'passé composé': 'Passé composé : 2 mots, avoir ou être + participe passé (j\'ai chanté).'
  }[t];
}

// ---------- Orthographe : homophones, pluriels, accords ----------
const HOMOPHONES = [
  ['Léo ___ un vélo rouge.', 'a', 'à'], ['Je vais ___ l\'école à pied.', 'à', 'a'], ['Ma sœur ___ mal à la tête.', 'a', 'à'], ['Nous jouons ___ la balle.', 'à', 'a'],
  ['Mon frère ___ huit ans.', 'a', 'à'], ['Il habite ___ Québec.', 'à', 'a'], ['Maman ___ fait un gâteau.', 'a', 'à'], ['Le chat dort ___ côté du chien.', 'à', 'a'],
  ['Le ciel ___ bleu.', 'est', 'et'], ['J\'ai un chat ___ un chien.', 'et', 'est'], ['Mon ami ___ malade.', 'est', 'et'], ['Il mange une pomme ___ une poire.', 'et', 'est'],
  ['Ce film ___ très drôle.', 'est', 'et'], ['Léa ___ Tom jouent dehors.', 'et', 'est'], ['L\'eau ___ froide ce matin.', 'est', 'et'],
  ['Ils ___ partis à la plage.', 'sont', 'son'], ['Il cherche ___ chandail.', 'son', 'sont'], ['Les enfants ___ contents.', 'sont', 'son'], ['Elle range ___ sac.', 'son', 'sont'],
  ['Les pommes ___ rouges.', 'sont', 'son'], ['Paul a perdu ___ crayon.', 'son', 'sont'],
  ['Mes amis ___ un chien.', 'ont', 'on'], ['___ va au parc demain.', 'On', 'Ont'], ['Ils ___ gagné la partie.', 'ont', 'on'], ['___ mange à midi.', 'On', 'Ont'], ['Les oiseaux ___ chanté ce matin.', 'ont', 'on'],
  ['Elle met ___ bottes pour sortir.', 'ses', 'ces'], ['Regarde ___ beaux nuages !', 'ces', 'ses'], ['Il a oublié ___ livres chez lui.', 'ses', 'ces'], ['___ fleurs-là sentent bon.', 'Ces', 'Ses'],
  ['Veux-tu du jus ___ du lait ?', 'ou', 'où'], ['___ est mon chapeau ?', 'Où', 'Ou'], ['Je ne sais pas ___ il habite.', 'où', 'ou'], ['Tu préfères le rouge ___ le bleu ?', 'ou', 'où']
];
const HOMO_TIPS = {
  'a': '« a » = verbe avoir (on peut dire « avait »).', 'à': '« à » = petit mot invariable (on ne peut pas dire « avait »).',
  'est': '« est » = verbe être (on peut dire « était »).', 'et': '« et » = pour ajouter (on peut dire « et puis »).',
  'sont': '« sont » = verbe être (on peut dire « étaient »).', 'son': '« son » = à lui ou à elle (on peut dire « mon »).',
  'ont': '« ont » = verbe avoir (on peut dire « avaient »).', 'on': '« on » = pronom (on peut dire « il »).',
  'ses': '« ses » = à lui ou à elle (on peut dire « mes »).', 'ces': '« ces » = pour montrer (on peut dire « ces … -là »).',
  'ou': '« ou » = ou bien.', 'où': '« où » = un lieu, un endroit.'
};
const PLURALS = [
  ['cheval', 'chevaux', ['chevals', 'chevaus', 'chevauxs']], ['journal', 'journaux', ['journals', 'journeaux', 'journauxs']], ['animal', 'animaux', ['animals', 'animeaux', 'animaus']],
  ['hôpital', 'hôpitaux', ['hôpitals', 'hôpitaus', 'hôpiteaux']], ['bateau', 'bateaux', ['bateaus', 'bateau', 'bateauxs']], ['gâteau', 'gâteaux', ['gâteaus', 'gâteau', 'gâteaues']],
  ['oiseau', 'oiseaux', ['oiseaus', 'oiseau', 'oisaux']], ['cheveu', 'cheveux', ['cheveus', 'cheveu', 'chevaux']], ['jeu', 'jeux', ['jeus', 'jeu', 'jeuxs']],
  ['feu', 'feux', ['feus', 'feu', 'faux']], ['hibou', 'hiboux', ['hibous', 'hibou', 'hiboues']], ['bijou', 'bijoux', ['bijous', 'bijou', 'bijoues']],
  ['genou', 'genoux', ['genous', 'genou', 'genouxs']], ['caillou', 'cailloux', ['caillous', 'caillou', 'caillaux']], ['clou', 'clous', ['cloux', 'clou', 'claux']],
  ['trou', 'trous', ['troux', 'trou', 'traux']], ['nez', 'nez', ['nezs', 'nes', 'nezx']], ['souris', 'souris', ['sourisx', 'sourises', 'sourix']],
  ['prix', 'prix', ['prixs', 'pris', 'prixes']], ['bras', 'bras', ['brass', 'brax', 'brases']], ['chandail', 'chandails', ['chandaux', 'chandailx', 'chandail']], ['bal', 'bals', ['baux', 'balx', 'bal']]
];
const ADJ_FORMS = [
  ['petit', 'petite', 'petits', 'petites'], ['grand', 'grande', 'grands', 'grandes'], ['joli', 'jolie', 'jolis', 'jolies'],
  ['gros', 'grosse', 'gros', 'grosses'], ['beau', 'belle', 'beaux', 'belles'], ['vieux', 'vieille', 'vieux', 'vieilles'], ['nouveau', 'nouvelle', 'nouveaux', 'nouvelles']
];
const GN_NOUNS = [['chien', 'm'], ['livre', 'm'], ['ballon', 'm'], ['chapeau', 'm', 'chapeaux'], ['gâteau', 'm', 'gâteaux'], ['camion', 'm'], ['maison', 'f'], ['fleur', 'f'], ['voiture', 'f'], ['robe', 'f'], ['pomme', 'f'], ['chaise', 'f']];
const FEMININE = [['gentil', 'gentille'], ['gros', 'grosse'], ['blanc', 'blanche'], ['doux', 'douce'], ['heureux', 'heureuse'], ['sportif', 'sportive'], ['long', 'longue'],
  ['cruel', 'cruelle'], ['bon', 'bonne'], ['premier', 'première'], ['dernier', 'dernière'], ['frais', 'fraîche'], ['sec', 'sèche'], ['curieux', 'curieuse'], ['vif', 'vive'], ['ancien', 'ancienne']];
const SV_SUBJECTS = [['Le chat', 2], ['Ma sœur', 2], ['Elle', 2], ['Mon ami', 2], ['Les enfants', 5], ['Mes cousins', 5], ['Ils', 5], ['Les oiseaux', 5], ['Nous', 3], ['Vous', 4], ['Tu', 1], ['Je', 0], ['Léa et Tom', 5]];
const SV_TAILS = ['dans la cour', 'tous les matins', 'avec plaisir', 'au parc', 'après l\'école', 'le samedi'];
function genSpelling9() {
  const type = RQ.pick(['homo', 'homo', 'plural', 'gn', 'fem', 'sv']);
  if (type === 'homo') {
    const [s, good, bad] = RQ.pick(HOMOPHONES);
    return { key: 'h' + s, prompt: `Complète la phrase :`, visual: `<div class="big-word read-text" style="font-size:1.9rem">${s.replace('___', '<span class="blank">___</span>')}</div>`,
      options: RQ.shuffle([good, bad]).map(v => ({ value: v, label: v })), answer: good, cols: '1fr 1fr', optClass: 'read-text text-opt',
      explain: HOMO_TIPS[good.toLowerCase()] || '' };
  }
  if (type === 'plural') {
    const [sg, pl, wrong] = RQ.pick(PLURALS);
    return { key: 'p' + sg, prompt: `Écris au pluriel :`, visual: `<div class="big-word read-text">${sg === 'souris' ? 'une' : 'un'} ${sg} → des …</div>`,
      options: makeOptions(pl, wrong), answer: pl, cols: '1fr 1fr', optClass: 'read-text text-opt',
      explain: pluralRule(sg, pl) };
  }
  if (type === 'gn') {
    const adj = RQ.pick(ADJ_FORMS), [noun, g, irrPl] = RQ.pick(GN_NOUNS), plural = Math.random() < 0.6;
    const idx = (g === 'f' ? 1 : 0) + (plural ? 2 : 0);
    const det = plural ? RQ.pick(['les', 'des', 'mes']) : (g === 'f' ? RQ.pick(['la', 'une', 'ma']) : RQ.pick(['le', 'un', 'mon']));
    const nounShown = plural ? (irrPl || noun + 's') : noun;
    return { key: `g${adj[0]}${noun}${plural}${det}`, prompt: `Choisis le bon accord :`, visual: `<div class="big-word read-text">${det} <span class="blank">___</span> ${nounShown}</div>`,
      options: [...new Set(adj)].map(v => ({ value: v, label: v })), answer: adj[idx], cols: '1fr 1fr', optClass: 'read-text text-opt',
      explain: `« ${nounShown} » est ${g === 'f' ? 'féminin' : 'masculin'} ${plural ? 'pluriel' : 'singulier'} → ${adj[idx]}` };
  }
  if (type === 'fem') {
    const [m, f] = RQ.pick(FEMININE);
    const wrongs = [m + 'e', m + 'le', m + 'se', m + 'ne', m.slice(0, -1) + 'se', m + 'ue'].filter(x => x !== f);
    return { key: 'f' + m, prompt: `Écris au féminin :`, visual: `<div class="big-word read-text">un garçon ${m} → une fille …</div>`,
      options: makeOptions(f, RQ.shuffle(wrongs)), answer: f, cols: '1fr 1fr', optClass: 'read-text text-opt', explain: `${m} → ${f}` };
  }
  const [subj, p] = RQ.pick(SV_SUBJECTS), verb = RQ.pick(['jouer', 'chanter', 'danser', 'parler', 'marcher', 'dessiner']), tail = RQ.pick(SV_TAILS);
  const good = conj(verb, 'présent', p);
  const forms = [...new Set([0, 1, 2, 3, 4, 5].map(x => conj(verb, 'présent', x)))];
  return { key: `v${subj}${verb}`, prompt: `Accorde le verbe avec le sujet :`, visual: `<div class="big-word read-text" style="font-size:1.9rem">${subj} <span class="blank">___</span> ${tail}. <small>(${verb})</small></div>`,
    options: makeOptions(good, RQ.shuffle(forms)), answer: good, cols: '1fr 1fr', optClass: 'read-text text-opt',
    explain: `Le sujet « ${subj} » ${[0, 1, 2].includes(p) ? 'est au singulier' : 'est au pluriel'} → ${good}` };
}
function pluralRule(sg, pl) {
  if (sg === pl) return `Les noms en -s, -x ou -z ne changent pas au pluriel.`;
  if (pl.endsWith('aux') && sg.endsWith('al')) return `-al devient -aux au pluriel (sauf bal, festival…).`;
  if (sg.endsWith('eau') || sg.endsWith('eu')) return `Les noms en -eau et -eu prennent un x au pluriel.`;
  if (sg.endsWith('ou')) return pl.endsWith('x') ? `7 noms en -ou prennent un x : bijou, caillou, chou, genou, hibou, joujou, pou.` : `Les noms en -ou prennent un s (sauf bijou, caillou, chou, genou, hibou, joujou, pou).`;
  return `On ajoute un s au pluriel.`;
}

// ---------- Vocabulaire : synonymes, antonymes, ordre alphabétique, familles ----------
const SYNONYMS = [['voiture', 'auto'], ['heureux', 'joyeux'], ['commencer', 'débuter'], ['finir', 'terminer'], ['joli', 'beau'], ['regarder', 'observer'], ['crier', 'hurler'],
  ['ami', 'copain'], ['vite', 'rapidement'], ['peur', 'frayeur'], ['cadeau', 'présent'], ['magnifique', 'splendide'], ['difficile', 'dur'], ['facile', 'simple'],
  ['bizarre', 'étrange'], ['rire', 'rigoler'], ['médecin', 'docteur'], ['chemin', 'sentier'], ['fatigué', 'épuisé'], ['triste', 'malheureux'], ['calme', 'tranquille'], ['énorme', 'gigantesque']];
const ANTONYMS = [['chaud', 'froid'], ['grand', 'petit'], ['jour', 'nuit'], ['ouvrir', 'fermer'], ['monter', 'descendre'], ['gagner', 'perdre'], ['propre', 'sale'], ['plein', 'vide'],
  ['lent', 'rapide'], ['léger', 'lourd'], ['entrer', 'sortir'], ['avant', 'après'], ['gentil', 'méchant'], ['facile', 'difficile'], ['jeune', 'vieux'], ['rire', 'pleurer'],
  ['allumer', 'éteindre'], ['toujours', 'jamais'], ['haut', 'bas'], ['mouillé', 'sec'], ['vrai', 'faux'], ['début', 'fin'], ['acheter', 'vendre'], ['devant', 'derrière'], ['fort', 'faible']];
const FAMILIES = [['dent', 'dentiste'], ['jardin', 'jardinier'], ['fleur', 'fleuriste'], ['lait', 'laitier'], ['neige', 'neiger'], ['nuage', 'nuageux'], ['chant', 'chanteur'],
  ['danse', 'danseuse'], ['roi', 'royaume'], ['terre', 'terrain'], ['glace', 'glacier'], ['pomme', 'pommier'], ['cerise', 'cerisier'], ['peinture', 'peintre'], ['école', 'écolier'], ['sable', 'sablier'], ['mer', 'marin']];
const DICT_WORDS = ['abeille', 'arbre', 'avion', 'balle', 'bateau', 'banane', 'biscuit', 'cadeau', 'camion', 'carotte', 'castor', 'chat', 'chien', 'citron', 'dauphin', 'dé', 'domino', 'école', 'éléphant',
  'érable', 'fleur', 'forêt', 'fusée', 'gâteau', 'girafe', 'glace', 'hibou', 'hiver', 'île', 'jardin', 'jupe', 'lapin', 'lune', 'loup', 'maison', 'marmotte', 'montagne', 'neige', 'nuage', 'orange',
  'ours', 'papillon', 'parc', 'pomme', 'poisson', 'renard', 'rivière', 'robot', 'sapin', 'soleil', 'souris', 'tortue', 'train', 'tulipe', 'vache', 'vélo', 'zèbre'];
function genVocab9() {
  const type = RQ.pick(['syn', 'ant', 'dict', 'dict', 'fam']);
  if (type === 'syn' || type === 'ant') {
    const bank = type === 'syn' ? SYNONYMS : ANTONYMS, [a, b] = RQ.pick(bank);
    const [q, ans] = Math.random() < 0.5 ? [a, b] : [b, a];
    const wrongs = RQ.sample(bank.filter(x => !x.includes(a)).flat(), 3);
    if (type === 'syn') { const opp = ANTONYMS.find(x => x.includes(q)); if (opp) wrongs.unshift(opp[0] === q ? opp[1] : opp[0]); }
    return { key: type + q, prompt: type === 'syn' ? `Quel mot veut dire <b>la même chose</b> que…` : `Quel est le <b>contraire</b> de…`,
      visual: `<div class="big-word read-text">${q}</div>`, options: makeOptions(ans, wrongs), answer: ans, cols: '1fr 1fr', optClass: 'read-text text-opt',
      explain: type === 'syn' ? `« ${q} » et « ${ans} » sont des synonymes.` : `« ${q} » et « ${ans} » sont des antonymes (des contraires).` };
  }
  if (type === 'dict') {
    let words;
    if (Math.random() < 0.5) { const l = RQ.pick(['b', 'c', 'm', 'p', 's', 'r', 'f', 'l']); words = RQ.sample(DICT_WORDS.filter(w => w[0] === l), 3); }
    if (!words || words.length < 3) words = RQ.sample(DICT_WORDS, 4);
    const sorted = [...words].sort((x, y) => x.localeCompare(y, 'fr'));
    const first = Math.random() < 0.7;
    const ans = first ? sorted[0] : sorted[sorted.length - 1];
    return { key: `d${sorted.join()}${first}`, prompt: `Quel mot vient <b>${first ? 'en premier' : 'en dernier'}</b> dans le dictionnaire ?`,
      options: RQ.shuffle(words).map(w => ({ value: w, label: w })), answer: ans, cols: words.length === 3 ? 'repeat(3, 1fr)' : '1fr 1fr', optClass: 'read-text text-opt',
      explain: `Ordre alphabétique : ${sorted.join(', ')}${words.every(w => w[0] === words[0][0]) ? ' (même 1re lettre : on regarde la 2e lettre).' : ''}` };
  }
  const [root, kin] = RQ.pick(FAMILIES);
  const wrongs = RQ.sample(FAMILIES.filter(f => f[0] !== root).map(f => f[1]), 3);
  return { key: 'f' + root, prompt: `Quel mot est de la <b>même famille</b> que…`, visual: `<div class="big-word read-text">${root}</div>`,
    options: makeOptions(kin, wrongs), answer: kin, cols: '1fr 1fr', optClass: 'read-text text-opt', explain: `${root} → ${kin} : même famille de mots.` };
}

// ---------- Aiguillage ----------
const CURRICULUM_GAMES = {
  '5': { math: { chiffres: genNumbers5, plusmoins: genMoreLess5, suites: genPatterns5 }, french: { alphabet: genAlphabet5, rimes: genRhymes5, syllabes: genSyllables5 } },
  '9': { math: { fractions: genFractions9, nombres: genNumbers9, decimaux: genDecimals9, geometrie: genGeometry9 }, french: { conjugaison: genConjugation9, orthographe: genSpelling9, vocabulaire: genVocab9 } }
};
function curriculumGame() {
  const g = ((CURRICULUM_GAMES[state.age] || {})[state.subject] || {})[state.subSubject];
  return g ? renderQuiz(`${state.age}_${state.subSubject}`, g) : null;
}
