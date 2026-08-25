// App State
const state = {
  playerName: localStorage.getItem('educajeux_player') || '',
  age: null, // '5' or '9'
  subject: null,
  subSubject: null,
  stars: 0,
  voiceEnabled: true,
  currentScreen: 'welcome',
  apiKey: localStorage.getItem('educajeux_api_key') || '',
  voiceURI: localStorage.getItem('educajeux_voice_uri') || '',
  shuffledDecks: {}
};

function getNextIndex(gameKey, maxItems) {
  if (!state.shuffledDecks[gameKey] || state.shuffledDecks[gameKey].length === 0) {
    let arr = [];
    for(let i=0; i<maxItems; i++) arr.push(i);
    for(let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    state.shuffledDecks[gameKey] = arr;
  }
  return state.shuffledDecks[gameKey].pop();
}

// DOM Elements
const appDiv = document.getElementById('app');

// --- Dictionary Logic ---
const dictModal = document.createElement('div');
dictModal.id = 'dictModal';
dictModal.innerHTML = `
  <div class="dict-content">
    <div class="dict-word" id="dictWordTitle"></div>
    <div class="dict-def" id="dictDefinition"></div>
    <button class="btn btn-secondary" onclick="closeDefinition()" style="margin-top:2rem;">Fermer</button>
  </div>
`;
document.body.appendChild(dictModal);

window.showDefinition = async function(event, rawWord) {
  if (event) event.stopPropagation();
  const word = rawWord.trim();
  if(!word) return;

  const modal = document.getElementById('dictModal');
  const title = document.getElementById('dictWordTitle');
  const defEl = document.getElementById('dictDefinition');

  title.innerHTML = `${word}`;
  defEl.innerHTML = `
    <svg class="spinner" viewBox="0 0 50 50">
      <circle class="path" cx="25" cy="25" r="20" fill="none" stroke-width="5" stroke="var(--secondary)" stroke-dasharray="90,150"></circle>
    </svg>
    <div style="font-size:1rem; margin-top:1rem; color:#aaa;">Recherche en cours...</div>
  `;
  modal.classList.add('active');

  if (state.apiKey) {
    const p = `Tu es un professeur de primaire. Donne une définition très simple et courte (1 ou 2 phrases) du mot "${word}" pour un enfant de 8 ans. Si c'est un verbe conjugué ou un mot au pluriel, donne la définition de sa base. Retourne UNIQUEMENT du JSON: {"definition": "..."}`;
    try {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + state.apiKey, {
        method: "POST",headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: p }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        const reason = errBody?.error?.message || `HTTP ${res.status}`;
        throw new Error(reason);
      }
      const j = await res.json();
      if (!j.candidates || j.candidates.length === 0) {
        throw new Error(j.promptFeedback?.blockReason ? "Réponse bloquée par l'IA (" + j.promptFeedback.blockReason + ")" : "Réponse vide de l'IA.");
      }
      const txt = JSON.parse(j.candidates[0].content.parts[0].text);
      let speechDef = txt.definition.replace(/'/g, "\\'");
      defEl.innerHTML = `${txt.definition} <button class="speak-btn" onclick="speakText('${speechDef}', true)">🔊</button>`;
      if (state.voiceEnabled) setTimeout(() => speakText(txt.definition, true), 300);
    } catch (e) {
      console.error('AI dictionary error:', e);
      defEl.innerHTML = `Désolé, je n'ai pas pu trouver la définition avec l'IA. 😔<br><br><span style="font-size:0.9rem; color:#c0392b;">${e.message}</span>`;
    }
  } else {
    try {
      let cleanWord = word.replace(/^[lLdD]['’]/, '').replace(/s$/, '').toLowerCase();
      const wikiReq = await fetch(`https://fr.wiktionary.org/api/rest_v1/page/definition/${cleanWord}`);
      if(wikiReq.ok) {
        const wikiJSON = await wikiReq.json();
        let defText = wikiJSON.fr[0].definitions[0].definition;
        const temp = document.createElement('div');
        temp.innerHTML = defText;
        const plainText = temp.textContent || temp.innerText || "";
        let shortDef = plainText.split('.')[0] + '.';
        let speechDef = shortDef.replace(/'/g, "\\'");
        defEl.innerHTML = `${shortDef} <button class="speak-btn" onclick="speakText('${speechDef}', true)">🔊</button>`;
        if (state.voiceEnabled) setTimeout(() => speakText(shortDef, true), 300);
      } else {
        defEl.innerHTML = `Mot non trouvé. 😔<br><br>Ajoutez une clé API dans les Paramètres (⚙️) pour activer le Dictionnaire d'Intelligence Artificielle ! 🪄`;
      }
    } catch(e) {
      defEl.innerHTML = "Oups, impossible de se connecter au dictionnaire pour l'instant !";
    }
  }
}

window.closeDefinition = function() {
  document.getElementById('dictModal').classList.remove('active');
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function makeHTMLWordsClickable(htmlString) {
  const temp = document.createElement('div');
  temp.innerHTML = htmlString;
  const walk = document.createTreeWalker(temp, NodeFilter.SHOW_TEXT, null, false);
  let node;
  const nodesToReplace = [];
  while(node = walk.nextNode()) {
    if(node.parentNode && (node.parentNode.tagName === 'BUTTON' || node.parentNode.className.includes('clickable-word'))) continue;
    nodesToReplace.push(node);
  }
  nodesToReplace.forEach(n => {
    const text = n.nodeValue;
    const parts = text.split(/([^a-zA-ZÀ-ÿ\u0153\u0152'-]+)/);
    const frag = document.createDocumentFragment();
    parts.forEach(p => {
      if (/[a-zA-ZÀ-ÿ\u0153\u0152]/.test(p)) {
        const span = document.createElement('span');
        span.className = 'clickable-word';
        span.setAttribute('onclick', `showDefinition(event, '${p.replace(/'/g, "\\'")}')`);
        span.textContent = p;
        frag.appendChild(span);
      } else if (p) {
        frag.appendChild(document.createTextNode(p));
      }
    });
    n.parentNode.replaceChild(frag, n);
  });
  return temp.innerHTML;
}

// --- Helper Functions ---
function playConfetti() {
  confetti({
    particleCount: 100,
    spread: 70,
    origin: { y: 0.6 },
    colors: ['#FF6B6B', '#4ECDC4', '#FFE66D']
  });
}

// Names of known French female voices, to prefer as tiebreakers within France French.
// Includes real "human" named voices (Audrey, Julie...) and macOS's female-persona
// novelty voices (Flo, Sandy, Shelley, Grandma), which are the only ones available
// on machines that haven't downloaded a premium/enhanced voice.
const FRENCH_FEMALE_VOICE_NAMES = [
  'audrey', 'julie', 'hortense', 'celine', 'céline', 'chantal', 'lea', 'léa',
  'marie', 'charlotte', 'google français', 'google francais', 'denise', 'ecosse',
  'flo', 'sandy', 'shelley', 'grandma'
];
// Names of known male voices, to actively avoid picking one by mistake. Includes
// macOS's male-persona novelty voices (Eddy, Reed, Rocko, Grandpa).
const FRENCH_MALE_VOICE_NAMES = [
  'thomas', 'paul', 'nicolas', 'henri', 'guillaume', 'daniel',
  'eddy', 'reed', 'rocko', 'grandpa'
];
// macOS "novelty" cross-language character voices: robotic/cartoonish, not a natural
// human voice. Real named voices (Audrey, Thomas, Julie...) should always be preferred
// over these when both exist for the same gender.
const NOVELTY_VOICE_NAMES = [
  'eddy', 'flo', 'grandma', 'grandpa', 'reed', 'rocko', 'sandy', 'shelley',
  'albert', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'organ', 'superstar',
  'trinoids', 'whisper', 'wobble', 'zarvox', 'jester', 'kathy', 'junior', 'ralph'
];
// Known non-France French locales/names to exclude when a France voice exists.
const NON_FRANCE_FRENCH_MARKERS = ['canada', 'québec', 'quebec', 'belgi', 'suisse', 'switzerland'];

let cachedFrenchVoice = null;
let frenchVoiceResolved = false;

function isFranceFrenchVoice(v) {
  const lang = (v.lang || '').toLowerCase().replace('_', '-');
  const name = (v.name || '').toLowerCase();
  if (NON_FRANCE_FRENCH_MARKERS.some(m => name.includes(m))) return false;
  if (lang === 'fr-ca' || lang === 'fr-be' || lang === 'fr-ch') return false;
  if (lang === 'fr-fr') return true;
  if (lang.startsWith('fr') && name.includes('france')) return true;
  return false;
}

function pickFrenchFemaleVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const franceVoices = voices.filter(isFranceFrenchVoice);
  // Only fall back to any other French locale if no France French voice exists at all.
  const pool = franceVoices.length > 0
    ? franceVoices
    : voices.filter(v => (v.lang || '').toLowerCase().startsWith('fr'));
  if (pool.length === 0) return null;

  const score = (v) => {
    const name = v.name.toLowerCase();
    let s = 0;
    if (FRENCH_FEMALE_VOICE_NAMES.some(n => name.includes(n))) s += 5;
    if (FRENCH_MALE_VOICE_NAMES.some(n => name.includes(n))) s -= 8;
    if (/female|femme/.test(name)) s += 3;
    if (/male|homme/.test(name)) s -= 6;
    // Prefer a real human-named voice (Audrey, Julie...) over a novelty
    // character voice (Flo, Grandma...) of the same apparent gender.
    if (NOVELTY_VOICE_NAMES.some(n => name.includes(n))) s -= 2;
    return s;
  };

  pool.sort((a, b) => score(b) - score(a));
  return pool[0];
}

function getAvailableFrenchVoices() {
  if (!('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices().filter(v => (v.lang || '').toLowerCase().startsWith('fr'));
}

function refreshFrenchVoice() {
  const voice = pickFrenchFemaleVoice();
  if (voice) {
    cachedFrenchVoice = voice;
    frenchVoiceResolved = true;
  }
  // If the settings screen is open, refresh its voice list now that voices have loaded.
  if (state.currentScreen === 'settings') {
    const sel = document.getElementById('voiceSelect');
    if (sel) populateVoiceSelect(sel);
  }
}

function resolveSelectedVoice() {
  if (state.voiceURI) {
    const match = getAvailableFrenchVoices().find(v => v.voiceURI === state.voiceURI);
    if (match) return match;
  }
  if (!frenchVoiceResolved) refreshFrenchVoice();
  return cachedFrenchVoice;
}

if ('speechSynthesis' in window) {
  refreshFrenchVoice();
  window.speechSynthesis.addEventListener('voiceschanged', refreshFrenchVoice);
}

function speakText(text, force = false, rate = 0.9) {
  if (!force && !state.voiceEnabled) return;
  if ('speechSynthesis' in window) {
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const voice = resolveSelectedVoice();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice ? voice.lang : 'fr-FR';
    utterance.rate = rate;    // Slightly slower for kids by default
    utterance.pitch = 1.05;   // Slightly higher pitch, friendlier for kids
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  }
}

function getAudioButtonHtml(text) {
  return `<button class="speak-btn" onclick="speakText('${text.replace(/'/g, "\\'")}', true)" aria-label="Écouter" title="Écouter">🔊</button>`;
}

function toggleVoice() {
  state.voiceEnabled = !state.voiceEnabled;
  if (state.voiceEnabled) speakText("Voix activée", true);
  else if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  renderScreen(state.currentScreen);
}

function renderHeader(screenName) {
  if (!state.playerName || screenName === 'welcome') return '';
  
  let backTarget = '';
  if (screenName === 'ageSelect') backTarget = 'welcome';
  if (screenName === 'subjectSelect') backTarget = 'ageSelect';
  if (screenName === 'subSubjectSelect') backTarget = 'subjectSelect';
  if (screenName === 'game') {
    backTarget = (state.subject === 'math' || state.subject === 'french') ? 'subSubjectSelect' : 'subjectSelect';
  }

  let backBtnHtml = '';
  if (backTarget) {
    backBtnHtml = `
      <button class="btn btn-secondary" style="padding: 0.5rem 1rem; font-size: 1.2rem; margin-right: 1rem; box-shadow: 0 4px 0 rgba(0,0,0,0.1);" onclick="renderScreen('${backTarget}')">
        ↩ Retour
      </button>
    `;
  }
  
  let settingsBtnHtml = `
    <button class="btn" style="padding: 0.5rem; font-size: 1.5rem; margin-right: 1rem; background: var(--card-bg); border: 2px solid var(--secondary); box-shadow: inset 0 0 0 2px rgba(255,255,255,0.5); border-radius: 50%; width: 50px; height: 50px; display: flex; align-items: center; justify-content: center; cursor: pointer;" onclick="renderScreen('settings')" title="Paramètres IA">
      ⚙️
    </button>
  `;

  let voiceBtnHtml = `
    <button class="btn" style="padding: 0.5rem; font-size: 1.5rem; margin-right: 1rem; background: var(--card-bg); border: 2px solid var(--secondary); box-shadow: inset 0 0 0 2px rgba(255,255,255,0.5); border-radius: 50%; width: 50px; height: 50px; display: flex; align-items: center; justify-content: center; cursor: pointer;" onclick="toggleVoice()" title="Activer/Désactiver la voix">
      ${state.voiceEnabled ? '🔊' : '🔇'}
    </button>
  `;

  return `
    <div class="top-bar slide" style="flex-wrap: wrap; gap: 1rem;">
      <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
        ${backBtnHtml}
        ${settingsBtnHtml}
        ${voiceBtnHtml}
        <div class="player-info" onclick="renderScreen('welcome')" title="Retourner au début">
          👤 ${state.playerName} ${state.age ? `(${state.age === '5' ? '5 ans' : '8-9 ans'})` : ''}
        </div>
      </div>
      <div class="score-display">
        ⭐ ${state.stars} 
      </div>
    </div>
  `;
}

// --- Screens ---

function renderScreen(screenName) {
  state.currentScreen = screenName;
  let content = '';
  switch (screenName) {
    case 'welcome':
      content = renderWelcome();
      break;
    case 'ageSelect':
      content = renderAgeSelect();
      break;
    case 'subjectSelect':
      content = renderSubjectSelect();
      break;
    case 'subSubjectSelect':
      content = renderSubSubjectSelect();
      break;
    case 'settings':
      content = renderSettings();
      break;
    case 'game':
      if (!state.apiKey) {
        content = renderFallbackGame();
      } else {
        content = `
          <div class="glass-card slide" id="gameCardPlaceholder" style="text-align: center;">
            <div style="font-size: 5rem; margin-bottom: 2rem; animation: float 2s ease-in-out infinite;">🪄</div>
            <h2 style="color: var(--primary);">Génération magique en cours...</h2>
            <p style="font-size: 1.2rem;">L'IA réfléchit à une super question pour toi !</p>
          </div>
        `;
        generateAndRenderGame();
      }
      break;
  }
  
  appDiv.innerHTML = renderHeader(screenName) + content;
}

function renderWelcome() {
  return `
    <div class="glass-card slide">
      <h1>Bienvenue sur Éducajeux ! 🚀</h1>
      <p>Apprendre en s'amusant</p>
      <div style="margin-top: 2rem; display: flex; flex-direction: column; align-items: center; gap: 1rem; width: 100%;">
        <input type="text" id="nameInput" class="input-field" placeholder="Ton prénom" value="${state.playerName}">
        <button class="btn btn-primary" onclick="handleNameSubmit()">Jouer !</button>
      </div>
    </div>
  `;
}

function handleNameSubmit() {
  const nameInput = document.getElementById('nameInput');
  if (nameInput.value.trim() !== '') {
    state.playerName = nameInput.value.trim();
    localStorage.setItem('educajeux_player', state.playerName);
    renderScreen('ageSelect');
    if(state.age === '5' || state.age === null) {
      speakText(`Bonjour ${state.playerName}!`);
    }
  }
}

function renderAgeSelect() {
  setTimeout(() => speakText("Quel âge as-tu ?"), 500);
  return `
    <div class="slide">
      <h2 style="display: flex; align-items: center; justify-content: center;">
        Quel âge as-tu ? ${getAudioButtonHtml("Quel âge as-tu ?")}
      </h2>
      <div class="choice-grid">
        <div class="choice-card" onclick="selectAge('5')">
          <div class="choice-icon">🧸</div>
          <div class="choice-title">J'ai 5 ans</div>
          <p>Maternelle</p>
        </div>
        <div class="choice-card" onclick="selectAge('9')">
          <div class="choice-icon">🎒</div>
          <div class="choice-title">J'ai 8-9 ans</div>
          <p>3e - 4e année</p>
        </div>
      </div>
    </div>
  `;
}

function selectAge(age) {
  state.age = age;
  renderScreen('subjectSelect');
}

function renderSubjectSelect() {
  setTimeout(() => speakText("Que veux-tu apprendre aujourd'hui ?"), 500);
  
  let socialBtn = '';
  if (state.age === '9') {
    socialBtn = `
        <div class="choice-card" onclick="selectSubject('social')">
          <div class="choice-icon">🏕️</div>
          <div class="choice-title" style="font-size: 1.1rem;">Univers Social</div>
        </div>
    `;
  }

  return `
    <div class="slide">
      <h2 style="display: flex; align-items: center; justify-content: center;">
        Choisis ton activité ! ${getAudioButtonHtml("Que veux-tu apprendre aujourd'hui ?")}
      </h2>
      <div class="choice-grid">
        <div class="choice-card" onclick="selectSubject('math')">
          <div class="choice-icon">🧮</div>
          <div class="choice-title">Mathématiques</div>
        </div>
        <div class="choice-card" onclick="selectSubject('french')">
          <div class="choice-icon">📖</div>
          <div class="choice-title">Français</div>
        </div>
        <div class="choice-card" onclick="selectSubject('science')">
          <div class="choice-icon">🧪</div>
          <div class="choice-title">Science</div>
        </div>
        <div class="choice-card" onclick="selectSubject('geography')">
          <div class="choice-icon">🌍</div>
          <div class="choice-title">Géographie</div>
        </div>
        <div class="choice-card" onclick="selectSubject('history')">
          <div class="choice-icon">🏛️</div>
          <div class="choice-title">Histoire</div>
        </div>
        ${socialBtn}
      </div>
      <button class="btn btn-secondary" style="margin-top:2rem; visibility:hidden;" onclick="renderScreen('ageSelect')">Retour</button>
    </div>
  `;
}

function selectSubject(subject) {
  state.subject = subject;
  state.subSubject = null;
  if (subject === 'math' || subject === 'french') {
    renderScreen('subSubjectSelect');
  } else {
    renderScreen('game');
  }
}

function renderSubSubjectSelect() {
  setTimeout(() => speakText("Que veux-tu pratiquer ?"), 500);
  
  let optionsHtml = '';
  
  if (state.age === '5') {
    if (state.subject === 'french') {
      optionsHtml = `
        <div class="choice-card" onclick="selectSubSubject('alphabet')">
          <div class="choice-icon">🔤</div>
          <div class="choice-title">Alphabet</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('vocab')">
          <div class="choice-icon">🐕</div>
          <div class="choice-title">Vocabulaire</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('syllables')">
          <div class="choice-icon">📖</div>
          <div class="choice-title">Je commence à lire</div>
        </div>
      `;
    } else if (state.subject === 'math') {
      optionsHtml = `
        <div class="choice-card" onclick="selectSubSubject('counting')">
          <div class="choice-icon">🔢</div>
          <div class="choice-title">Compter</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('shapes')">
          <div class="choice-icon">🔲</div>
          <div class="choice-title">Formes</div>
        </div>
      `;
    }
  } else if (state.age === '9') {
    if (state.subject === 'french') {
      optionsHtml = `
        <div class="choice-card" onclick="selectSubSubject('reading')">
          <div class="choice-icon">📖</div>
          <div class="choice-title">Lecture</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('verbs')">
          <div class="choice-icon">⏱️</div>
          <div class="choice-title">Verbes</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('grammar')">
          <div class="choice-icon">🧩</div>
          <div class="choice-title">Grammaire</div>
        </div>
      `;
    } else if (state.subject === 'math') {
      optionsHtml = `
        <div class="choice-card" onclick="selectSubSubject('calculus')">
          <div class="choice-icon">➕</div>
          <div class="choice-title">Calculs</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('logic')">
          <div class="choice-icon">📝</div>
          <div class="choice-title">Problèmes</div>
        </div>
      `;
    }
  }

  return `
    <div class="slide">
      <h2 style="display: flex; align-items: center; justify-content: center;">
        Que veux-tu pratiquer ? ${getAudioButtonHtml("Que veux-tu pratiquer ?")}
      </h2>
      <div class="choice-grid">
        ${optionsHtml}
      </div>
    </div>
  `;
}

function selectSubSubject(subSubject) {
  state.subSubject = subSubject;
  renderScreen('game');
}

// --- Games Logic ---

function renderFallbackGame() {
  if (state.age === '5') {
    if (state.subject === 'math') {
      if (state.subSubject === 'shapes') return game5MathShapes();
      return game5Math();
    }
    if (state.subject === 'french') {
      if (state.subSubject === 'vocab') return game5FrenchVocab();
      if (state.subSubject === 'syllables') return game5FrenchReading();
      return game5French();
    }
    return game5Discovery();
  } else {
    if (state.subject === 'math') {
      if (state.subSubject === 'logic') return game9MathLogic();
      return game9Math();
    }
    if (state.subject === 'french') {
      if (state.subSubject === 'verbs') return game9FrenchVerbs();
      if (state.subSubject === 'grammar') return game9FrenchGrammar();
      return game9Reading();
    }
    if (state.subject === 'social') return game9UniversSocial();
    return game9Reading();
  }
}

// --- 5 Year Old Math (Counting) ---
let math5CorrectAnswer = 0;
function game5Math() {
  const emojis = ['🍎', '🚗', '🐱', '🦋', '⭐', '🎈', '🍕', '⚽', '🧸', '🌸', '🚀', '🐶', '🐢', '🍉', '🐦', '🌻', '🍓', '🐸', '🎁', '🍪', '🐝'];
  let emoji, count, key;
  if (!state.shuffledDecks['math5']) state.shuffledDecks['math5'] = [];
  do {
    emoji = emojis[Math.floor(Math.random() * emojis.length)];
    count = Math.floor(Math.random() * 5) + 1; // 1 to 5
    key = emoji + '-' + count;
  } while (state.shuffledDecks['math5'].includes(key));
  state.shuffledDecks['math5'].push(key);
  if (state.shuffledDecks['math5'].length >= 100) state.shuffledDecks['math5'] = [];
  
  math5CorrectAnswer = count;
  
  let visualItems = '';
  for(let i=0; i<count; i++) visualItems += emoji;
  
  const question = `Combien y a-t-il de choses ici ?`;
  setTimeout(() => speakText("Combien y a-t-il d'objets ?"), 500);

  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="question-text" style="display:flex; align-items:center;">
          ${question} ${getAudioButtonHtml("Combien y a-t-il d'objets ?")}
        </div>
        <div class="visual-items">${visualItems}</div>
        <div class="answers-grid">
          ${[1, 2, 3, 4, 5].map(n => 
            `<button class="btn btn-primary answer-btn" onclick="checkMath5(this, ${n})">${n}</button>`
          ).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem; background-color: var(--accent); color: var(--text-dark);">Autre question ➔</button>
      </div>
    </div>
  `;
}

window.checkMath5 = function(btn, answer) {
  if (answer === math5CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer();
    setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer();
    speakText("Oups ! Essaie encore.");
  }
}

// --- 5 Year Old French (Letters/Images) ---
let french5CorrectAnswer = '';
function game5French() {
  const items = [
    { word: 'A', spoken: 'Trouve la lettre A', altText: 'A comme Arbre', optionType: 'letter' },
    { word: 'B', spoken: 'Trouve la lettre B', altText: 'B comme Bateau', optionType: 'letter' },
    { word: 'C', spoken: 'Trouve la lettre C', altText: 'C comme Chat', optionType: 'letter' },
    { word: 'E', spoken: 'Trouve la lettre E', altText: 'E comme École', optionType: 'letter' },
    { word: 'F', spoken: 'Trouve la lettre F', altText: 'F comme Fleur', optionType: 'letter' },
    { word: 'L', spoken: 'Trouve la lettre L', altText: 'L comme Lion', optionType: 'letter' },
    { word: 'M', spoken: 'Trouve la lettre M', altText: 'M comme Maman', optionType: 'letter' },
    { word: 'O', spoken: 'Trouve la lettre O', altText: 'O comme Oiseau', optionType: 'letter' },
    { word: 'P', spoken: 'Trouve la lettre P', altText: 'P comme Papa', optionType: 'letter' },
    { word: 'R', spoken: 'Trouve la lettre R', altText: 'R comme Renard', optionType: 'letter' },
    { word: 'S', spoken: 'Trouve la lettre S', altText: 'S comme Soleil', optionType: 'letter' },
    { word: 'T', spoken: 'Trouve la lettre T', altText: 'T comme Train', optionType: 'letter' }
  ];
  
  const index = getNextIndex('game5French', items.length);
  const item = items[index];
  
  french5CorrectAnswer = item.word;
  
  // generated answer set
  let options = new Set();
  options.add(item.word);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  while(options.size < 4) {
    options.add(alphabet[Math.floor(Math.random() * alphabet.length)]);
  }
  const shuffledOptions = Array.from(options).sort(() => Math.random() - 0.5);
  
  setTimeout(() => speakText(item.spoken), 500);

  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="question-text" style="display:flex; align-items:center;">
          ${item.spoken} ${getAudioButtonHtml(item.spoken)}
        </div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => 
            `<button class="btn btn-primary answer-btn" onclick="checkFrench5(this, '${opt}')">${opt}</button>`
          ).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem; background-color: var(--accent); color: var(--text-dark);">Autre question ➔</button>
      </div>
    </div>
  `;
}

window.checkFrench5 = function(btn, answer) {
  if (answer === french5CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer();
    setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer();
    speakText("Essaie encore !");
  }
}

// --- 8-9 Year Old Math ---
let math9CorrectAnswer = 0;
function game9Math() {
  const operators = ['+', '-', 'x', '÷'];
  let op, num1, num2, question;
  if (!state.shuffledDecks['math9']) state.shuffledDecks['math9'] = [];

  do {
    op = operators[Math.floor(Math.random() * operators.length)];
    if (op === '+') {
      num1 = Math.floor(Math.random() * 190) + 10;
      num2 = Math.floor(Math.random() * 190) + 10;
      math9CorrectAnswer = num1 + num2;
    } else if (op === '-') {
      num1 = Math.floor(Math.random() * 200) + 50;
      num2 = Math.floor(Math.random() * num1); // Ensure positive result
      math9CorrectAnswer = num1 - num2;
    } else if (op === 'x') {
      num1 = Math.floor(Math.random() * 10) + 2;
      num2 = Math.floor(Math.random() * 10) + 2;
      math9CorrectAnswer = num1 * num2;
    } else if (op === '÷') {
      num2 = Math.floor(Math.random() * 10) + 2;   // divisor, 2-11
      math9CorrectAnswer = Math.floor(Math.random() * 10) + 2; // quotient, 2-11
      num1 = num2 * math9CorrectAnswer;             // dividend, always divides evenly
    }
    question = `${num1} ${op} ${num2} = ?`;
  } while (state.shuffledDecks['math9'].includes(question));
  state.shuffledDecks['math9'].push(question);
  if (state.shuffledDecks['math9'].length >= 100) state.shuffledDecks['math9'] = [];
  
  // Generate options
  let options = new Set();
  options.add(math9CorrectAnswer);
  while(options.size < 4) {
    let wrong = math9CorrectAnswer + (Math.floor(Math.random() * 21) - 10);
    if(wrong !== math9CorrectAnswer && wrong >= 0) options.add(wrong);
  }
  const shuffledOptions = Array.from(options).sort(() => Math.random() - 0.5);

  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="question-text">
          Calcule: <br> <span style="font-size: 4rem; color: var(--primary);">${question}</span>
        </div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => 
            `<button class="btn btn-primary answer-btn" onclick="checkMath9(this, ${opt})">${opt}</button>`
          ).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem; background-color: var(--accent); color: var(--text-dark);">Autre question ➔</button>
      </div>
    </div>
  `;
}

window.checkMath9 = function(btn, answer) {
  if (answer === math9CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer();
    setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer();
  }
}

// --- 5 Year Old Discovery (Science/Geo/History) ---
let discovery5CorrectAnswer = '';
function game5Discovery() {
  const db = {
    science: [
      { text: "L'abeille butine les fleurs pour faire du miel.", question: "Quel insecte fait du miel ?", options: ["🐝", "🐜", "🦋", "🐞"], answer: "🐝", spoken: "Quel insecte fait du miel ?" },
      { text: "Les vaches mangent de l'herbe et donnent du lait.", question: "Quel animal nous donne du lait ?", options: ["🐄", "🐈", "🐊", "🦜"], answer: "🐄", spoken: "Quel animal nous donne du lait ?" },
      { text: "Les poules pondent des œufs.", question: "Qui nous donne des œufs ?", options: ["🐔", "🐶", "🐰", "🦆"], answer: "🐔", spoken: "Quel animal nous donne des oeufs ?" },
      { text: "La grenouille saute et fait coasse.", question: "Quel animal saute très haut ?", options: ["🐸", "🐢", "🐌", "🐛"], answer: "🐸", spoken: "Quel animal saute très haut ?" },
      { text: "Le singe adore manger des bananes.", question: "Qui aime manger des bananes ?", options: ["🐒", "🐅", "🐘", "🦛"], answer: "🐒", spoken: "Quel animal aime manger des bananes ?" },
      { text: "Les poissons vivent sous l'eau.", question: "Quel animal vit dans l'eau ?", options: ["🐟", "🦅", "🐘", "🐄"], answer: "🐟", spoken: "Trouve l'animal qui nage dans l'eau" }
    ],
    geography: [
      { text: "Il y a de la neige et de la glace au pôle Nord.", question: "Où fait-il très froid ?", options: ["🧊", "🔥", "☀️", "🌵"], answer: "🧊", spoken: "Choisis ce qui est très froid" },
      { text: "La mer est remplie d'eau salée et de poissons.", question: "Où trouve-t-on beaucoup d'eau salée ?", options: ["🌊", "🏜️", "🌋", "🌲"], answer: "🌊", spoken: "Choisis l'image de la mer" },
      { text: "La forêt est remplie d'arbres.", question: "Qu'est-ce qu'on trouve dans la forêt ?", options: ["🌲", "🌵", "🏢", "🚗"], answer: "🌲", spoken: "Trouve un arbre de la forêt" },
      { text: "Le soleil brille très fort sur la plage.", question: "Où trouve-t-on du sable pour jouer ?", options: ["🏖️", "🏙️", "🏕️", "🏟️"], answer: "🏖️", spoken: "Choisis la plage" },
      { text: "Les montagnes sont très hautes.", question: "Choisis la grande montagne.", options: ["⛰️", "🛣️", "🌉", "🌋"], answer: "⛰️", spoken: "Trouve la montagne" }
    ],
    history: [
      { text: "Les dinosaures vivaient il y a très longtemps.", question: "Quel est un dinosaure ?", options: ["🦖", "🚗", "📱", "🏠"], answer: "🦖", spoken: "Trouve le dinosaure" },
      { text: "Les chevaliers avaient des épées et des châteaux.", question: "Où vivaient les rois et chevaliers ?", options: ["🏰", "⛺", "🚀", "🏥"], answer: "🏰", spoken: "Choisis le beau château" },
      { text: "Les pirates cachaient des trésors.", question: "Qui cachait un trésor ?", options: ["🏴‍☠️", "🚜", "🚁", "⛴️"], answer: "🏴‍☠️", spoken: "Trouve le drapeau pirate" },
      { text: "Les rois portent de belles couronnes.", question: "Que porte le roi sur sa tête ?", options: ["👑", "🧢", "🎩", "👒"], answer: "👑", spoken: "Trouve la couronne du roi" },
      { text: "Avant l'électricité, on s'éclairait avec du feu.", question: "Trouve le feu.", options: ["🔥", "💡", "📱", "💻"], answer: "🔥", spoken: "Trouve le feu" }
    ]
  };
  
  const stories = db[state.subject] || db.science;
  const index = getNextIndex('game5Discovery_' + state.subject, stories.length);
  const story = stories[index];

  discovery5CorrectAnswer = story.answer;
  const shuffledOptions = [...story.options].sort(() => Math.random() - 0.5);
  
  setTimeout(() => speakText(story.spoken), 500);

  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="question-text" style="display:flex; align-items:center;">
          ${story.spoken} ${getAudioButtonHtml(story.spoken)}
        </div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => 
            `<button class="btn btn-primary answer-btn" style="font-size:4rem;" onclick="checkDiscovery5(this, '${opt}')">${opt}</button>`
          ).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem; background-color: var(--accent); color: var(--text-dark);">Autre question ➔</button>
      </div>
    </div>
  `;
}

window.checkDiscovery5 = function(btn, answer) {
  if (answer === discovery5CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer();
    setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer();
    speakText("Essaie encore !");
  }
}

// --- 8-9 Year Old Reading stories (French, Science, Geo, History) ---
let reading9CorrectAnswer = '';
let readingTimer = null;
let readingSeconds = 0;

function game9Reading() {
  const db = {
    french: [
      { text: "Le renard roux se cache silencieusement derrière le grand chêne. Il observe attentivement un petit lapin qui mange une carotte. Heureusement, le lapin remarque une ombre et s'enfuit rapidement dans son terrier.", question: "Où le lapin s'enfuit-il ?", options: ["Dans la rivière", "Dans son terrier", "Sur une branche", "Derrière le chêne"], answer: "Dans son terrier" },
      { text: "Aujourd'hui, c'est l'anniversaire de Léo. Ses parents ont préparé une grande fête avec un magnifique gâteau au chocolat et des ballons rouges. Tous ses amis sont invités à jouer dans le jardin.", question: "De quelle couleur sont les ballons ?", options: ["Bleus", "Jaunes", "Rouges", "Verts"], answer: "Rouges" },
      { text: "Sophie adore l'hiver. Dès que la première neige tombe, elle enfile ses mitaines et son foulard pour construire un bonhomme de neige géant. Elle utilise une carotte pour le nez et des cailloux pour les yeux.", question: "Qu'utilise Sophie pour faire les yeux du bonhomme de neige ?", options: ["Des boutons", "Une carotte", "Des cailloux", "Du charbon"], answer: "Des cailloux" },
      { text: "Le chat de Juliette s'appelle Caramel. Il passe ses journées à dormir sur le canapé ou à chasser les papillons dans le jardin. Le soir, il réclame toujours des câlins avant de dormir.", question: "Quel est le nom du chat ?", options: ["Caramel", "Minou", "Papillon", "Tigre"], answer: "Caramel" },
      { text: "Marc a décidé de construire une cabane secrète dans l'arbre au fond du jardin. Il a pris des planches de bois, quelques clous et son petit marteau.", question: "Avec quoi Marc construit-il sa cabane ?", options: ["Du plastique", "Des clous et du bois", "Du carton", "Des feuilles mortes"], answer: "Des clous et du bois" },
      { text: "La fée Morgane pleure car elle ne retrouve plus sa baguette magique. Elle la cherche longtemps près de la rivière, avant de la trouver dans la grande poche de son manteau !", question: "Où était la baguette magique ?", options: ["Dans son grand manteau", "Dans la forêt enchantée", "Près de la rivière", "Perdue dans l'arbre"], answer: "Dans son grand manteau" }
    ],
    science: [
      { text: "L'eau bout à 100 degrés Celsius. Quand elle bout, elle se transforme en vapeur, qui est un gaz invisible. C'est ce qu'on appelle l'évaporation.", question: "À quelle température l'eau bout-elle ?", options: ["50 degrés", "100 degrés", "0 degré", "10 degrés"], answer: "100 degrés" },
      { text: "La Terre tourne autour du Soleil. Il lui faut 365 jours pour faire un tour complet, ce qui représente une année.", question: "Combien de temps faut-il à la Terre pour tourner autour du Soleil ?", options: ["1 mois", "24 heures", "365 jours", "100 jours"], answer: "365 jours" },
      { text: "Les plantes ne mangent pas comme nous, les humains. Elles fabriquent leur propre nourriture grâce à la lumière du soleil et à l'eau : c'est la photosynthèse.", question: "De quoi les plantes ont-elles besoin pour fabriquer leur nourriture ?", options: ["Du lait de vache", "De la lumière et de l'eau", "Du sucre", "De petits insectes"], answer: "De la lumière et de l'eau" },
      { text: "Les étoiles que nous voyons dans le ciel sombre de la nuit sont en réalité d'immenses boules de gaz très chaudes, exactement comme notre Soleil.", question: "Que sont les petites étoiles brillantes ?", options: ["Des cristaux de glace", "Des boules de gaz très chaudes", "Des planètes lointaines", "Des diamants volants"], answer: "Des boules de gaz très chaudes" },
      { text: "Les animaux mammifères, comme le chien ou la baleine, allaitent leurs bébés avec du lait. À l'inverse, les reptiles, comme les serpents, pondent des œufs.", question: "Comment appelle-t-on les animaux qui allaitent leurs bébés avec du lait ?", options: ["Les amphibiens", "Les oiseaux", "Les mammifères", "Les insectes"], answer: "Les mammifères" }
    ],
    geography: [
      { text: "Le Canada est très grand ! C'est le deuxième plus vaste pays du monde. Sa capitale est la belle ville d'Ottawa, située en Ontario.", question: "Quelle est la capitale officielle du Canada ?", options: ["Montréal", "Toronto", "Ottawa", "Québec"], answer: "Ottawa" },
      { text: "L'océan Pacifique est impressionnant : c'est le plus grand et le plus profond des cinq océans. Il couvre presque un tiers de la surface de la planète Terre.", question: "Quel est le plus grand et vaste océan de la Terre ?", options: ["L'océan Atlantique", "L'océan Pacifique", "L'océan Indien", "L'océan Arctique"], answer: "L'océan Pacifique" },
      { text: "Le Québec est la belle province du Canada où l'on parle surtout français. Sa devise officielle est « Je me souviens ».", question: "Quelle est la célèbre devise du Québec ?", options: ["Je suis fort", "Je me souviens", "Terre de liberté", "Salut à toi"], answer: "Je me souviens" },
      { text: "Le mont Everest est la montagne la plus haute du monde. Grimper jusqu'à son sommet est le rêve absolu de nombreux alpinistes courageux.", question: "Quelle est la plus grande montagne du monde entier ?", options: ["Le majestueux mont Blanc", "Le gigantesque mont Everest", "La montagne de l'Himalaya", "Les grandes Alpes européennes"], answer: "Le gigantesque mont Everest" },
      { text: "Le fleuve Saint-Laurent est absolument gigantesque. Il permet aux immenses bateaux de traverser le Québec et croise la route de grandes baleines !", question: "Sur quel énorme fleuve naviguent les bateaux au Québec ?", options: ["Le fleuve de la Seine", "L'immense fleuve Saint-Laurent", "Le Nil égyptien", "Le grand fleuve Amazone"], answer: "L'immense fleuve Saint-Laurent" }
    ],
    history: [
      { text: "Jacques Cartier était un grand explorateur français. Au cours de l'année 1534, il a planté une grande croix à Gaspé au nom de son Roi.", question: "En quelle année l'explorateur Jacques Cartier a-t-il planté une croix à Gaspé ?", options: ["1492", "1534", "1608", "1867"], answer: "1534" },
      { text: "Les anciens Égyptiens étaient d'excellents bâtisseurs ; ils ont construit de formidables pyramides qui servaient de tombeaux pour les Puissants Pharaons.", question: "Pour qui les merveilleuses pyramides d'Égypte étaient-elles construites ?", options: ["Les dieux du ciel", "Les puissants pharaons", "Les courageux chevaliers", "Les humbles paysans"], answer: "Les puissants pharaons" },
      { text: "Le célèbre explorateur français Samuel de Champlain a fondé la très vieille et magnifique ville de Québec bien des années passées, en 1608.", question: "Quelle importante ville Samuel de Champlain a-t-il décidée de fonder en 1608 ?", options: ["La grande île de Montréal", "La belle ville de Trois-Rivières", "La vieille ville de Québec", "La ville française de Paris"], answer: "La vieille ville de Québec" },
      { text: "Durant la longue et rude période du Moyen Âge, les seigneurs et rois faisaient bâtir de grands châteaux forts en grosse pierre froide pour se protéger des invasions.", question: "En quelle solide matière construisait-on les châteaux forts afin de se protéger des ennemis ?", options: ["En lourde pierre", "En grandes poutres de bois", "En terre cuite", "En énorme blocs de glace"], answer: "En lourde pierre" },
      { text: "Avant la cruelle arrivée des explorateurs Européens à bord de leurs gros voiliers, les premiers et véritables habitants du Canada étaient nommés respectueusement les Peuples Autochtones.", question: "Comment nomme-t-on le peuple des tous premiers habitants du Canada ?", options: ["Les grands Vikings nordiques", "Les fiers Samouraïs d'Asie", "Les braves Peuples Autochtones", "Les puissants Rois d'Europe"], answer: "Les braves Peuples Autochtones" }
    ],
    social: [
      { text: "Vers 1500, les Iroquoiens vivaient dans de longues maisons faites de bois et d'écorce. Ils étaient sédentaires et cultivaient le maïs, la courge et les haricots, qu'ils appelaient les trois sœurs.", question: "Comment les Iroquoiens appelaient-ils le maïs, la courge et les haricots ?", options: ["Les trois sœurs", "Les aliments sacrés", "Le grand repas", "Les trois frères"], answer: "Les trois sœurs" },
      { text: "Contrairement aux Iroquoiens, les Algonquiens étaient nomades. Ils se déplaçaient souvent pour chasser et pêcher, et vivaient dans des wigwams, de petites tentes d'écorce faciles à démonter.", question: "Dans quel type d'habitation vivaient les Algonquiens ?", options: ["Des maisons longues", "Des châteaux", "Des wigwams", "Des cabanes en pierre"], answer: "Des wigwams" },
      { text: "En Nouvelle-France, vers 1645, la principale activité économique était le commerce des fourrures. Les coureurs des bois voyageaient sur les rivières pour échanger avec les Premières Nations.", question: "Quelle était la grande activité économique en Nouvelle-France ?", options: ["Le commerce des fourrures", "La pêche à la morue", "La vente de bois", "La recherche d'or"], answer: "Le commerce des fourrures" },
      { text: "Pour l'éducation et la santé en Nouvelle-France, c'étaient les communautés religieuses, comme les Ursulines, qui s'occupaient des écoles et des hôpitaux appelés Hôtel-Dieu.", question: "Qui s'occupait des écoles et des hôpitaux en Nouvelle-France ?", options: ["Les rois de France", "Les grands militaires", "Les communautés religieuses", "Les riches marchands"], answer: "Les communautés religieuses" },
      { text: "Les Autochtones utilisaient le canot d'écorce l'été. L'hiver, ils fabriquaient des raquettes avec du bois et du cuir pour ne pas s'enfoncer dans la neige.", question: "Qu'utilisaient les Autochtones pour marcher sur la neige ?", options: ["Des skis", "Des raquettes", "Des patins à glace", "Des grosses bottes"], answer: "Des raquettes" },
      { text: "Champlain a formé des alliances avec les Algonquiens, les Innus et les Hurons-Wendats pour faciliter les échanges, mais cela a provoqué des guerres avec la nation Iroquoise.", question: "Avec quelle nation les Français sont-ils entrés en guerre suite à leurs alliances ?", options: ["La nation Algonquienne", "La nation Innu", "La nation Iroquoise", "La nation Abénakise"], answer: "La nation Iroquoise" }
    ]
  };
  
  const stories = db[state.subject] || db.french;
  const index = getNextIndex('game9Reading_' + state.subject, stories.length);
  const story = stories[index];

  reading9CorrectAnswer = story.answer;
  const shuffledOptions = [...story.options].sort(() => Math.random() - 0.5);

  readingSeconds = 0;
  if(readingTimer) clearInterval(readingTimer);
  readingTimer = setInterval(() => {
    readingSeconds++;
    const timerDisplay = document.getElementById('readingTimerDisplay');
    if(timerDisplay) timerDisplay.innerText = readingSeconds + "s";
  }, 1000);

  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <h2 style="margin-bottom: 0;">Lis le texte attentivement</h2>
        <div style="font-weight: bold; color: var(--secondary);">Temps de lecture: <span id="readingTimerDisplay">0s</span></div>
        <div class="story-text">
          ${makeHTMLWordsClickable(story.text)}

        </div>
        <div class="question-text" style="font-size: 2rem; margin-top: 1rem;">
          ${makeHTMLWordsClickable(story.question)}
        </div>
        <div class="choice-grid" style="grid-template-columns: 1fr 1fr;">
          ${shuffledOptions.map(opt => 
            `<button class="btn btn-primary" style="padding: 1rem; font-size: 1.2rem;" onclick="checkReading9(this, '${opt.replace(/'/g, "\\'")}')">${opt}</button>`
          ).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem; background-color: var(--accent); color: var(--text-dark);">Autre question ➔</button>
      </div>
    </div>
  `;
}

window.checkReading9 = function(btn, answer) {
  if(readingTimer) clearInterval(readingTimer);
  if (answer === reading9CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer();
    setTimeout(() => renderScreen('game'), 2500);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer();
  }
}

// --- Common Game Handlers ---

// Colors the clicked answer button green (correct) or red (wrong), and locks in
// the other buttons once the correct one has been found so the color is visible
// before the next question loads.
function highlightAnswer(btn, isCorrect) {
  if (!btn) return;
  if (isCorrect) {
    btn.classList.add('answer-correct');
    const container = btn.parentElement;
    if (container) {
      container.querySelectorAll('button').forEach(b => b.disabled = true);
    }
  } else {
    btn.classList.add('answer-wrong');
    btn.disabled = true;
  }
}

function handleCorrectAnswer() {
  state.stars += 1;
  speakText("Bravo !");
  playConfetti();
  const headerStars = document.querySelector('.score-display');
  if(headerStars) headerStars.innerHTML = `⭐ ${state.stars}`;
}

function handleWrongAnswer() {
  const card = document.getElementById('gameCard');
  if(card) {
    card.classList.remove('wrong-shake');
    // Trigger reflow
    void card.offsetWidth;
    card.classList.add('wrong-shake');
  }
}

// Initial Run
renderScreen('welcome');

// --- AI Logic ---

function populateVoiceSelect(sel) {
  const voices = getAvailableFrenchVoices();
  const auto = pickFrenchFemaleVoice();
  let options = `<option value="">🪄 Automatique${auto ? ' (' + auto.name + ')' : ''}</option>`;
  options += voices.map(v =>
    `<option value="${v.voiceURI}" ${v.voiceURI === state.voiceURI ? 'selected' : ''}>${v.name} — ${v.lang}</option>`
  ).join('');
  sel.innerHTML = options;
  sel.value = state.voiceURI || '';
}

function renderSettings() {
  setTimeout(() => {
    const sel = document.getElementById('voiceSelect');
    if (sel) populateVoiceSelect(sel);
  }, 0);

  return `
    <div class="glass-card slide" style="max-width: 600px; margin: 0 auto;">
      <h2 style="text-align:center;">⚙️ Paramètres IA</h2>
      <p style="text-align: left; margin-bottom: 1rem; font-size: 1.1rem;">
        Entrez une clé API <a href="https://aistudio.google.com/" target="_blank" style="color:var(--secondary);">Google Gemini</a> pour générer des questions à l'infini.<br><br>Si vous laissez ce champ vide, le jeu utilisera son intelligence classique de base intégrée.
      </p>
      <input type="password" id="apiKeyInput" class="input-field" placeholder="Votre clé API Gemini (AIzaSy...)" value="${state.apiKey}" style="max-width: 100%; margin-bottom: 0.75rem; font-size: 1rem;">
      <div id="apiKeyStatus" style="text-align:center; margin-bottom: 2rem; font-size: 1rem;">
        ${state.apiKey
          ? '✅ Une clé est actuellement enregistrée sur cet appareil.'
          : '⚠️ Aucune clé enregistrée en ce moment — le mode classique est utilisé.'}
      </div>

      <p style="text-align: left; margin-bottom: 1rem; font-size: 1.1rem;">
        🔊 Voix de lecture (choisissez une voix française si celle par défaut ne convient pas) :
      </p>
      <div style="display:flex; gap:0.5rem; align-items:center; margin-bottom: 1rem;">
        <select id="voiceSelect" class="input-field" style="max-width: 100%; font-size: 1rem;"></select>
        <button class="btn btn-secondary" style="padding:0.75rem 1rem;" onclick="testVoice()" title="Tester la voix">▶️</button>
      </div>

      <div style="display:flex; gap:1rem; justify-content:center; margin-top: 1rem;">
        <button class="btn btn-primary" id="saveSettingsBtn" onclick="saveSettings()">Enregistrer</button>
        <button class="btn btn-secondary" onclick="renderScreen('welcome')">Retour</button>
      </div>
    </div>
  `;
}

window.testVoice = function() {
  const sel = document.getElementById('voiceSelect');
  const previousURI = state.voiceURI;
  state.voiceURI = sel ? sel.value : state.voiceURI;
  speakText("Bonjour ! Je suis ta copine pour apprendre en s'amusant.", true);
  state.voiceURI = previousURI;
}

window.saveSettings = async function() {
  const val = document.getElementById('apiKeyInput').value.trim();

  const sel = document.getElementById('voiceSelect');
  const voiceURI = sel ? sel.value : '';
  state.voiceURI = voiceURI;
  localStorage.setItem('educajeux_voice_uri', voiceURI);

  // No key entered: just clear it and leave, nothing to validate.
  if (!val) {
    state.apiKey = '';
    localStorage.setItem('educajeux_api_key', '');
    renderScreen('welcome');
    return;
  }

  const statusEl = document.getElementById('apiKeyStatus');
  const btn = document.getElementById('saveSettingsBtn');
  if (statusEl) statusEl.innerHTML = '🔄 Vérification de la clé...';
  if (btn) btn.disabled = true;

  // Save immediately so the key isn't lost even if verification fails
  // (e.g. transient network issue) — the status message tells the truth either way.
  state.apiKey = val;
  localStorage.setItem('educajeux_api_key', val);

  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + val, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Réponds juste OK." }] }] })
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      throw new Error(errBody?.error?.message || `HTTP ${res.status}`);
    }
    if (statusEl) statusEl.innerHTML = '✅ Clé valide ! Redirection...';
    if (btn) btn.disabled = false;
    setTimeout(() => renderScreen('welcome'), 700);
  } catch (e) {
    console.error('API key validation error:', e);
    if (statusEl) statusEl.innerHTML = `❌ La clé est enregistrée mais ne fonctionne pas :<br><span style="font-size:0.9rem; color:#c0392b;">${e.message}</span>`;
    if (btn) btn.disabled = false;
  }
}

function buildAIPrompt(age, subject) {
  let instructions = "Tu es un créateur de jeux pour enfants québécois. ";
  
  let subjDesc = subject;
  if (state.subSubject) {
    if (state.subSubject === 'counting') subjDesc = "mathématiques (apprendre à compter)";
    if (state.subSubject === 'shapes') subjDesc = "mathématiques (reconnaître les formes ou couleurs)";
    if (state.subSubject === 'alphabet') subjDesc = "français (apprendre les lettres de l'alphabet)";
    if (state.subSubject === 'vocab') subjDesc = "français (vocabulaire et association image-mot)";
    if (state.subSubject === 'syllables') subjDesc = "français (apprentissage de la lecture: découper un mot simple en syllabes)";
    if (state.subSubject === 'reading') subjDesc = "français (compréhension de lecture)";
    if (state.subSubject === 'verbs') subjDesc = "français (conjugaison ou trouver le verbe)";
    if (state.subSubject === 'grammar') subjDesc = "français (grammaire: pronom, nom ou adjectif)";
    if (state.subSubject === 'calculus') subjDesc = "mathématiques (addition, soustraction, multiplication)";
    if (state.subSubject === 'logic') subjDesc = "mathématiques (problèmes de logique simples)";
  }

  instructions += "Génère un défi éducatif court pour un enfant de " + age + " ans en " + subjDesc + ". ";
  instructions += "Le résultat DOIT être un JSON valide au format exact suivant : ";
  instructions += '{"text":"...", "question":"...", "options":["A","B","C","D"], "answer":"A", "spoken":"..."} ';
  instructions += "Pas de Markdown, pas de backticks, uniquement du JSON brut. ";

  if (age === '5') {
    instructions += "L'enfant a 5 ans et ne sait pas lire. ";
    instructions += "Les 'options' doivent être EXACTEMENT 4 emojis, ou 4 lettres simples si c'est alphabet. ";
    instructions += "La réponse doit correspondre exactement à l'une des options. ";

    if (subject === 'math') {
      if (state.subSubject === 'shapes') {
        instructions += "'text' doit être vide. 'question' doit demander de trouver une forme ou une couleur.";
      } else {
        instructions += "'text' doit contenir des emojis répétés (ex: 🚗 🚗 🚗). 'question' doit demander de compter.";
      }
    } else if (state.subSubject === 'syllables') {
      instructions += "'text' doit être vide. 'question' doit être un mot français simple et courant de 1 à 3 syllabes, écrit en MAJUSCULES avec un tiret entre chaque syllabe (ex: \"BA-NA-NE\"). L'emoji de la réponse doit correspondre exactement à ce mot.";
    } else {
      instructions += "Pose une question d'association simple (ex: Trouve le chien).";
    }
  } else {
    instructions += "L'enfant a 8-9 ans et lit couramment. ";

    if (subject === 'math') {
      if (state.subSubject === 'logic') {
        instructions += "'text' doit contenir un petit problème écrit. Les options doivent être 4 nombres.";
      } else {
        instructions += "'text' peut être vide. 'question' est une équation mathématique directe.";
      }
    } else {
      if (state.subSubject === 'verbs' || state.subSubject === 'grammar') {
        instructions += "'text' contains une phrase simple. 'question' demande d'identifier un mot (verbe, pronom, nom, adjectif).";
      } else {
        instructions += "Écris une courte histoire (3-4 phrases). 'question' teste la compréhension.";
      }
    }
  }

  return instructions;
}

window.currentAIAnswer = '';
async function generateAndRenderGame() {
  const prompt = buildAIPrompt(state.age, state.subject);
  
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + state.apiKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      })
    });

    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      const reason = errBody?.error?.message || `HTTP ${response.status}`;
      throw new Error(reason);
    }

    const jsonStr = await response.json();
    if (!jsonStr.candidates || jsonStr.candidates.length === 0) {
      throw new Error(jsonStr.promptFeedback?.blockReason ? "Réponse bloquée par l'IA (" + jsonStr.promptFeedback.blockReason + ")" : "Réponse vide de l'IA.");
    }
    const rawText = jsonStr.candidates[0].content.parts[0].text;
    const aiData = JSON.parse(rawText);
    
    window.currentAIAnswer = aiData.answer;

    const placeholder = document.getElementById('gameCardPlaceholder');
    if(placeholder) {
      placeholder.innerHTML = buildAIGameHtml(aiData);
      placeholder.style.textAlign = 'left';
      placeholder.classList.remove('slide');
      void placeholder.offsetWidth; 
      placeholder.classList.add('slide');
    }

    if(state.voiceEnabled && aiData.spoken) {
      setTimeout(() => speakText(aiData.spoken), 500);
    }
  } catch (error) {
    console.error(error);
    const placeholder = document.getElementById('gameCardPlaceholder');
    if(placeholder) {
      placeholder.innerHTML = `
        <h2 style="color:var(--primary); text-align:center;">Oh non ! Erreur 😔</h2>
        <p style="text-align:center;">${error.message}</p>
        <p style="text-align:center;">L'IA n'a pas pu générer l'histoire. Vérifiez votre clé dans les Paramètres, ou jouez sans clé pour le mode classique !</p>
        <div style="margin-top:2rem; display:flex; gap:1rem; justify-content:center; flex-wrap:wrap;">
            <button class="btn btn-secondary" onclick="state.apiKey=''; localStorage.removeItem('educajeux_api_key'); renderScreen('game')">Jouer Mode Classique</button>
            <button class="btn btn-primary" onclick="renderScreen('settings')">⚙️ Paramètres</button>
        </div>
      `;
    }
  }
}

function buildAIGameHtml(aiData) {
  const shuffledOptions = [...aiData.options].sort(() => Math.random() - 0.5);
  
  let timerHtml = '';
  if (state.age === '9' && state.subject !== 'math') {
    readingSeconds = 0;
    if(readingTimer) clearInterval(readingTimer);
    readingTimer = setInterval(() => {
      readingSeconds++;
      const td = document.getElementById('aiReadingTimer');
      if(td) td.innerText = readingSeconds + 's';
    }, 1000);
    timerHtml = `<div style="font-weight: bold; color: var(--secondary); text-align: left; margin-bottom: 1rem;">Temps de lecture: <span id="aiReadingTimer">0s</span></div>`;
  }

  return `
    <div class="game-area">
      ${timerHtml}
      ${aiData.text ? `<div class="${state.age === '5' ? 'question-text' : 'story-text'}">${state.age === '9' ? makeHTMLWordsClickable(aiData.text) : aiData.text}</div>` : ''}
      <div class="question-text" style="font-size: ${state.age === '5' ? '2.5rem' : '2rem'}; margin-top: 1rem; text-align: center;">
        ${state.age === '9' ? makeHTMLWordsClickable(aiData.question) : aiData.question} ${aiData.spoken ? getAudioButtonHtml(aiData.spoken) : ''}
      </div>
      <div class="answers-grid" style="${state.age === '5' ? 'grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));' : 'grid-template-columns: 1fr 1fr;'}">
        ${shuffledOptions.map(opt => 
          `<button class="btn btn-primary answer-btn" style="padding: 1rem; ${state.age === '5' ? 'font-size: 4rem;' : 'font-size: 1.2rem;'}" onclick="checkAIArea(this, '${opt.toString().replace(/'/g, "\\'")}')">${opt}</button>`
        ).join('')}
      </div>
      <div style="margin-top:2rem; display:flex; gap:1rem; justify-content:center; flex-wrap:wrap; width: 100%;">
        <button class="btn btn-secondary" style="background-color: var(--accent); color: var(--text-dark);" onclick="renderScreen('game')">Autre question ➔</button>
      </div>
    </div>
  `;
}

window.checkAIArea = function(btn, answer) {
  if(readingTimer) clearInterval(readingTimer);
  const card = document.getElementById('gameCardPlaceholder');
  if (answer.toString() === window.currentAIAnswer.toString()) {
    highlightAnswer(btn, true);
    handleCorrectAnswer();
    setTimeout(() => renderScreen('game'), 2500);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswerAI();
  }
}

function handleWrongAnswerAI() {
  const card = document.getElementById('gameCardPlaceholder');
  if(state.voiceEnabled) speakText("Oups ! Essaie encore.");
  if(card) {
    card.classList.remove('wrong-shake');
    void card.offsetWidth;
    card.classList.add('wrong-shake');
  }
}

// --- New Sub-Subject Fallback Functions ---

let vocab5CorrectAnswer = '';
function game5FrenchVocab() {
  const items = [
    { word: '🐕', spoken: 'Trouve le chien' },
    { word: '🐈', spoken: 'Trouve le chat' },
    { word: '🚗', spoken: 'Trouve la voiture' },
    { word: '🍎', spoken: 'Trouve la pomme' },
    { word: '🍌', spoken: 'Trouve la banane' },
    { word: '🏠', spoken: 'Trouve la maison' },
    { word: '☀️', spoken: 'Trouve le soleil' },
    { word: '🌙', spoken: 'Trouve la lune' },
    { word: '🐟', spoken: 'Trouve le poisson' },
    { word: '🐦', spoken: "Trouve l'oiseau" },
    { word: '🌳', spoken: "Trouve l'arbre" },
    { word: '⚽', spoken: 'Trouve le ballon' },
    { word: '🎈', spoken: 'Trouve le ballon de fête' },
    { word: '🚲', spoken: 'Trouve le vélo' }
  ];
  const index = getNextIndex('game5FrenchVocab', items.length);
  const item = items[index];
  vocab5CorrectAnswer = item.word;
  let options = new Set([item.word]);
  const allEmojis = items.map(i => i.word);
  while(options.size < 4) {
    options.add(allEmojis[Math.floor(Math.random() * allEmojis.length)]);
  }
  const shuffledOptions = Array.from(options).sort(() => Math.random() - 0.5);
  setTimeout(() => speakText(item.spoken), 500);
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="question-text" style="display:flex; align-items:center;">
          ${item.spoken} ${getAudioButtonHtml(item.spoken)}
        </div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => `<button class="btn btn-primary answer-btn" style="font-size:4rem;" onclick="checkVocab5(this, '${opt}')">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
window.checkVocab5 = function(btn, answer) {
  if (answer === vocab5CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer(); speakText("Essaie encore !");
  }
}

// --- 5 Year Old French Reading (syllable blending) ---
let reading5CorrectAnswer = '';
const READING5_WORDS = [
  { syllables: ['CHAT'], word: 'chat', emoji: '🐱' },
  { syllables: ['VÉ', 'LO'], word: 'vélo', emoji: '🚲' },
  { syllables: ['BA', 'LLON'], word: 'ballon', emoji: '⚽' },
  { syllables: ['SO', 'LEIL'], word: 'soleil', emoji: '☀️' },
  { syllables: ['MAI', 'SON'], word: 'maison', emoji: '🏠' },
  { syllables: ['LU', 'NE'], word: 'lune', emoji: '🌙' },
  { syllables: ['PO', 'MME'], word: 'pomme', emoji: '🍎' },
  { syllables: ['BÉ', 'BÉ'], word: 'bébé', emoji: '👶' },
  { syllables: ['RO', 'BOT'], word: 'robot', emoji: '🤖' },
  { syllables: ['FLEUR'], word: 'fleur', emoji: '🌸' },
  { syllables: ['POI', 'SSON'], word: 'poisson', emoji: '🐟' },
  { syllables: ['TO', 'MA', 'TE'], word: 'tomate', emoji: '🍅' },
  { syllables: ['BA', 'NA', 'NE'], word: 'banane', emoji: '🍌' },
  { syllables: ['DO', 'DO'], word: 'dodo', emoji: '😴' },
  { syllables: ['GÂ', 'TEAU'], word: 'gâteau', emoji: '🎂' },
  { syllables: ['LI', 'VRE'], word: 'livre', emoji: '📖' }
];

function game5FrenchReading() {
  const index = getNextIndex('game5FrenchReading', READING5_WORDS.length);
  const item = READING5_WORDS[index];
  reading5CorrectAnswer = item.emoji;

  let options = new Set([item.emoji]);
  const allEmojis = READING5_WORDS.map(i => i.emoji);
  while (options.size < 4) {
    options.add(allEmojis[Math.floor(Math.random() * allEmojis.length)]);
  }
  const shuffledOptions = Array.from(options).sort(() => Math.random() - 0.5);

  const syllableChips = item.syllables.map(syl =>
    `<span class="syllable-chip" onclick="speakText('${syl}', true, 0.7)">${syl}</span>`
  ).join('');

  setTimeout(() => speakText(item.word, true, 0.75), 500);

  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="question-text" style="font-size: 1.6rem;">Clique sur chaque syllabe pour l'entendre, puis trouve l'image !</div>
        <div class="syllable-row">${syllableChips}</div>
        <button class="btn btn-secondary" style="margin-bottom: 1.5rem;" onclick="speakText('${item.word}', true, 0.75)">🔊 Écouter le mot en entier</button>
        <div class="answers-grid">
          ${shuffledOptions.map(opt =>
            `<button class="btn btn-primary answer-btn" style="font-size:4rem;" onclick="checkReading5(this, '${opt}')">${opt}</button>`
          ).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre mot ➔</button>
      </div>
    </div>
  `;
}
window.checkReading5 = function(btn, answer) {
  if (answer === reading5CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer(); speakText("Essaie encore !");
  }
}

let shapes5CorrectAnswer = '';
function game5MathShapes() {
  const items = [
    { word: '🔴', spoken: 'Trouve le cercle rouge' },
    { word: '🟦', spoken: 'Trouve le carré bleu' },
    { word: '🔺', spoken: 'Trouve le triangle rouge' },
    { word: '⭐', spoken: "Trouve l'étoile" },
    { word: '🟩', spoken: 'Trouve le carré vert' },
    { word: '🔵', spoken: 'Trouve le cercle bleu' },
    { word: '🟠', spoken: 'Trouve le cercle orange' },
    { word: '🟡', spoken: 'Trouve le cercle jaune' },
    { word: '🟣', spoken: 'Trouve le cercle violet' },
    { word: '⬛', spoken: 'Trouve le carré noir' }
  ];
  const index = getNextIndex('game5MathShapes', items.length);
  const item = items[index];
  shapes5CorrectAnswer = item.word;
  let options = new Set([item.word]);
  const allEmojis = items.map(i => i.word);
  while(options.size < 4) {
    options.add(allEmojis[Math.floor(Math.random() * allEmojis.length)]);
  }
  const shuffledOptions = Array.from(options).sort(() => Math.random() - 0.5);
  setTimeout(() => speakText(item.spoken), 500);
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="question-text" style="display:flex; align-items:center;">
          ${item.spoken} ${getAudioButtonHtml(item.spoken)}
        </div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => `<button class="btn btn-primary answer-btn" style="font-size:4rem;" onclick="checkShapes5(this, '${opt}')">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
window.checkShapes5 = function(btn, answer) {
  if (answer === shapes5CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer(); speakText("Essaie encore !");
  }
}

let logic9CorrectAnswer = '';
function game9MathLogic() {
  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const templates = [
    () => {
      const start = rand(12, 25), eat = rand(2, 6), give = rand(1, 5);
      return { q: `J'ai ${start} pommes. J'en mange ${eat} et j'en donne ${give} à mon frère. Combien m'en reste-t-il ?`, a: start - eat - give };
    },
    () => {
      const price = [5, 8, 10, 12, 15, 18][rand(0, 5)];
      const bill = price < 15 ? 20 : 50;
      return { q: `Un livre coûte ${price}$. J'ai un billet de ${bill}$. Combien va-t-on me rendre ?`, a: bill - price };
    },
    () => {
      const boxes = rand(2, 6), items = rand(3, 8);
      return { q: `Il y a ${boxes} boîtes. Chaque boîte contient ${items} crayons. Combien y a-t-il de crayons au total ?`, a: boxes * items };
    },
    () => {
      const total = rand(10, 24), leave = rand(2, total - 3);
      return { q: `Il y a ${total} enfants dans la cour. ${leave} enfants partent jouer au ballon. Combien reste-t-il d'enfants dans la cour ?`, a: total - leave };
    },
    () => {
      const each = rand(2, 6), friends = rand(2, 5);
      return { q: `${friends} amis se partagent également ${each * friends} bonbons. Combien de bonbons chaque ami reçoit-il ?`, a: each };
    },
    () => {
      const perRow = rand(3, 8), rows = rand(2, 5);
      return { q: `Un jardinier plante ${rows} rangées de fleurs avec ${perRow} fleurs par rangée. Combien de fleurs a-t-il plantées ?`, a: perRow * rows };
    },
    () => {
      const age = rand(8, 14), diff = rand(1, 5);
      return { q: `Marie a ${age} ans. Son petit frère a ${diff} ans de moins qu'elle. Quel âge a son petit frère ?`, a: age - diff };
    },
    () => {
      const red = rand(5, 20), blue = rand(5, 20);
      return { q: `Un sac contient ${red} billes rouges et ${blue} billes bleues. Combien y a-t-il de billes en tout ?`, a: red + blue };
    },
    () => {
      const pages = rand(40, 90), readToday = rand(10, 30);
      return { q: `Un livre a ${pages} pages. Léo en a déjà lu ${readToday}. Combien de pages lui reste-t-il à lire ?`, a: pages - readToday };
    },
    () => {
      const perPack = rand(2, 6), packs = rand(3, 8);
      return { q: `À l'épicerie, un paquet contient ${perPack} biscuits. Combien de biscuits y a-t-il dans ${packs} paquets ?`, a: perPack * packs };
    }
  ];

  if (!state.shuffledDecks['logic9']) state.shuffledDecks['logic9'] = [];
  let item, question;
  do {
    const templateIndex = getNextIndex('logic9Templates', templates.length);
    item = templates[templateIndex]();
    question = item.q;
  } while (state.shuffledDecks['logic9'].includes(question));
  state.shuffledDecks['logic9'].push(question);
  if (state.shuffledDecks['logic9'].length >= 100) state.shuffledDecks['logic9'] = [];

  logic9CorrectAnswer = item.a;
  let options = new Set([item.a]);
  while(options.size < 4) {
    const wrong = item.a + rand(-6, 6);
    if (wrong !== item.a && wrong >= 0) options.add(wrong);
  }
  const shuffledOptions = Array.from(options).sort(() => Math.random() - 0.5);
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="story-text">${item.q}</div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => `<button class="btn btn-primary answer-btn" onclick="checkLogic9(this, ${opt})">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
window.checkLogic9 = function(btn, answer) {
  if (answer === logic9CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer();
  }
}

// Sentence generator for age-9 French verb/grammar practice. Combines subject,
// verb and tail-phrase word banks (all regular -er verbs, so je/il/elle/nous/ils
// conjugations stay grammatically correct by construction) into a huge combinatorial
// space instead of a handful of fixed sentences, so questions don't repeat for a
// very long time.
const FRENCH_SUB9_VERBS_SG = ['mange', 'chante', 'joue', 'regarde', 'écoute', 'marche', 'saute', 'dessine', 'danse', 'parle', 'aime', 'montre', 'trouve', 'ferme', 'cherche', 'arrive', 'pleure', 'brille', 'tombe'];
const FRENCH_SUB9_VERBS_NOUS = ['mangeons', 'chantons', 'jouons', 'regardons', 'écoutons', 'marchons', 'sautons', 'dessinons', 'dansons', 'parlons', 'aimons', 'montrons', 'trouvons', 'fermons', 'cherchons', 'arrivons', 'pleurons', 'brillons', 'tombons'];
const FRENCH_SUB9_VERBS_PL = ['mangent', 'chantent', 'jouent', 'regardent', 'écoutent', 'marchent', 'sautent', 'dessinent', 'dansent', 'parlent', 'aiment', 'montrent', 'trouvent', 'ferment', 'cherchent', 'arrivent', 'pleurent', 'brillent', 'tombent'];
const FRENCH_SUB9_PRONOUNS_SG = ['Il', 'Elle', 'Je'];
const FRENCH_SUB9_NOUNS_SG = ['Le chat', 'Le chien', 'Mon frère', 'Ma sœur', 'Le garçon', 'La fille', 'Le lapin', 'La souris'];
const FRENCH_SUB9_PRONOUNS_PL = ['Ils', 'Elles'];
const FRENCH_SUB9_NOUNS_PL = ['Les enfants', 'Mes amis', 'Les chats', 'Les oiseaux', 'Les élèves', 'Mes cousins'];
const FRENCH_SUB9_ADJ_NOUN = [
  { phrase: 'Le petit chat', adj: 'petit', noun: 'chat' },
  { phrase: 'La grande fille', adj: 'grande', noun: 'fille' },
  { phrase: 'Le beau garçon', adj: 'beau', noun: 'garçon' },
  { phrase: 'La jolie fleur', adj: 'jolie', noun: 'fleur' },
  { phrase: 'Le vieux monsieur', adj: 'vieux', noun: 'monsieur' },
  { phrase: 'La petite souris', adj: 'petite', noun: 'souris' },
  { phrase: 'Le grand arbre', adj: 'grand', noun: 'arbre' },
  { phrase: 'La belle maison', adj: 'belle', noun: 'maison' },
  { phrase: 'Le gentil chien', adj: 'gentil', noun: 'chien' },
  { phrase: 'La rapide voiture', adj: 'rapide', noun: 'voiture' },
  { phrase: 'Le nouveau robot', adj: 'nouveau', noun: 'robot' },
  { phrase: 'La longue rivière', adj: 'longue', noun: 'rivière' }
];
const FRENCH_SUB9_TAILS = ['dans le jardin', 'très vite', 'chaque matin', 'avec ses amis', 'dans la classe', 'avec joie', 'silencieusement', 'tous les jours', 'près de la fenêtre', 'dans la cour', 'avec bonheur', 'doucement', 'dans la forêt', 'au parc', 'à la maison', 'sur le tapis', 'derrière la porte', 'sous un arbre'];

function fsPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function fsPickN(arr, n) {
  const pool = [...arr];
  const out = [];
  while (out.length < n && pool.length > 0) {
    out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return out;
}

function generateFrenchSub9(type) {
  const tail = fsPick(FRENCH_SUB9_TAILS);
  let subject, verb, question, answer;

  if (type === 'verbs') {
    const bucket = fsPick(['sg', 'nous', 'pl']);
    if (bucket === 'sg') { subject = fsPick([...FRENCH_SUB9_PRONOUNS_SG, ...FRENCH_SUB9_NOUNS_SG]); verb = fsPick(FRENCH_SUB9_VERBS_SG); }
    else if (bucket === 'nous') { subject = 'Nous'; verb = fsPick(FRENCH_SUB9_VERBS_NOUS); }
    else { subject = fsPick([...FRENCH_SUB9_PRONOUNS_PL, ...FRENCH_SUB9_NOUNS_PL]); verb = fsPick(FRENCH_SUB9_VERBS_PL); }
    question = 'Quel est le verbe conjugué ?';
    answer = verb;
  } else {
    const subType = fsPick(['pronoun', 'adjective', 'noun']);
    if (subType === 'pronoun') {
      const bucket = fsPick(['sg', 'nous', 'pl']);
      if (bucket === 'sg') { subject = fsPick(FRENCH_SUB9_PRONOUNS_SG); verb = fsPick(FRENCH_SUB9_VERBS_SG); }
      else if (bucket === 'nous') { subject = 'Nous'; verb = fsPick(FRENCH_SUB9_VERBS_NOUS); }
      else { subject = fsPick(FRENCH_SUB9_PRONOUNS_PL); verb = fsPick(FRENCH_SUB9_VERBS_PL); }
      question = 'Quel est le pronom dans la phrase ?';
      answer = subject;
    } else {
      const combo = fsPick(FRENCH_SUB9_ADJ_NOUN);
      subject = combo.phrase;
      verb = fsPick(FRENCH_SUB9_VERBS_SG);
      question = subType === 'adjective' ? "Trouve l'adjectif dans cette phrase." : 'Quel est le nom dans la phrase ?';
      answer = subType === 'adjective' ? combo.adj : combo.noun;
    }
  }

  const sentence = `${subject} ${verb} ${tail}`;
  const words = [...new Set(sentence.split(' '))].filter(w => w !== answer);
  const distractors = fsPickN(words, 3);
  const options = [answer, ...distractors].sort(() => Math.random() - 0.5);

  return { text: sentence + '.', question, answer, options };
}

function buildFrenchSub9(type) {
  const deckKey = 'frenchSub9_' + type;
  if (!state.shuffledDecks[deckKey]) state.shuffledDecks[deckKey] = [];
  let item;
  let attempts = 0;
  do {
    item = generateFrenchSub9(type);
    attempts++;
  } while (state.shuffledDecks[deckKey].includes(item.text) && attempts < 20);
  state.shuffledDecks[deckKey].push(item.text);
  if (state.shuffledDecks[deckKey].length >= 100) state.shuffledDecks[deckKey] = [];

  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="story-text">${makeHTMLWordsClickable(item.text)}</div>
        <div class="question-text" style="font-size: 2rem;">${makeHTMLWordsClickable(item.question)} ${getAudioButtonHtml(item.question)}</div>
        <div class="answers-grid" style="grid-template-columns: 1fr 1fr;">
          ${item.options.map(opt => `<button class="btn btn-primary" style="padding:1rem; font-size:1.5rem;" onclick="checkFrenchSub9(this, '${opt.replace(/'/g, "\\'")}', '${item.answer.replace(/'/g, "\\'")}')">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
function game9FrenchVerbs() { return buildFrenchSub9('verbs'); }
function game9FrenchGrammar() { return buildFrenchSub9('grammar'); }
window.checkFrenchSub9 = function(btn, answer, correct) {
  if (answer === correct) {
    highlightAnswer(btn, true);
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer();
  }
}

let universSocial9CorrectAnswer = '';
function game9UniversSocial() {
  const arr = [
    { q: "L'agriculture au Québec a beaucoup changé depuis l'époque des Seigneurs. Quelle machine aide aujourd'hui à récolter le blé ?", a: "La moissonneuse-batteuse", options: ["La charrue à bœufs", "La moissonneuse-batteuse", "La pelle", "Le râteau"] },
    { q: "Le Québec est situé sur quel continent ?", a: "Amérique du Nord", options: ["Europe", "Afrique", "Amérique du Nord", "Asie"] },
    { q: "Quel fleuve important traverse le Québec ?", a: "Le Saint-Laurent", options: ["Le Nil", "L'Amazone", "Le Saint-Laurent", "Le Mississippi"] },
    { q: "Comment appelle-t-on les premiers habitants du territoire québécois ?", a: "Les Premières Nations", options: ["Les Premières Nations", "Les Colons", "Les Seigneurs", "Les Explorateurs"] },
    { q: "Quelle langue parle-t-on principalement au Québec ?", a: "Le français", options: ["L'anglais", "Le français", "L'espagnol", "L'italien"] },
    { q: "Quel était le principal moyen de transport pour explorer le territoire il y a 300 ans ?", a: "Le canot", options: ["La voiture", "Le train", "Le canot", "L'avion"] },
    { q: "Quelle saison est la plus froide au Québec ?", a: "L'hiver", options: ["L'été", "L'automne", "Le printemps", "L'hiver"] },
    { q: "Quel bâtiment servait de centre religieux et social dans un village d'autrefois ?", a: "L'église", options: ["L'église", "Le magasin général", "La grange", "Le moulin"] },
    { q: "Quelle est la capitale nationale du Québec ?", a: "Québec", options: ["Montréal", "Québec", "Ottawa", "Gatineau"] }
  ];
  const index = getNextIndex('universSocial9', arr.length);
  const item = arr[index];
  universSocial9CorrectAnswer = item.a;
  const shuffledOptions = [...item.options].sort(() => Math.random() - 0.5);
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="story-text">${item.q}</div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => `<button class="btn btn-primary answer-btn" onclick="checkUniversSocial9(this, '${opt}')">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
window.checkUniversSocial9 = function(btn, answer) {
  if (answer === universSocial9CorrectAnswer) {
    highlightAnswer(btn, true);
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    highlightAnswer(btn, false);
    handleWrongAnswer();
  }
}
