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
  shuffledDecks: {},
  previousScreen: null,
  relaxMode: 'blocks',
  profileId: null,
  newProfile: null // { name, avatar } while a parent is adding a child
};

// --- Profils (un par enfant) ---
const PROFILE_AVATARS = ['🦁', '🐼', '🦄', '🐸', '🚀', '🦖', '🐱', '🐶', '🦋', '⚽'];
function loadProfiles() {
  try { return JSON.parse(localStorage.getItem('educajeux_profiles')) || []; } catch (e) { return []; }
}
function saveProfiles(list) {
  try { localStorage.setItem('educajeux_profiles', JSON.stringify(list)); } catch (e) {}
}
function currentProfile() {
  return loadProfiles().find(p => p.id === state.profileId) || null;
}
function updateCurrentProfile(changes) {
  const list = loadProfiles();
  const p = list.find(x => x.id === state.profileId);
  if (!p) return;
  Object.assign(p, changes);
  saveProfiles(list);
}
function levelLabel(age) { return age === '5' ? 'Maternelle' : '3e-4e année'; }

function getNextIndex(gameKey, maxItems) {
  // Rebuild the deck if the question bank changed size since it was saved
  if (state.shuffledDecks[gameKey + '#n'] !== maxItems) {
    state.shuffledDecks[gameKey] = [];
    state.shuffledDecks[gameKey + '#n'] = maxItems;
  }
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
  // The confetti library comes from the internet; without it the game must keep going.
  if (typeof confetti !== 'function') return;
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
  if (screenName === 'subjectSelect') backTarget = state.profileId ? 'welcome' : 'ageSelect';
  if (screenName === 'subSubjectSelect') backTarget = 'subjectSelect';
  if (screenName === 'game') {
    backTarget = (state.subject === 'math' || state.subject === 'french') ? 'subSubjectSelect' : 'subjectSelect';
    if (state.subSubject === 'lire' && state.readStep) backTarget = 'readPath';
  }
  if (screenName === 'relax') backTarget = state.previousScreen || 'subjectSelect';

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

  let relaxBtnHtml = '';
  if (screenName !== 'relax') {
    relaxBtnHtml = `
      <button class="btn" style="padding: 0.5rem; font-size: 1.5rem; margin-right: 1rem; background: var(--card-bg); border: 2px solid var(--secondary); box-shadow: inset 0 0 0 2px rgba(255,255,255,0.5); border-radius: 50%; width: 50px; height: 50px; display: flex; align-items: center; justify-content: center; cursor: pointer;" onclick="openRelax()" title="Zone de détente">
        🧘
      </button>
    `;
  }

  return `
    <div class="top-bar slide" style="flex-wrap: wrap; gap: 1rem;">
      <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
        ${backBtnHtml}
        ${settingsBtnHtml}
        ${voiceBtnHtml}
        ${relaxBtnHtml}
        <div class="player-info" onclick="renderScreen('welcome')" title="Changer de joueur">
          ${(currentProfile() && currentProfile().avatar) || '👤'} ${state.playerName} ${state.age ? `(${levelLabel(state.age)})` : ''}
        </div>
      </div>
      <div class="score-display">
        ⭐ ${state.stars} 
      </div>
    </div>
  `;
}

// --- Screens ---

function openRelax() {
  if (state.currentScreen !== 'relax') state.previousScreen = state.currentScreen;
  renderScreen('relax');
}

function renderScreen(screenName) {
  state.currentScreen = screenName;
  let content = '';
  switch (screenName) {
    case 'welcome':
      content = renderWelcome();
      break;
    case 'relax':
      content = renderRelax();
      break;
    case 'readPath':
      state.readStep = null;
      state.currentScreen = 'game';
      appDiv.innerHTML = renderHeader('game') + renderReadPath();
      return;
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
      if (state.subSubject === 'lire') {
        // The reading path is always local and step-by-step (never AI-generated)
        content = state.readStep ? renderReadStep() : renderReadPath();
      } else if (typeof curriculumGame === 'function' && (content = curriculumGame())) {
        // Québec curriculum activities (curriculum.js)
      } else if (!state.apiKey) {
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
  if (screenName === 'game' && state.profileId) updateCurrentProfile({ decks: state.shuffledDecks });

  if (screenName === 'relax') {
    setTimeout(() => {
      if (state.relaxMode === 'bubbles') initBubbles();
      else initBlocksCanvas();
    }, 0);
  }
}

function renderWelcome() {
  const profiles = loadProfiles();
  state.profileId = null;
  if (profiles.length === 0) return renderAddProfile();
  setTimeout(() => speakText("Qui joue ?"), 400);
  return `
    <div class="slide">
      <h1 style="text-align:center;">Bienvenue sur Éducajeux ! 🚀</h1>
      <h2 style="display:flex; align-items:center; justify-content:center;">Qui joue ? ${getAudioButtonHtml("Qui joue ?")}</h2>
      <div class="choice-grid">
        ${profiles.map(p => `
          <div class="choice-card profile-card" onclick="selectProfile('${p.id}')">
            <button class="profile-delete" title="Supprimer ce profil" onclick="event.stopPropagation(); deleteProfile('${p.id}')">✕</button>
            <div class="choice-icon">${p.avatar}</div>
            <div class="choice-title">${escapeHtml(p.name)}</div>
            <p>${levelLabel(p.age)} · ⭐ ${p.stars || 0}</p>
          </div>`).join('')}
        <div class="choice-card" onclick="renderScreenRaw(renderAddProfile())">
          <div class="choice-icon">➕</div>
          <div class="choice-title">Ajouter un enfant</div>
        </div>
      </div>
    </div>
  `;
}

function escapeHtml(t) {
  return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Show a screen built outside renderScreen (profile creation steps)
function renderScreenRaw(html) {
  state.currentScreen = 'welcome';
  appDiv.innerHTML = html;
}

function renderAddProfile() {
  if (!state.newProfile) state.newProfile = { name: '', avatar: PROFILE_AVATARS[0] };
  const np = state.newProfile;
  const hasProfiles = loadProfiles().length > 0;
  return `
    <div class="glass-card slide">
      <h1>${hasProfiles ? 'Nouveau joueur' : 'Bienvenue sur Éducajeux ! 🚀'}</h1>
      <p>Un parent peut écrire le prénom de l'enfant.</p>
      <div style="margin-top: 1.5rem; display: flex; flex-direction: column; align-items: center; gap: 1rem; width: 100%;">
        <input type="text" id="nameInput" class="input-field" placeholder="Prénom" maxlength="20" value="${escapeHtml(np.name)}"
               oninput="state.newProfile.name = this.value">
        <p style="margin:0;">Choisis ton image :</p>
        <div class="avatar-row">
          ${PROFILE_AVATARS.map(a => `<button class="avatar-btn ${a === np.avatar ? 'selected' : ''}" onclick="pickAvatar('${a}')">${a}</button>`).join('')}
        </div>
        <p style="margin:0;">Niveau :</p>
        <div class="choice-grid" style="width:100%;">
          <div class="choice-card" onclick="createProfile('5')">
            <div class="choice-icon">🧸</div>
            <div class="choice-title">Maternelle</div>
            <p>4-5 ans</p>
          </div>
          <div class="choice-card" onclick="createProfile('9')">
            <div class="choice-icon">🎒</div>
            <div class="choice-title">3e - 4e année</div>
            <p>8-10 ans</p>
          </div>
        </div>
        ${hasProfiles ? `<button class="btn btn-secondary" onclick="state.newProfile = null; renderScreen('welcome')">Annuler</button>` : ''}
      </div>
    </div>
  `;
}

function pickAvatar(a) {
  const input = document.getElementById('nameInput');
  if (input) state.newProfile.name = input.value;
  state.newProfile.avatar = a;
  renderScreenRaw(renderAddProfile());
}

function createProfile(age) {
  const input = document.getElementById('nameInput');
  const name = (input ? input.value : state.newProfile.name).trim();
  if (!name) {
    if (input) { input.focus(); input.classList.add('wrong-shake'); setTimeout(() => input.classList.remove('wrong-shake'), 500); }
    speakText("Écris d'abord ton prénom.");
    return;
  }
  const list = loadProfiles();
  const p = { id: 'p' + Date.now(), name, avatar: state.newProfile.avatar, age, stars: 0, countMax: 5, countStreak: 0 };
  list.push(p);
  saveProfiles(list);
  state.newProfile = null;
  selectProfile(p.id);
}

function selectProfile(id) {
  const p = loadProfiles().find(x => x.id === id);
  if (!p) return renderScreen('welcome');
  state.profileId = p.id;
  state.playerName = p.name;
  state.age = p.age;
  state.stars = p.stars || 0;
  // Questions already seen are remembered per child, so they don't come back day after day
  state.shuffledDecks = p.decks || {};
  state.skipSubjectPrompt = true;
  renderScreen('subjectSelect');
  setTimeout(() => speakText(`Bonjour ${p.name} ! Que veux-tu apprendre aujourd'hui ?`), 50);
}

function deleteProfile(id) {
  const p = loadProfiles().find(x => x.id === id);
  if (!p) return;
  if (!window.confirm(`Supprimer le profil de ${p.name} et ses étoiles ?`)) return;
  saveProfiles(loadProfiles().filter(x => x.id !== id));
  renderScreen('welcome');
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
  if (state.skipSubjectPrompt) state.skipSubjectPrompt = false; // the "Bonjour" greeting already asks
  else setTimeout(() => speakText("Que veux-tu apprendre aujourd'hui ?"), 500);
  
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
        <div class="choice-card read-feature" onclick="selectSubSubject('lire')">
          <div class="choice-icon">📚</div>
          <div class="choice-title">Apprendre à lire</div>
          <p>5 étapes</p>
        </div>
        <div class="choice-card" onclick="selectSubSubject('alphabet')">
          <div class="choice-icon">🔤</div>
          <div class="choice-title">Les lettres</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('rimes')">
          <div class="choice-icon">🎵</div>
          <div class="choice-title">Les rimes</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('syllabes')">
          <div class="choice-icon">👏</div>
          <div class="choice-title">Les syllabes</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('vocab')">
          <div class="choice-icon">🐕</div>
          <div class="choice-title">Vocabulaire</div>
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
        <div class="choice-card" onclick="selectSubSubject('chiffres')">
          <div class="choice-icon">🔟</div>
          <div class="choice-title">Les nombres</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('plusmoins')">
          <div class="choice-icon">⚖️</div>
          <div class="choice-title">Plus ou moins</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('suites')">
          <div class="choice-icon">🔁</div>
          <div class="choice-title">Les suites</div>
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
          <div class="choice-icon">🔎</div>
          <div class="choice-title">Trouve le verbe</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('grammar')">
          <div class="choice-icon">🧩</div>
          <div class="choice-title">Grammaire</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('conjugaison')">
          <div class="choice-icon">🕒</div>
          <div class="choice-title">Conjugaison</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('orthographe')">
          <div class="choice-icon">✍️</div>
          <div class="choice-title">Orthographe</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('vocabulaire')">
          <div class="choice-icon">📚</div>
          <div class="choice-title">Vocabulaire</div>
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
        <div class="choice-card" onclick="selectSubSubject('fractions')">
          <div class="choice-icon">🍕</div>
          <div class="choice-title">Fractions</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('nombres')">
          <div class="choice-icon">🔢</div>
          <div class="choice-title">Nombres</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('decimaux')">
          <div class="choice-icon">💲</div>
          <div class="choice-title">Décimaux et argent</div>
        </div>
        <div class="choice-card" onclick="selectSubSubject('geometrie')">
          <div class="choice-icon">📐</div>
          <div class="choice-title">Géométrie et mesure</div>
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
  state.readStep = null;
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
// Starts at 1-5. After 6 good first-try answers in a row it grows to 1-7, then 1-10.
let math5CorrectAnswer = 0;
let math5FirstTry = true;
function game5Math() {
  const emojis = ['🍎', '🚗', '🐱', '🦋', '⭐', '🎈', '🍕', '⚽', '🧸', '🌸', '🚀', '🐶', '🐢', '🍉', '🐦', '🌻', '🍓', '🐸', '🎁', '🍪', '🐝'];
  const prof = currentProfile();
  const countMax = (prof && prof.countMax) || 5;
  let emoji, count, key;
  if (!state.shuffledDecks['math5']) state.shuffledDecks['math5'] = [];
  let attempts = 0;
  do {
    emoji = emojis[Math.floor(Math.random() * emojis.length)];
    count = Math.floor(Math.random() * countMax) + 1;
    key = emoji + '-' + count;
    attempts++;
  } while (state.shuffledDecks['math5'].includes(key) && attempts < 50);
  state.shuffledDecks['math5'].push(key);
  if (state.shuffledDecks['math5'].length >= 100) state.shuffledDecks['math5'] = [];

  math5CorrectAnswer = count;
  math5FirstTry = true;

  // Rows of 5 are much easier to count for little ones
  let visualItems = '';
  for (let i = 0; i < count; i++) {
    visualItems += `<span>${emoji}</span>`;
    if (i === 4 && count > 5) visualItems += '<br>';
  }

  const question = `Combien y a-t-il de choses ici ?`;
  setTimeout(() => speakText("Combien y a-t-il d'objets ?"), 500);

  const numbers = Array.from({ length: countMax }, (_, i) => i + 1);
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="question-text" style="display:flex; align-items:center;">
          ${question} ${getAudioButtonHtml("Combien y a-t-il d'objets ?")}
        </div>
        <div class="visual-items" style="line-height:1.3;">${visualItems}</div>
        <div class="answers-grid">
          ${numbers.map(n =>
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
    const prof = currentProfile();
    if (prof) {
      let streak = math5FirstTry ? (prof.countStreak || 0) + 1 : 0;
      let max = prof.countMax || 5;
      if (streak >= 6 && max < 10) {
        max = max < 7 ? 7 : 10;
        streak = 0;
        setTimeout(() => speakText(`Super ! Maintenant on compte jusqu'à ${max} !`), 900);
      }
      updateCurrentProfile({ countStreak: streak, countMax: max });
    }
    setTimeout(() => renderScreen('game'), 2200);
  } else {
    math5FirstTry = false;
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
    { word: 'D', spoken: 'Trouve la lettre D', altText: 'D comme Dauphin', optionType: 'letter' },
    { word: 'E', spoken: 'Trouve la lettre E', altText: 'E comme École', optionType: 'letter' },
    { word: 'F', spoken: 'Trouve la lettre F', altText: 'F comme Fleur', optionType: 'letter' },
    { word: 'G', spoken: 'Trouve la lettre G', altText: 'G comme Gâteau', optionType: 'letter' },
    { word: 'H', spoken: 'Trouve la lettre H', altText: 'H comme Hibou', optionType: 'letter' },
    { word: 'I', spoken: 'Trouve la lettre I', altText: 'I comme Île', optionType: 'letter' },
    { word: 'J', spoken: 'Trouve la lettre J', altText: 'J comme Jardin', optionType: 'letter' },
    { word: 'K', spoken: 'Trouve la lettre K', altText: 'K comme Kangourou', optionType: 'letter' },
    { word: 'L', spoken: 'Trouve la lettre L', altText: 'L comme Lion', optionType: 'letter' },
    { word: 'M', spoken: 'Trouve la lettre M', altText: 'M comme Maman', optionType: 'letter' },
    { word: 'N', spoken: 'Trouve la lettre N', altText: 'N comme Nuage', optionType: 'letter' },
    { word: 'O', spoken: 'Trouve la lettre O', altText: 'O comme Oiseau', optionType: 'letter' },
    { word: 'P', spoken: 'Trouve la lettre P', altText: 'P comme Papa', optionType: 'letter' },
    { word: 'Q', spoken: 'Trouve la lettre Q', altText: 'Q comme Quille', optionType: 'letter' },
    { word: 'R', spoken: 'Trouve la lettre R', altText: 'R comme Renard', optionType: 'letter' },
    { word: 'S', spoken: 'Trouve la lettre S', altText: 'S comme Soleil', optionType: 'letter' },
    { word: 'T', spoken: 'Trouve la lettre T', altText: 'T comme Train', optionType: 'letter' },
    { word: 'U', spoken: 'Trouve la lettre U', altText: 'U comme Usine', optionType: 'letter' },
    { word: 'V', spoken: 'Trouve la lettre V', altText: 'V comme Vélo', optionType: 'letter' },
    { word: 'W', spoken: 'Trouve la lettre W', altText: 'W comme Wagon', optionType: 'letter' },
    { word: 'X', spoken: 'Trouve la lettre X', altText: 'X comme Xylophone', optionType: 'letter' },
    { word: 'Y', spoken: 'Trouve la lettre Y', altText: 'Y comme Yogourt', optionType: 'letter' },
    { word: 'Z', spoken: 'Trouve la lettre Z', altText: 'Z comme Zèbre', optionType: 'letter' }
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

  let attempts = 0;
  do {
    op = operators[Math.floor(Math.random() * operators.length)];
    if (op === '+') {
      // 3-digit additions, often with carrying (4e année)
      num1 = Math.floor(Math.random() * 800) + 100;
      num2 = Math.floor(Math.random() * 800) + 100;
      math9CorrectAnswer = num1 + num2;
    } else if (op === '-') {
      // 3-digit subtractions, result always positive
      num1 = Math.floor(Math.random() * 800) + 200;
      num2 = Math.floor(Math.random() * (num1 - 100)) + 50;
      math9CorrectAnswer = num1 - num2;
    } else if (op === 'x') {
      if (Math.random() < 0.7) {
        // multiplication tables 2 to 10
        num1 = Math.floor(Math.random() * 9) + 2;
        num2 = Math.floor(Math.random() * 9) + 2;
      } else {
        // 2-digit x 1-digit
        num1 = Math.floor(Math.random() * 38) + 12;
        num2 = Math.floor(Math.random() * 8) + 2;
      }
      math9CorrectAnswer = num1 * num2;
    } else if (op === '÷') {
      num2 = Math.floor(Math.random() * 9) + 2;   // divisor, 2-10
      math9CorrectAnswer = Math.floor(Math.random() * 9) + 2; // quotient, 2-10
      num1 = num2 * math9CorrectAnswer;             // always divides evenly
    }
    question = `${num1} ${op} ${num2} = ?`;
    attempts++;
  } while (state.shuffledDecks['math9'].includes(question) && attempts < 50);
  state.shuffledDecks['math9'].push(question);
  if (state.shuffledDecks['math9'].length >= 100) state.shuffledDecks['math9'] = [];

  // Wrong answers that look like real mistakes (forgot a carry, neighbour in the
  // times table...) so the right one can't be spotted just by its last digit.
  const c = math9CorrectAnswer;
  let candidates;
  if (op === '+' || op === '-') candidates = [c + 10, c - 10, c + 100, c - 100, c + 1, c - 1, c + 20, c - 20];
  else if (op === 'x') candidates = [c + num1, c - num1, c + num2, c - num2, c + 10, c - 10, c + 1, c - 1];
  else candidates = [c + 1, c - 1, c + 2, c - 2, num2, c + 3];
  candidates = candidates.filter(v => v > 0 && v !== c);
  let options = new Set([c]);
  while (options.size < 4 && candidates.length) {
    options.add(candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0]);
  }
  while (options.size < 4) options.add(c + options.size * 3);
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
      {"spoken":"Quel animal fait « wouf wouf » quand quelqu'un frappe à la porte ?","options":["🐶","🐱","🐮","🐑"],"answer":"🐶"},
      {"spoken":"Quel fruit rond et rouge pousse sur un pommier ?","options":["🍎","🍊","🍌","🍐"],"answer":"🍎"},
      {"spoken":"Qu'est-ce qui brille dans le ciel et donne de la chaleur pendant le jour ?","options":["☀️","🌙","⭐️","☁️"],"answer":"☀️"},
      {"spoken":"Quel animal miaule doucement le soir sur le divan ?","options":["🐱","🐭","🐰","🐹"],"answer":"🐱"},
      {"spoken":"Quel légume orange les lapins adorent-ils grignoter ?","options":["🥕","🥔","🌽","🥦"],"answer":"🥕"},
      {"spoken":"Quelle partie du corps utilise-t-on pour voir les couleurs d'un arc-en-ciel ?","options":["👀","👃","👂","👄"],"answer":"👀"},
      {"spoken":"Quel animal fait « meuh » dans le champ ?","options":["🐮","🐷","🐴","🐑"],"answer":"🐮"},
      {"spoken":"Quel insecte fabrique le miel dans une ruche ?","options":["🐝","🐜","🦋","🐞"],"answer":"🐝"},
      {"spoken":"Quel animal a de la graisse épaisse et des moustaches, et vit dans les eaux glacées de l'Arctique ?","options":["🦭","🐧","🐋","🦈"],"answer":"🦭"},
      {"spoken":"Que devient une chenille après sa métamorphose ?","options":["🦋","🐛","🐌","🐝"],"answer":"🦋"},
      {"spoken":"Quel petit fruit rouge a ses petites graines à l'extérieur ?","options":["🍓","🍎","🍒","🍇"],"answer":"🍓"},
      {"spoken":"Qu'est-ce qui tombe doucement du ciel en hiver et qui est tout blanc ?","options":["❄️","🌧️","☀️","🍂"],"answer":"❄️"},
      {"spoken":"Quel animal a un très long cou pour manger les feuilles en haut des arbres ?","options":["🦒","🐘","🦏","🦛"],"answer":"🦒"},
      {"spoken":"Quelle partie du corps utilise-t-on pour entendre une belle chanson ?","options":["👂","👀","👃","👄"],"answer":"👂"},
      {"spoken":"Quel animal fait « bêê » dans le pré ?","options":["🐑","🐐","🐮","🐶"],"answer":"🐑"},
      {"spoken":"Quel animal noir et blanc mange du bambou toute la journée ?","options":["🐼","🐨","🦝","🐻"],"answer":"🐼"},
      {"spoken":"Quel animal respire sous l'eau grâce à ses branchies ?","options":["🐟","🐦","🐕","🐇"],"answer":"🐟"},
      {"spoken":"Qu'est-ce qui tombe du ciel quand il y a de gros nuages gris ?","options":["🌧️","☀️","❄️","🌈"],"answer":"🌧️"},
      {"spoken":"Quel animal a des bosses sur le dos et vit dans le désert chaud ?","options":["🐫","🐘","🦏","🦛"],"answer":"🐫"},
      {"spoken":"Quelle partie du corps utilise-t-on pour sentir le parfum d'une fleur ?","options":["👃","👀","👂","👄"],"answer":"👃"},
      {"spoken":"Quel animal rugit très fort dans la savane ?","options":["🦁","🐯","🐆","🐘"],"answer":"🦁"},
      {"spoken":"Quel petit animal vit dans la terre et aide à faire pousser le jardin ?","options":["🪱","🐛","🐌","🐜"],"answer":"🪱"},
      {"spoken":"Quel fruit jaune et courbé les singes aiment-ils manger ?","options":["🍌","🍋","🍍","🥭"],"answer":"🍌"},
      {"spoken":"Quel animal siffle et n'a pas de pattes pour marcher ?","options":["🐍","🦎","🐊","🐛"],"answer":"🐍"},
      {"spoken":"Quelle fleur jaune tourne sa tête pour suivre le soleil ?","options":["🌻","🌹","🌷","🌼"],"answer":"🌻"},
      {"spoken":"Quel animal fait « coa coa » près de l'étang ?","options":["🐸","🐟","🦆","🐢"],"answer":"🐸"},
      {"spoken":"Que devient une graine quand on l'arrose et qu'elle reçoit du soleil ?","options":["🌱","🍂","🪨","🌰"],"answer":"🌱"},
      {"spoken":"Quel animal construit un nid dans les arbres pour ses petits ?","options":["🐦","🐿️","🐝","🦇"],"answer":"🐦"},
      {"spoken":"Que voit-on tomber des arbres quand vient l'automne ?","options":["🍂","🌸","❄️","🌾"],"answer":"🍂"},
      {"spoken":"Quel animal grimpe aux arbres et cache des noisettes pour l'hiver ?","options":["🐿️","🦔","🦝","🐇"],"answer":"🐿️"},
      {"spoken":"Quelle partie du corps utilise-t-on pour goûter un bon dessert sucré ?","options":["👅","👄","👃","👂"],"answer":"👅"},
      {"spoken":"Quel animal tisse une toile pour attraper son repas ?","options":["🕷️","🐝","🦋","🐞"],"answer":"🕷️"},
      {"spoken":"Quel animal dort la tête en bas dans une grotte pendant le jour ?","options":["🦇","🐦","🦉","🐿️"],"answer":"🦇"},
      {"spoken":"Quel objet contient un bébé poussin avant qu'il ne naisse ?","options":["🥚","🍎","🥔","🌰"],"answer":"🥚"},
      {"spoken":"Quel bébé animal sort d'un œuf enterré dans le sable de la plage ?","options":["🐢","🐠","🦀","🐬"],"answer":"🐢"},
      {"spoken":"Quelle maman transporte son bébé dans une poche sur son ventre ?","options":["🦘","🐻","🐘","🦒"],"answer":"🦘"},
      {"spoken":"Quel animal aime beaucoup manger des carottes dans son terrier ?","options":["🐰","🐿️","🐹","🐢"],"answer":"🐰"},
      {"spoken":"Quel animal australien dort beaucoup et mange des feuilles d'eucalyptus ?","options":["🐨","🐼","🦘","🦥"],"answer":"🐨"},
      {"spoken":"Qu'est-ce qui a un grand tronc, des branches et plein de feuilles ?","options":["🌳","🌵","🌴","🌿"],"answer":"🌳"},
      {"spoken":"Quel animal de la ferme donne du lait et mange de l'herbe dans le pré ?","options":["🐐","🐮","🐑","🐷"],"answer":"🐐"},
      {"spoken":"Quel gros animal brun attrape des poissons dans la rivière avec ses pattes ?","options":["🐻","🦊","🐺","🦡"],"answer":"🐻"},
      {"spoken":"Quel petit animal un oiseau aime-t-il picorer, caché dans la terre ?","options":["🐛","🐝","🦋","🐞"],"answer":"🐛"},
      {"spoken":"Quel animal utilise sa longue trompe pour boire de l'eau et se doucher ?","options":["🐘","🦏","🦛","🦒"],"answer":"🐘"},
      {"spoken":"Quel animal a des rayures noires et blanches sur tout le corps ?","options":["🦓","🐴","🐆","🐯"],"answer":"🦓"},
      {"spoken":"Quel petit animal porte sa coquille comme une maison sur son dos ?","options":["🐌","🐢","🦀","🐛"],"answer":"🐌"},
      {"spoken":"Quel petit animal se roule en boule et a plein de petits piquants ?","options":["🦔","🐿️","🐹","🦡"],"answer":"🦔"},
      {"spoken":"Quel oiseau ouvre ses grandes plumes colorées comme un éventail ?","options":["🦚","🦜","🦃","🦢"],"answer":"🦚"},
      {"spoken":"Quel animal peut changer de couleur pour se cacher dans les feuilles ?","options":["🦎","🐍","🐸","🦖"],"answer":"🦎"},
      {"spoken":"Quel animal marin a huit bras et peut changer de couleur pour se cacher ?","options":["🐙","🦑","🦀","🐡"],"answer":"🐙"},
      {"spoken":"Quel animal saute de branche en branche dans les arbres de la jungle ?","options":["🐒","🐿️","🦥","🦜"],"answer":"🐒"},
      {"spoken":"Quel est le seul animal à fourrure capable de voler dans le ciel ?","options":["🦇","🐿️","🦅","🐝"],"answer":"🦇"},
      {"spoken":"Quel animal très lent vit accroché aux branches et dort presque toute la journée ?","options":["🦥","🐒","🐿️","🦉"],"answer":"🦥"},
      {"spoken":"Quel est le plus gros animal qui vit dans l'océan ?","options":["🐳","🦈","🐬","🐙"],"answer":"🐳"},
      {"spoken":"Quel poisson de l'océan a énormément de dents pointues ?","options":["🦈","🐬","🐳","🐡"],"answer":"🦈"},
      {"spoken":"Quel animal marin marche de côté et a de grosses pinces ?","options":["🦀","🦞","🦐","🐙"],"answer":"🦀"},
      {"spoken":"Quel animal marin intelligent aime sauter hors de l'eau et jouer dans les vagues ?","options":["🐬","🐳","🦈","🐟"],"answer":"🐬"},
      {"spoken":"Quel oiseau ne vole pas, mais nage très bien dans l'eau glacée ?","options":["🐧","🦆","🦢","🦉"],"answer":"🐧"},
      {"spoken":"Quel animal rusé aime s'approcher du poulailler pour attraper une poule ?","options":["🦊","🐺","🐻","🦝"],"answer":"🦊"},
      {"spoken":"Quel oiseau chasse la nuit et peut tourner la tête presque à l'envers ?","options":["🦉","🦅","🦆","🐦"],"answer":"🦉"},
      {"spoken":"Quelle partie du corps utilise-t-on pour toucher et savoir si c'est doux ou piquant ?","options":["✋","👣","👂","👃"],"answer":"✋"},
      {"spoken":"Quelle partie du corps bat très fort dans la poitrine quand on court vite ?","options":["❤️","🧠","🦴","🫁"],"answer":"❤️"},
      {"spoken":"Avec quoi mâche-t-on les aliments dans la bouche avant de les avaler ?","options":["🦷","👅","👄","👃"],"answer":"🦷"},
      {"spoken":"Quelle partie du corps sert à penser, à apprendre et à rêver la nuit ?","options":["🧠","❤️","👀","👂"],"answer":"🧠"},
      {"spoken":"Pendant quelle saison fait-il très chaud et va-t-on souvent se baigner ?","options":["🏖️","❄️","🍂","🌸"],"answer":"🏖️"},
      {"spoken":"Pendant quelle saison la neige recouvre-t-elle les maisons et les arbres ?","options":["❄️","☀️","🌸","🍂"],"answer":"❄️"},
      {"spoken":"Pendant quelle saison ramasse-t-on les citrouilles dans le potager ?","options":["🎃","🌷","☀️","❄️"],"answer":"🎃"},
      {"spoken":"Pendant quelle saison les fleurs commencent-elles à pousser après l'hiver ?","options":["🌷","❄️","🍂","☀️"],"answer":"🌷"},
      {"spoken":"Que voit-on parfois dans le ciel après la pluie, avec plein de couleurs ?","options":["🌈","☀️","⛈️","☁️"],"answer":"🌈"},
      {"spoken":"Qu'est-ce qui fait bouger les feuilles et voler les cerfs-volants dans le ciel ?","options":["💨","☀️","🌧️","❄️"],"answer":"💨"},
      {"spoken":"Que devient un glaçon quand on le laisse au soleil bien longtemps ?","options":["💧","🧊","🔥","☁️"],"answer":"💧"},
      {"spoken":"Que voit-on sortir d'une bouilloire quand l'eau devient très chaude et bout ?","options":["💨","💧","🧊","☀️"],"answer":"💨"},
      {"spoken":"Quel objet coule tout de suite quand on le met dans l'eau du bain ?","options":["🪨","🛟","🎈","🪶"],"answer":"🪨"},
      {"spoken":"Qu'est-ce qui peut attirer des objets en métal comme par magie ?","options":["🧲","🪵","🍎","🎈"],"answer":"🧲"},
      {"spoken":"Qu'est-ce qui brille dans le ciel la nuit et change parfois de forme ?","options":["🌙","⭐️","☀️","☁️"],"answer":"🌙"},
      {"spoken":"Qu'est-ce qui scintille par milliers dans le ciel noir de la nuit ?","options":["⭐️","🌙","☀️","☁️"],"answer":"⭐️"},
      {"spoken":"Sur quelle planète bleue et verte habitons-nous tous ?","options":["🌍","🌕","☀️","🪐"],"answer":"🌍"},
      {"spoken":"Qu'est-ce qui transporte les astronautes très loin dans l'espace ?","options":["🚀","🛸","✈️","🎈"],"answer":"🚀"},
      {"spoken":"Quelle planète a de grands anneaux tout autour d'elle ?","options":["🪐","🌍","🌙","☀️"],"answer":"🪐"},
      {"spoken":"Quel petit insecte noir peut porter des objets plus lourds que lui ?","options":["🐜","🐝","🐞","🦗"],"answer":"🐜"},
      {"spoken":"Quel petit insecte rouge a des points noirs sur son dos ?","options":["🐞","🐜","🦋","🐝"],"answer":"🐞"},
      {"spoken":"Quel bel insecte coloré vole de fleur en fleur pour butiner ?","options":["🦋","🐝","🐞","🦗"],"answer":"🦋"},
      {"spoken":"Quel insecte vert saute très haut dans les hautes herbes ?","options":["🦗","🐜","🐞","🦋"],"answer":"🦗"},
      {"spoken":"Quel petit insecte vole en faisant « bzzz » autour de la nourriture ?","options":["🪰","🐝","🦗","🐞"],"answer":"🪰"},
      {"spoken":"Quel animal domestique galope vite et a une longue crinière ?","options":["🐴","🦓","🦌","🐮"],"answer":"🐴"},
      {"spoken":"Quel animal à grands bois vit dans la forêt ?","options":["🦌","🐴","🐗","🦬"],"answer":"🦌"},
      {"spoken":"Quel gros animal gris a une corne sur le nez et une peau très épaisse ?","options":["🦏","🐘","🦛","🐊"],"answer":"🦏"},
      {"spoken":"Quel gros animal vit dans les rivières d'Afrique et a une immense bouche ?","options":["🦛","🐊","🐘","🦏"],"answer":"🦛"},
      {"spoken":"Quel reptile vert a de longues dents et vit dans l'eau chaude des rivières ?","options":["🐊","🐍","🦎","🐢"],"answer":"🐊"},
      {"spoken":"Quel oiseau tropical a un très gros bec coloré ?","options":["🦜","🦚","🦆","🦢"],"answer":"🦜"},
      {"spoken":"Quel animal construit des barrages en bois sur les rivières avec ses grandes dents ?","options":["🦫","🦦","🦡","🐿️"],"answer":"🦫"},
      {"spoken":"Quel animal joueur flotte sur le dos et casse des coquillages avec une pierre ?","options":["🦦","🦫","🐬","🐧"],"answer":"🦦"},
      {"spoken":"Quel oiseau rose se tient souvent debout sur une seule patte ?","options":["🦩","🦢","🦆","🕊️"],"answer":"🦩"},
      {"spoken":"Quel oiseau blanc symbolise la paix et roucoule doucement ?","options":["🕊️","🦢","🦩","🦆"],"answer":"🕊️"},
      {"spoken":"Quel petit animal gris vit dans les maisons, aime le fromage et a une longue queue ?","options":["🐭","🐹","🐿️","🐰"],"answer":"🐭"},
      {"spoken":"Quel légume vert et long pousse dans le potager et se mange souvent en salade ?","options":["🥒","🥕","🌽","🍆"],"answer":"🥒"},
      {"spoken":"Quel fruit rouge et rond met-on souvent dans la sauce à spaghetti ?","options":["🍅","🍎","🍒","🌶️"],"answer":"🍅"},
      {"spoken":"Quel légume rond et blanc peut nous faire pleurer quand on le coupe en petits morceaux ?","options":["🧅","🥔","🧄","🥕"],"answer":"🧅"},
      {"spoken":"Quel petit fruit à coque les écureuils cachent-ils dans le sol pour l'hiver ?","options":["🌰","🍄","🍂","🌱"],"answer":"🌰"},
      {"spoken":"Quel petit champignon rouge à points blancs voit-on souvent dans les contes pour enfants ?","options":["🍄","🌰","🍂","🌱"],"answer":"🍄"},
      {"spoken":"Quel gros fruit vert rayé est plein d'eau et se mange bien froid en été ?","options":["🍉","🍈","🍏","🍐"],"answer":"🍉"}
    ],
    geography: [
      {"spoken":"Où fait-il très froid, avec beaucoup de neige et de glace ?","options":["🧊","🌵","🌴","☀️"],"answer":"🧊"},
      {"spoken":"Où fait-il très chaud, avec du sable qui s'étend à perte de vue ?","options":["🏜️","🧊","🌲","🌊"],"answer":"🏜️"},
      {"spoken":"Qu'est-ce qu'on voit dans le ciel après la pluie, avec plein de couleurs ?","options":["🌈","☁️","⚡","🌙"],"answer":"🌈"},
      {"spoken":"Sur quoi navigue-t-on pour traverser un grand océan ?","options":["🚢","🚂","🚜","🚁"],"answer":"🚢"},
      {"spoken":"Quel animal vit sur la banquise et adore plonger dans l'eau glacée ?","options":["🐧","🦁","🐘","🐫"],"answer":"🐧"},
      {"spoken":"Où pousse le cactus, dans un endroit très sec ?","options":["🏜️","🌲","🏖️","🏔️"],"answer":"🏜️"},
      {"spoken":"Quelle petite maison en tissu, avec une forme pointue, sert à camper dehors ?","options":["⛺","🏠","🏰","🏙️"],"answer":"⛺"},
      {"spoken":"Où grimpe-t-on tout en haut, jusqu'à un sommet couvert de neige ?","options":["🏔️","🏖️","🏜️","🌊"],"answer":"🏔️"},
      {"spoken":"Qu'est-ce qui peut cracher de la fumée et de la roche brûlante ?","options":["🌋","🏔️","🗻","⛰️"],"answer":"🌋"},
      {"spoken":"Où va-t-on pour se baigner dans la mer et faire des châteaux de sable ?","options":["🏖️","🏜️","🏔️","🌲"],"answer":"🏖️"},
      {"spoken":"Quel animal a une bosse sur le dos et marche facilement dans le désert ?","options":["🐫","🐧","🦘","🐢"],"answer":"🐫"},
      {"spoken":"Quel animal saute très haut avec ses grandes pattes arrière, en Australie ?","options":["🦘","🐘","🦁","🐬"],"answer":"🦘"},
      {"spoken":"Sur quoi glisse-t-on dans la neige, tiré par des chiens ?","options":["🛷","🚤","⛵","🚂"],"answer":"🛷"},
      {"spoken":"Quel petit bateau avance doucement grâce à une rame, sur une rivière calme ?","options":["🛶","🚢","🚁","✈️"],"answer":"🛶"},
      {"spoken":"Où trouve-t-on plein de grands arbres serrés les uns contre les autres ?","options":["🌲","🏜️","🏖️","🌊"],"answer":"🌲"},
      {"spoken":"Quel gros animal gris a une longue trompe et vit dans la savane ?","options":["🐘","🦩","🐢","🦀"],"answer":"🐘"},
      {"spoken":"Qu'utilise-t-on pour voler très haut et traverser les pays rapidement ?","options":["✈️","🚂","🚤","🛶"],"answer":"✈️"},
      {"spoken":"Où l'eau est-elle salée, immense, avec de grandes vagues ?","options":["🌊","🏞️","🌾","🏔️"],"answer":"🌊"},
      {"spoken":"Quel oiseau rose se tient souvent sur une seule patte dans l'eau ?","options":["🦩","🐧","🦅","🦆"],"answer":"🦩"},
      {"spoken":"Sur quoi roule-t-on, sur de longs rails, pour traverser la campagne ?","options":["🚂","🚢","✈️","🚁"],"answer":"🚂"},
      {"spoken":"Quelle montagne pointue et enneigée est très célèbre au Japon ?","options":["🗻","🏖️","🌊","🌴"],"answer":"🗻"},
      {"spoken":"Que trouve-t-on caché sous l'eau, tout coloré, avec des nageoires ?","options":["🐠","🌵","🏔️","⛺"],"answer":"🐠"},
      {"spoken":"Quel énorme animal marin lance de l'eau par un trou sur sa tête ?","options":["🐋","🐬","🐢","🦀"],"answer":"🐋"},
      {"spoken":"Quel animal marin souriant aime sauter hors de l'eau pour jouer ?","options":["🐬","🐋","🐙","🐠"],"answer":"🐬"},
      {"spoken":"Quel animal a une carapace dure et se déplace très lentement sur la plage ?","options":["🐢","🦀","🐙","🦩"],"answer":"🐢"},
      {"spoken":"Quel petit animal marche de côté et se cache dans le sable ?","options":["🦀","🐢","🐬","🐠"],"answer":"🦀"},
      {"spoken":"Quel animal a huit bras et se cache entre les roches sous la mer ?","options":["🐙","🐋","🦀","🐢"],"answer":"🐙"},
      {"spoken":"Où fait-il si chaud et sec qu'il faut boire beaucoup d'eau ?","options":["🏜️","🧊","🌊","🌲"],"answer":"🏜️"},
      {"spoken":"Quel fruit sucré pousse tout en haut des palmiers ?","options":["🥥","🌵","🍄","🌰"],"answer":"🥥"},
      {"spoken":"Quel fruit piquant à l'extérieur pousse dans les pays très chauds ?","options":["🍍","🥥","🍎","🍇"],"answer":"🍍"},
      {"spoken":"Qu'est-ce qui gronde fort dans le ciel pendant un orage ?","options":["⛈️","🌈","☀️","🌫️"],"answer":"⛈️"},
      {"spoken":"Qu'est-ce qui tombe d'un gros nuage gris et nous mouille ?","options":["🌧️","☀️","🌈","❄️"],"answer":"🌧️"},
      {"spoken":"Qu'est-ce qui tombe doucement du ciel l'hiver et rend tout blanc ?","options":["❄️","🌧️","☀️","🌫️"],"answer":"❄️"},
      {"spoken":"Qu'est-ce qui brille très fort dans le ciel pendant le jour ?","options":["☀️","🌙","⭐","🌈"],"answer":"☀️"},
      {"spoken":"Qu'est-ce qui rend difficile de voir loin, comme un nuage bas et épais ?","options":["🌫️","🌈","☀️","❄️"],"answer":"🌫️"},
      {"spoken":"Qu'est-ce qui souffle fort et fait voler les cerfs-volants ?","options":["💨","🌧️","❄️","☀️"],"answer":"💨"},
      {"spoken":"Que voit-on dans le ciel la nuit, tout rond et lumineux ?","options":["🌙","☀️","🌈","⭐"],"answer":"🌙"},
      {"spoken":"Que voit-on scintiller dans le ciel noir, la nuit ?","options":["⭐","🌙","☀️","🌧️"],"answer":"⭐"},
      {"spoken":"Quel ciel a un peu de soleil et un petit nuage en même temps ?","options":["⛅","☀️","⛈️","🌫️"],"answer":"⛅"},
      {"spoken":"Où les lacs et les rivières gèlent-ils complètement pendant l'hiver ?","options":["🧊","🌊","🏖️","🏜️"],"answer":"🧊"},
      {"spoken":"Où poussent de longues rangées de blé doré, à la campagne ?","options":["🌾","🌲","🏜️","🌊"],"answer":"🌾"},
      {"spoken":"Quel véhicule aide le fermier à travailler dans ses champs ?","options":["🚜","🚂","✈️","🚢"],"answer":"🚜"},
      {"spoken":"Où voit-on beaucoup de grands édifices allumés, le soir ?","options":["🏙️","🌾","🏞️","🏖️"],"answer":"🏙️"},
      {"spoken":"Où trouve-t-on de grandes maisons entourées de champs et d'animaux de ferme ?","options":["🏡","🏙️","🏝️","🏜️"],"answer":"🏡"},
      {"spoken":"Où plusieurs petites maisons sont-elles collées ensemble, dans un village ?","options":["🏘️","🏔️","🌊","🌵"],"answer":"🏘️"},
      {"spoken":"Quel grand parc a des montagnes, des arbres et de l'eau à explorer ?","options":["🏞️","🏙️","🏖️","🏜️"],"answer":"🏞️"},
      {"spoken":"Où dort-on bien au chaud, à l'intérieur d'une vraie maison avec un toit ?","options":["🏠","⛺","🏰","🏙️"],"answer":"🏠"},
      {"spoken":"Quel grand bâtiment avec des tours est fait pour un roi et une reine ?","options":["🏰","🏠","⛺","🗽"],"answer":"🏰"},
      {"spoken":"Quelle grande statue verte tient une torche dans sa main, aux États-Unis ?","options":["🗽","🏰","⛪","🎡"],"answer":"🗽"},
      {"spoken":"Quelle grande roue tourne lentement dans un parc d'attractions ?","options":["🎡","🏰","🗽","⛪"],"answer":"🎡"},
      {"spoken":"Quel pont relie deux côtés d'une rivière pour qu'on puisse traverser ?","options":["🌉","🏰","🏙️","🌾"],"answer":"🌉"},
      {"spoken":"Quel roi de la savane a une grosse crinière tout autour de la tête ?","options":["🦁","🐘","🐫","🦘"],"answer":"🦁"},
      {"spoken":"Quelle île est entourée d'eau de tous les côtés ?","options":["🏝️","🏔️","🌾","🏙️"],"answer":"🏝️"},
      {"spoken":"Où l'herbe est verte et douce, avec des vaches qui broutent tranquillement ?","options":["🌾","🏜️","🏖️","🏔️"],"answer":"🌾"},
      {"spoken":"Quel bateau immense transporte des centaines de personnes sur la mer ?","options":["🚢","⛵","🛶","🚤"],"answer":"🚢"},
      {"spoken":"Quel petit bateau avance grâce au vent qui gonfle sa voile ?","options":["⛵","🚢","🛶","🚤"],"answer":"⛵"},
      {"spoken":"Quel bateau très rapide fait de grosses vagues derrière lui ?","options":["🚤","⛵","🛶","🚢"],"answer":"🚤"},
      {"spoken":"Quel gros bateau transporte des autos et des passagers d'une rive à l'autre ?","options":["⛴️","🚢","⛵","🛶"],"answer":"⛴️"},
      {"spoken":"Quel appareil vole grâce à de grandes pales qui tournent au-dessus de lui ?","options":["🚁","✈️","🎡","🚂"],"answer":"🚁"},
      {"spoken":"Où les singes se balancent-ils d'une branche à l'autre, dans les arbres ?","options":["🐒","🐧","🐫","🦘"],"answer":"🐒"},
      {"spoken":"Quel grand animal brun et poilu vit dans la forêt et cherche du miel ?","options":["🐻","🦌","🦊","🐿️"],"answer":"🐻"},
      {"spoken":"Quel animal orange à rayures noires se cache dans la jungle ?","options":["🐯","🦁","🦒","🐘"],"answer":"🐯"},
      {"spoken":"Quel animal a un très long cou pour manger les feuilles des grands arbres ?","options":["🦒","🐘","🦁","🦓"],"answer":"🦒"},
      {"spoken":"Quel animal noir et blanc à rayures court vite dans la savane ?","options":["🦓","🦒","🦁","🐘"],"answer":"🦓"},
      {"spoken":"Quel gros animal noir et blanc mange surtout des tiges de bambou ?","options":["🐼","🐻","🐯","🦊"],"answer":"🐼"},
      {"spoken":"Où la terre reste-t-elle blanche et froide presque toute l'année, sans arbres ?","options":["❄️","🌲","🌾","🏜️"],"answer":"❄️"},
      {"spoken":"Où la forêt est-elle si chaude et humide qu'il pleut presque chaque jour ?","options":["🌴","🌵","🏜️","🧊"],"answer":"🌴"},
      {"spoken":"Quel énorme bloc de glace flotte doucement sur l'océan froid ?","options":["🧊","🌊","☀️","🌴"],"answer":"🧊"},
      {"spoken":"Quel animal rusé, orange avec une queue touffue, vit dans la forêt ?","options":["🦊","🐺","🐻","🦌"],"answer":"🦊"},
      {"spoken":"Quel animal vit en groupe dans la forêt et hurle parfois la nuit ?","options":["🐺","🦊","🐻","🦌"],"answer":"🐺"},
      {"spoken":"Quel animal a de grands bois sur la tête et vit dans les forêts froides ?","options":["🦌","🐻","🐺","🦊"],"answer":"🦌"},
      {"spoken":"Quel petit animal à la queue en panache grimpe vite dans les arbres ?","options":["🐿️","🦊","🐻","🦌"],"answer":"🐿️"},
      {"spoken":"Quel animal pique avec sa queue recourbée et vit dans le désert chaud ?","options":["🦂","🐍","🐫","🦎"],"answer":"🦂"},
      {"spoken":"Quel animal glisse sur le ventre, sans pattes, dans le sable chaud ?","options":["🐍","🦂","🦎","🐫"],"answer":"🐍"},
      {"spoken":"Quel petit animal peut changer de couleur et aime les endroits chauds ?","options":["🦎","🐍","🦂","🐢"],"answer":"🦎"},
      {"spoken":"Où voit-on des vagues immenses et on ne voit la terre nulle part autour ?","options":["🌊","🏞️","🏔️","🌾"],"answer":"🌊"},
      {"spoken":"Quelle petite colline pointue est plus basse qu'une vraie montagne ?","options":["⛰️","🏔️","🌋","🗻"],"answer":"⛰️"},
      {"spoken":"Où la neige recouvre les toits des maisons et les branches des arbres ?","options":["❄️","☀️","🏖️","🌴"],"answer":"❄️"},
      {"spoken":"Où voit-on de la neige même en été, tout en haut d'une très haute montagne ?","options":["🏔️","🏖️","🏜️","🌴"],"answer":"🏔️"},
      {"spoken":"Que peut-on construire dehors avec de la neige, avec un chapeau et un nez de carotte ?","options":["⛄","🧊","❄️","☀️"],"answer":"⛄"},
      {"spoken":"Quel animal aux longues dents vit dans les marécages chauds et humides ?","options":["🐊","🏜️","🏔️","🧊"],"answer":"🐊"},
      {"spoken":"Quel oiseau majestueux avec de grandes ailes plane au-dessus des montagnes ?","options":["🦅","🐧","🦩","🦆"],"answer":"🦅"},
      {"spoken":"Quelle porte rouge en bois voit-on souvent à l'entrée des jardins, au Japon ?","options":["⛩️","🏰","🗽","🎡"],"answer":"⛩️"},
      {"spoken":"Quelle tour rouge et blanche, en forme de grand X, est célèbre à Tokyo ?","options":["🗼","🏰","🗽","🎡"],"answer":"🗼"},
      {"spoken":"Quel animal blanc vit sur la glace tout au nord et sait très bien nager ?","options":["🐻‍❄️","🦁","🐘","🦒"],"answer":"🐻‍❄️"},
      {"spoken":"Où le sol est-il plat et couvert d'herbe à perte de vue, sans montagnes ?","options":["🌾","🏔️","🏜️","🌊"],"answer":"🌾"},
      {"spoken":"Quel énorme bloc de glace bleue fond tout doucement, en haute montagne ?","options":["🧊","☀️","🌧️","🌫️"],"answer":"🧊"},
      {"spoken":"Sur un globe, qu'est-ce qui est bleu et couvre la plus grande partie de la Terre ?","options":["🌊","🏔️","🏜️","🌲"],"answer":"🌊"},
      {"spoken":"Quel animal à grandes dents et grosse queue plate construit des barrages sur les rivières ?","options":["🦫","🐻","🦊","🐿️"],"answer":"🦫"},
      {"spoken":"Quel animal à cornes grimpe facilement sur les rochers en haute montagne ?","options":["🐐","🐑","🦌","🐻"],"answer":"🐐"},
      {"spoken":"Quel animal laineux et blanc broute dans les prés verts à la campagne ?","options":["🐑","🐐","🐄","🦌"],"answer":"🐑"},
      {"spoken":"Quel gros animal à taches noires et blanches donne du lait, dans les champs ?","options":["🐄","🐑","🐐","🦌"],"answer":"🐄"},
      {"spoken":"Quel bel oiseau bleu et vert fait la roue avec ses plumes pour se montrer ?","options":["🦚","🦩","🦜","🦢"],"answer":"🦚"},
      {"spoken":"Quel oiseau très coloré peut répéter des mots, dans la forêt tropicale ?","options":["🦜","🦚","🦢","🦩"],"answer":"🦜"},
      {"spoken":"Qu'est-ce qu'on déplie pour trouver son chemin, avec des dessins de routes et de rivières ?","options":["🗺️","🧭","🌍","📍"],"answer":"🗺️"},
      {"spoken":"Quel petit objet a une flèche qui montre toujours le nord, pour ne pas se perdre ?","options":["🧭","🗺️","🌍","📍"],"answer":"🧭"},
      {"spoken":"Quelle petite maison ronde, faite de terre et de paille, voit-on dans certains villages ?","options":["🛖","🏠","⛺","🏰"],"answer":"🛖"},
      {"spoken":"Quel bel oiseau blanc glisse doucement sur l'eau calme d'un étang ?","options":["🦢","🦆","🦩","🐧"],"answer":"🦢"},
      {"spoken":"Quel petit oiseau jaune nage derrière sa maman sur la mare ?","options":["🦆","🦢","🦩","🐧"],"answer":"🦆"},
      {"spoken":"Quelle grande boule bleue et verte représente notre planète, avec ses continents et ses océans ?","options":["🌍","☀️","🌙","⭐"],"answer":"🌍"}
    ],
    history: [
      {"spoken":"Trouve le dinosaure avec de grandes dents pointues.","options":["🦖","🐶","🚗","🎈"],"answer":"🦖"},
      {"spoken":"Montre-moi le dinosaure au très long cou.","options":["🦕","🐱","🍕","🏠"],"answer":"🦕"},
      {"spoken":"Où est l'œuf d'où sortira un bébé dinosaure?","options":["🥚","🍌","⚽","🎁"],"answer":"🥚"},
      {"spoken":"Quel objet les savants trouvent-ils pour étudier les dinosaures?","options":["🦴","🧸","🍪","🌈"],"answer":"🦴"},
      {"spoken":"Quel petit animal d'aujourd'hui ressemble un peu à un dinosaure?","options":["🦎","🐷","🚲","🎨"],"answer":"🦎"},
      {"spoken":"Une grosse pierre tombée du ciel a changé la vie des dinosaures. Trouve-la.","options":["☄️","🧩","🥕","🛁"],"answer":"☄️"},
      {"spoken":"Trouve la pierre où on peut voir un fossile caché.","options":["🪨","🍉","🎂","🚀"],"answer":"🪨"},
      {"spoken":"Quel outil aide à chercher les petits fossiles cachés?","options":["🔍","🧦","🐸","🍕"],"answer":"🔍"},
      {"spoken":"Trouve ce que les hommes préhistoriques ont découvert pour se réchauffer.","options":["🔥","🍦","🎈","📱"],"answer":"🔥"},
      {"spoken":"Quel grand animal poilu avec de longues défenses vivait il y a très longtemps?","options":["🦣","🐷","🚲","🎨"],"answer":"🦣"},
      {"spoken":"Avec quoi les hommes préhistoriques fabriquaient-ils leurs outils?","options":["🪨","🧸","🍪","🌈"],"answer":"🪨"},
      {"spoken":"Quel bois brûle-t-on pour faire un feu?","options":["🪵","🎁","⚽","🍌"],"answer":"🪵"},
      {"spoken":"Trouve l'arme que les chasseurs préhistoriques utilisaient pour chasser.","options":["🏹","🧩","🥕","🛁"],"answer":"🏹"},
      {"spoken":"Sur les murs des grottes, les hommes préhistoriques dessinaient des animaux. Trouve l'animal qu'ils dessinaient souvent.","options":["🐂","🚀","🍕","🎈"],"answer":"🐂"},
      {"spoken":"Quel animal les hommes préhistoriques attrapaient-ils dans les rivières pour manger?","options":["🐟","🧦","🎨","🚗"],"answer":"🐟"},
      {"spoken":"Quel outil en pierre taillée servait à couper, il y a très longtemps?","options":["🔪","🎈","🍦","🏠"],"answer":"🔪"},
      {"spoken":"Quel outil les hommes préhistoriques utilisaient-ils pour frapper et façonner la pierre?","options":["🔨","🎁","🍌","⚽"],"answer":"🔨"},
      {"spoken":"En Égypte ancienne, quel animal du désert transportait les gens et les marchandises?","options":["🐪","🐶","🚗","🎈"],"answer":"🐪"},
      {"spoken":"Quel animal était très respecté par les Égyptiens de l'Antiquité?","options":["🐱","🐷","🍕","🎈"],"answer":"🐱"},
      {"spoken":"Les pharaons portaient un objet doré sur la tête. Trouve-le.","options":["👑","🧸","🍪","🌈"],"answer":"👑"},
      {"spoken":"Dans quel grand fleuve d'Égypte les bateaux naviguaient-ils, il y a très longtemps?","options":["🌊","🧦","🐸","🍕"],"answer":"🌊"},
      {"spoken":"Les Égyptiens de l'Antiquité écrivaient sur un long papier enroulé. Trouve-le.","options":["📜","🎈","⚽","🍌"],"answer":"📜"},
      {"spoken":"Quel bateau les Égyptiens utilisaient-ils pour voguer sur l'eau?","options":["⛵","🚀","🎨","🧩"],"answer":"⛵"},
      {"spoken":"Trouve le pot en terre cuite que fabriquaient les gens de l'Antiquité.","options":["🏺","🥕","🛁","🎂"],"answer":"🏺"},
      {"spoken":"Quel grand bâtiment ancien avec des colonnes peut-on visiter en Égypte ou en Grèce?","options":["🏛️","🧦","🐟","🚲"],"answer":"🏛️"},
      {"spoken":"Trouve le château où habitaient les rois et les reines.","options":["🏰","🏠","🚗","🎈"],"answer":"🏰"},
      {"spoken":"Quel objet brillant les rois portaient-ils sur la tête?","options":["👑","🧸","🍦","⚽"],"answer":"👑"},
      {"spoken":"Avec quoi les chevaliers se protégeaient-ils pendant les tournois?","options":["🛡️","🍌","🎁","🌈"],"answer":"🛡️"},
      {"spoken":"Trouve l'épée du chevalier.","options":["⚔️","🧦","🐸","🍕"],"answer":"⚔️"},
      {"spoken":"Sur quel animal les chevaliers montaient-ils pour se déplacer?","options":["🐎","🐷","🚲","🎨"],"answer":"🐎"},
      {"spoken":"Trouve la princesse du château.","options":["👸","🐶","🚀","🧩"],"answer":"👸"},
      {"spoken":"Trouve le prince du royaume.","options":["🤴","🥕","🛁","🎂"],"answer":"🤴"},
      {"spoken":"Quel animal féroce, qui crache du feu, apparaissait dans les histoires de chevaliers?","options":["🐉","🐟","🧸","🍪"],"answer":"🐉"},
      {"spoken":"Quel instrument sonnait pour annoncer l'arrivée du roi?","options":["📯","🧦","🐸","🎈"],"answer":"📯"},
      {"spoken":"Trouve le drapeau qui flottait tout en haut de la tour du château.","options":["🚩","🍕","🎈","🐶"],"answer":"🚩"},
      {"spoken":"Trouve l'arc que certains soldats du royaume utilisaient.","options":["🏹","🚀","🧩","🍦"],"answer":"🏹"},
      {"spoken":"Quel oiseau blanc portait parfois les messages du roi au loin?","options":["🕊️","🐷","🍕","🎈"],"answer":"🕊️"},
      {"spoken":"Trouve la tente colorée où se reposaient les chevaliers pendant les fêtes.","options":["⛺","🧸","🚲","🎨"],"answer":"⛺"},
      {"spoken":"Quel instrument de musique brillant annonçait le début du tournoi?","options":["🎺","🥕","🛁","🎂"],"answer":"🎺"},
      {"spoken":"Sur quel meuble le roi s'assoyait-il pour recevoir ses invités?","options":["🪑","🍌","⚽","🎈"],"answer":"🪑"},
      {"spoken":"Trouve le bateau des pirates qui navigue sur la mer.","options":["🚢","🚗","🎈","🏠"],"answer":"🚢"},
      {"spoken":"Quel outil les pirates utilisaient-ils pour trouver leur chemin sur l'eau?","options":["🧭","🐱","🍕","🎁"],"answer":"🧭"},
      {"spoken":"Trouve la carte qui montre où se cache le trésor.","options":["🗺️","🧸","🍪","🌈"],"answer":"🗺️"},
      {"spoken":"Quel oiseau coloré restait souvent sur l'épaule des pirates?","options":["🦜","🧦","🐸","🚲"],"answer":"🦜"},
      {"spoken":"Trouve le sac rempli de pièces d'or des pirates.","options":["💰","🍌","⚽","🎈"],"answer":"💰"},
      {"spoken":"Quelle pierre précieuse et brillante les pirates cherchaient-ils dans leur trésor?","options":["💎","🐷","🚀","🎨"],"answer":"💎"},
      {"spoken":"Avec quel objet les pirates regardaient-ils au loin sur la mer?","options":["🔭","🥕","🛁","🎂"],"answer":"🔭"},
      {"spoken":"Trouve l'île où les pirates enterraient parfois leur trésor.","options":["🏝️","🧩","🍦","🧸"],"answer":"🏝️"},
      {"spoken":"Quel objet en fer les bateaux jettent-ils à l'eau pour s'arrêter?","options":["⚓","🐟","🎈","🍕"],"answer":"⚓"},
      {"spoken":"Trouve le drapeau qui flottait en haut du bateau des pirates.","options":["🚩","🐶","🍪","🌈"],"answer":"🚩"},
      {"spoken":"Quel objet indique toujours le nord aux explorateurs?","options":["🧭","🍕","🎈","🐶"],"answer":"🧭"},
      {"spoken":"Trouve le bateau à voile des grands explorateurs d'autrefois.","options":["⛵","🧸","🍪","🌈"],"answer":"⛵"},
      {"spoken":"Quel objet rond montre à quoi ressemble toute la Terre?","options":["🌍","🧦","🐸","🚲"],"answer":"🌍"},
      {"spoken":"Quelle étoile brillante aidait les marins à se diriger la nuit?","options":["⭐","🥕","🛁","🎂"],"answer":"⭐"},
      {"spoken":"Trouve le grand bateau à voiles qui traversait l'océan il y a longtemps.","options":["🚢","🍌","⚽","🎈"],"answer":"🚢"},
      {"spoken":"Quel astre rond dans le ciel aidait aussi les marins pendant la nuit?","options":["🌙","🐷","🚀","🎨"],"answer":"🌙"},
      {"spoken":"Quel animal marin les explorateurs pouvaient croiser pendant leur long voyage?","options":["🐬","🧩","🍦","🧸"],"answer":"🐬"},
      {"spoken":"Trouve le drapeau que les explorateurs plantaient sur les nouvelles terres découvertes.","options":["🚩","🐟","🎈","🍕"],"answer":"🚩"},
      {"spoken":"Avant l'ampoule électrique, comment les gens s'éclairaient-ils le soir?","options":["🕯️","🚗","🍕","🎈"],"answer":"🕯️"},
      {"spoken":"Trouve la lumière électrique que nous utilisons aujourd'hui.","options":["💡","🐱","🎁","🌈"],"answer":"💡"},
      {"spoken":"Avant le crayon, avec quelle plume les gens écrivaient-ils?","options":["🪶","🧸","🍪","🚲"],"answer":"🪶"},
      {"spoken":"Trouve le crayon qu'on utilise aujourd'hui pour écrire.","options":["✏️","🧦","🐸","🍕"],"answer":"✏️"},
      {"spoken":"Avant le téléphone, les gens envoyaient de longues lettres enroulées. Trouve le vieux message.","options":["📜","🥕","🛁","🎂"],"answer":"📜"},
      {"spoken":"Trouve le téléphone que nous utilisons aujourd'hui pour parler à quelqu'un de loin.","options":["📱","🎈","⚽","🍌"],"answer":"📱"},
      {"spoken":"Avant la voiture, quel animal transportait les gens d'un village à l'autre?","options":["🐴","🧩","🍦","🧸"],"answer":"🐴"},
      {"spoken":"Trouve la voiture que nous utilisons aujourd'hui pour nous déplacer.","options":["🚗","🐟","🎈","🍕"],"answer":"🚗"},
      {"spoken":"Avant les cartes de paiement, les gens gardaient des pièces d'or dans un petit sac. Trouve les pièces.","options":["🪙","🐷","🚀","🎨"],"answer":"🪙"},
      {"spoken":"Trouve la carte qu'on utilise aujourd'hui pour payer, au lieu de pièces.","options":["💳","🥕","🛁","🎂"],"answer":"💳"},
      {"spoken":"Avant l'horloge, comment mesurait-on le temps qui passe avec du sable?","options":["⏳","🧦","🐸","🚲"],"answer":"⏳"},
      {"spoken":"Trouve la montre qu'on porte au poignet aujourd'hui pour voir l'heure.","options":["⌚","🎈","⚽","🍌"],"answer":"⌚"},
      {"spoken":"Avant le train rapide d'aujourd'hui, un train à vapeur roulait lentement. Trouve-le.","options":["🚂","🐱","🍕","🎁"],"answer":"🚂"},
      {"spoken":"Trouve le train très rapide qu'on utilise aujourd'hui.","options":["🚄","🧸","🍪","🌈"],"answer":"🚄"},
      {"spoken":"Avant les grands bateaux à moteur, les gens voyageaient sur l'eau dans une petite embarcation en bois. Trouve-la.","options":["🛶","🥕","🛁","🎂"],"answer":"🛶"},
      {"spoken":"Trouve le bateau rapide à moteur qu'on utilise aujourd'hui.","options":["🚤","🐟","🎈","🍕"],"answer":"🚤"},
      {"spoken":"Aujourd'hui, on utilise cet appareil électronique pour écrire et chercher des informations. Trouve-le.","options":["💻","🐷","🚀","🎨"],"answer":"💻"},
      {"spoken":"Trouve l'enveloppe qu'on utilise aujourd'hui pour envoyer une lettre par la poste.","options":["✉️","🧦","🐸","🚲"],"answer":"✉️"},
      {"spoken":"Avant la lampe électrique, une petite lampe à huile éclairait les maisons. Trouve-la.","options":["🪔","🎈","⚽","🍌"],"answer":"🪔"},
      {"spoken":"Il y a longtemps, on tapait sur cet instrument pour envoyer des signaux au loin. Trouve-le.","options":["🥁","🥕","🛁","🎂"],"answer":"🥁"},
      {"spoken":"Trouve le bateau pointu des Vikings, qui naviguait sur les mers froides.","options":["🚢","🍌","⚽","🎈"],"answer":"🚢"},
      {"spoken":"Avec quelle hache les Vikings coupaient-ils le bois?","options":["🪓","🧸","🍪","🌈"],"answer":"🪓"},
      {"spoken":"Trouve le bouclier rond que les Vikings utilisaient pour se protéger.","options":["🛡️","🧦","🐸","🚲"],"answer":"🛡️"},
      {"spoken":"Les Vikings vivaient dans des pays très froids avec beaucoup de neige. Trouve la neige.","options":["❄️","🥕","🛁","🎂"],"answer":"❄️"},
      {"spoken":"Quel grand poisson les Vikings pêchaient-ils dans la mer froide?","options":["🐟","🐱","🎁","🚲"],"answer":"🐟"},
      {"spoken":"Où les Romains de l'Antiquité se réunissaient-ils, dans un grand bâtiment avec des colonnes?","options":["🏛️","🍕","🎈","🐶"],"answer":"🏛️"},
      {"spoken":"En Grèce antique, quelle médaille dorée gagnaient les champions des jeux Olympiques?","options":["🥇","🧸","🍪","🌈"],"answer":"🥇"},
      {"spoken":"Trouve le petit fruit qu'on cultivait beaucoup en Grèce antique, pour faire de l'huile.","options":["🫒","🧦","🐸","🚲"],"answer":"🫒"},
      {"spoken":"Quel grand pot en terre cuite servait à transporter de l'huile ou du vin dans l'Antiquité?","options":["🏺","🥕","🛁","🎂"],"answer":"🏺"},
      {"spoken":"Trouve le fruit en grappe que les Romains aimaient beaucoup manger.","options":["🍇","🐟","🎈","🍕"],"answer":"🍇"},
      {"spoken":"Quelle course rapide faisaient les athlètes dans les jeux Olympiques de la Grèce antique?","options":["🏃","🐷","🚀","🎨"],"answer":"🏃"},
      {"spoken":"Quel oiseau était le symbole de la sagesse pour les Grecs de l'Antiquité?","options":["🦉","🥕","🛁","🎂"],"answer":"🦉"},
      {"spoken":"Avant les vêtements fabriqués en usine, on filait la laine à la main. Trouve l'animal qui donne sa laine.","options":["🐑","🚗","🎈","📱"],"answer":"🐑"},
      {"spoken":"Il y a très longtemps, les enfants jouaient déjà avec ce jouet en bois qu'on fait tourner avec une ficelle. Trouve-le.","options":["🪀","🐱","🍕","🎁"],"answer":"🪀"},
      {"spoken":"Avant les livres imprimés, les moines copiaient les histoires à la main dans de gros livres. Trouve le livre.","options":["📖","🧸","🍪","🌈"],"answer":"📖"},
      {"spoken":"Il y a longtemps, on sonnait cet objet dans les villages pour annoncer une nouvelle. Trouve-le.","options":["🔔","🧦","🐸","🚲"],"answer":"🔔"},
      {"spoken":"Quel animal fort tirait la charrue dans les champs, il y a longtemps?","options":["🐂","🥕","🛁","🎂"],"answer":"🐂"},
      {"spoken":"Avant les réfrigérateurs, on gardait de gros blocs de glace pour conserver les aliments. Trouve la glace.","options":["🧊","🐟","🎈","🍕"],"answer":"🧊"},
      {"spoken":"Trouve le violon, cet instrument de musique en bois joué depuis très longtemps.","options":["🎻","🐷","🚀","🎨"],"answer":"🎻"},
      {"spoken":"Il y a longtemps, les fermiers élevaient déjà cet oiseau pour ses œufs. Trouve-le.","options":["🐔","🧩","🍦","🧸"],"answer":"🐔"},
      {"spoken":"Avant les robinets, comment puisait-on l'eau du puits?","options":["🪣","🥕","🛁","🎂"],"answer":"🪣"},
      {"spoken":"Autrefois, on lavait le linge à la main dans la rivière avec du savon. Trouve le savon.","options":["🧼","🐱","🍕","🎁"],"answer":"🧼"}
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
      {"text":"Léa trouve un écureuil blessé au pied d'un érable dans son jardin. Elle le dépose délicatement dans une boîte en carton avec des feuilles douces. Sa maman l'aide à téléphoner à un vétérinaire pour animaux sauvages. Le lendemain, l'écureuil va mieux et Léa le relâche près de l'érable.","question":"Où Léa trouve-t-elle l'écureuil blessé ?","options":["Sous un érable dans son jardin","Dans la rue devant l'école","Près de la rivière","Sous le perron de la voisine"],"answer":"Sous un érable dans son jardin"},
      {"text":"Chaque matin, Théo nourrit les poules avant d'aller à l'école. Aujourd'hui, il compte sept œufs dans le poulailler, un record pour la ferme. Il les range avec soin dans un panier de paille. Son grand-père le félicite et lui promet une crêpe pour le déjeuner.","question":"Combien d'œufs Théo compte-t-il ce matin-là ?","options":["Sept œufs","Cinq œufs","Dix œufs","Trois œufs"],"answer":"Sept œufs"},
      {"text":"Pendant la récréation, Zoé et Noah construisent un château de sable géant près de la clôture de l'école. Ils utilisent un seau bleu et une petite pelle rouge. Un camarade leur apporte des coquillages pour décorer les tours. La cloche sonne juste au moment où ils terminent le pont-levis.","question":"Quels objets Zoé et Noah utilisent-ils pour construire le château ?","options":["Un seau bleu et une pelle rouge","Une pelle verte et un râteau","Un seau jaune et une brouette","Des bâtons et une corde"],"answer":"Un seau bleu et une pelle rouge"},
      {"text":"Le petit robot Zip explore une grotte scintillante sur une planète lointaine. Ses capteurs détectent des cristaux violets accrochés au plafond. Il en ramasse un avec précaution et le range dans son compartiment. De retour à son vaisseau, il montre sa découverte aux autres robots explorateurs.","question":"Qu'est-ce que le robot Zip ramasse dans la grotte ?","options":["Un cristal violet","Une pierre grise","Une plume dorée","Un coquillage brillant"],"answer":"Un cristal violet"},
      {"text":"Alice adore lire des histoires de dragons sous la couverture avec une lampe de poche. Ce soir, elle découvre un livre sur une dragonne qui garde une bibliothèque magique. La dragonne prête des livres seulement aux enfants polis. Alice s'endort en rêvant de visiter cette bibliothèque volante.","question":"Que garde la dragonne dans l'histoire lue par Alice ?","options":["Une bibliothèque magique","Un trésor d'or","Un jardin secret","Un château de glace"],"answer":"Une bibliothèque magique"},
      {"text":"Gabriel participe à la course à pied de son école un samedi ensoleillé. Il porte un dossard numéro douze attaché sur son chandail. Sa sœur l'encourage bruyamment depuis les gradins avec une cloche. Gabriel termine troisième et reçoit une médaille de bronze.","question":"Quel numéro porte Gabriel sur son dossard ?","options":["Douze","Sept","Vingt","Quatre"],"answer":"Douze"},
      {"text":"Camille visite l'aquarium municipal avec sa classe un mardi matin. Elle est fascinée par une pieuvre qui change de couleur devant la vitre. Le guide explique que la pieuvre se camoufle pour se cacher des prédateurs. Camille dessine la pieuvre dans son carnet pendant la pause.","question":"Quel animal fascine Camille à l'aquarium ?","options":["Une pieuvre","Un requin","Une tortue de mer","Un hippocampe"],"answer":"Une pieuvre"},
      {"text":"Olivier fabrique une cabane dans l'arbre du grand chêne avec son papa durant la fin de semaine. Ils clouent des planches de bois et installent une petite échelle de corde. Olivier apporte ensuite une couverture et des jumelles pour observer les oiseaux. Le soir, toute la famille souper pique-nique sous l'arbre.","question":"Que fait Olivier avec son papa durant la fin de semaine ?","options":["Une cabane dans l'arbre","Un potager de légumes","Une piscine gonflable","Un carrousel de bois"],"answer":"Une cabane dans l'arbre"},
      {"text":"Rosalie patine sur l'étang gelé derrière chez elle chaque hiver. Aujourd'hui, elle apprend à faire un petit saut avec l'aide de son grand frère. Elle tombe deux fois, mais elle se relève en riant. À la fin, elle réussit enfin son saut devant toute la famille.","question":"Combien de fois Rosalie tombe-t-elle avant de réussir son saut ?","options":["Deux fois","Une fois","Trois fois","Aucune fois"],"answer":"Deux fois"},
      {"text":"Félix et son chien Cannelle explorent le sentier du parc national un dimanche après-midi. Cannelle renifle une piste et mène Félix vers un ruisseau caché derrière des framboisiers. Ils s'assoient sur une roche plate pour manger une collation de pommes. Avant de rentrer, Félix remplit sa gourde d'eau fraîche au ruisseau.","question":"Vers quoi Cannelle mène-t-elle Félix ?","options":["Un ruisseau caché","Une clairière fleurie","Un sentier de roches","Un vieux pont de bois"],"answer":"Un ruisseau caché"},
      {"text":"Charlotte prépare une expérience de volcan pour la foire scientifique de son école. Elle mélange du bicarbonate de soude avec du vinaigre coloré en rouge. Le mélange mousse et déborde du petit volcan en carton-pâte. Ses camarades applaudissent quand la mousse coule jusqu'à la table.","question":"Quelle couleur Charlotte donne-t-elle au vinaigre ?","options":["Rouge","Bleu","Vert","Jaune"],"answer":"Rouge"},
      {"text":"Antoine visite le musée des dinosaures avec son oncle un samedi pluvieux. Il admire un immense squelette de tricératops exposé au centre de la salle. Un guide explique que ce dinosaure mangeait surtout des plantes. Antoine achète une carte postale du tricératops à la boutique.","question":"Quel dinosaure Antoine admire-t-il au musée ?","options":["Un tricératops","Un tyrannosaure","Un stégosaure","Un ptérodactyle"],"answer":"Un tricératops"},
      {"text":"Juliette aide sa grand-maman à cueillir des fraises dans le grand jardin derrière la maison. Elles remplissent deux paniers en osier avant midi. Juliette en mange discrètement quelques-unes en cueillant. Ensemble, elles préparent ensuite une tarte aux fraises pour le souper.","question":"Que préparent Juliette et sa grand-maman avec les fraises ?","options":["Une tarte","Une confiture","Un smoothie","Un gâteau au chocolat"],"answer":"Une tarte"},
      {"text":"Samuel découvre une petite fée endormie dans une fleur de tulipe du parc. Il s'approche doucement pour ne pas la réveiller. La fée ouvre les yeux et lui demande de l'aider à retrouver ses ailes perdues. Ensemble, ils cherchent sous les feuilles jusqu'au coucher du soleil.","question":"Où Samuel découvre-t-il la petite fée ?","options":["Dans une fleur de tulipe","Sous un champignon","Dans un nid d'oiseau","Sur une feuille de trèfle"],"answer":"Dans une fleur de tulipe"},
      {"text":"Léo joue au soccer avec ses amis dans la cour de l'école pendant le dîner. Il marque un but grâce à une passe habile de sa meilleure amie Mia. L'équipe fête la victoire en tapant des mains. Léo range ensuite le ballon dans son sac avant de retourner en classe.","question":"Grâce à qui Léo marque-t-il son but ?","options":["Une passe de Mia","Un coup de pied de l'entraîneur","Un rebond du poteau","Une erreur du gardien"],"answer":"Une passe de Mia"},
      {"text":"Xavier construit une fusée en carton dans le sous-sol avec l'aide de sa tante. Ils peignent la fusée en argent et ajoutent des étoiles rouges. Xavier s'installe à l'intérieur et imagine un voyage jusqu'à la lune. Sa tante lui apporte une collation pour son long voyage imaginaire.","question":"De quelle couleur Xavier peint-il la fusée ?","options":["Argent","Bleu","Orange","Noir"],"answer":"Argent"},
      {"text":"Nathan promène son lapin Biscuit dans le parc en laisse tous les samedis. Aujourd'hui, Biscuit s'échappe et court après un papillon jaune. Nathan le rattrape enfin près d'un banc de bois. Fatigué, Biscuit s'endort dans les bras de Nathan sur le chemin du retour.","question":"Après quoi Biscuit court-il dans le parc ?","options":["Un papillon jaune","Un écureuil","Une balle rouge","Un chat gris"],"answer":"Un papillon jaune"},
      {"text":"Chloé organise une exposition d'art dans le garage avec ses dessins de licornes. Elle installe des chaises pliantes pour ses invités et accroche des lumières scintillantes. Ses voisins viennent admirer ses œuvres colorées le samedi après-midi. Chloé vend même deux dessins pour cinq dollars chacun.","question":"Combien Chloé vend-elle chacun de ses dessins ?","options":["Cinq dollars","Dix dollars","Deux dollars","Un dollar"],"answer":"Cinq dollars"},
      {"text":"Raphaël et son papa observent les étoiles avec un télescope installé sur le balcon. Ils repèrent Saturne et ses anneaux grâce à une carte du ciel. Raphaël prend des notes dans un petit carnet violet. Avant de rentrer, ils voient aussi une étoile filante traverser le ciel.","question":"Quelle planète Raphaël et son papa repèrent-ils ?","options":["Saturne","Mars","Jupiter","Vénus"],"answer":"Saturne"},
      {"text":"Éloïse aide sa maman à préparer des biscuits au chocolat pour la fête de l'école. Elles utilisent un grand bol jaune et un fouet en bois. Éloïse ajoute par erreur trop de sucre, mais les biscuits sont quand même délicieux. Elle en apporte une douzaine dans une boîte décorée pour ses camarades.","question":"Combien de biscuits Éloïse apporte-t-elle à l'école ?","options":["Une douzaine","Une vingtaine","Six","Trois"],"answer":"Une douzaine"},
      {"text":"Simon visite la cabane à sucre de son oncle au début du printemps. Il regarde l'eau d'érable bouillir dans une grande cuve en métal. Son oncle lui montre comment verser le sirop chaud sur la neige pour faire de la tire. Simon en mange trois bâtonnets avant de repartir.","question":"Que fait l'oncle de Simon avec le sirop chaud et la neige ?","options":["De la tire","Des biscuits","Du caramel","Une tarte"],"answer":"De la tire"},
      {"text":"Béatrice trouve un message dans une bouteille échouée sur la plage pendant ses vacances. Le message, écrit en encre bleue, vient d'un garçon d'un autre pays lointain. Béatrice décide de lui répondre avec l'aide de sa maman. Elle glisse sa lettre dans la même bouteille et la relance à la mer.","question":"De quelle couleur est l'encre du message trouvé par Béatrice ?","options":["Bleue","Noire","Verte","Rouge"],"answer":"Bleue"},
      {"text":"Maxime construit un igloo miniature dans la cour arrière avec des blocs de neige compactée. Il travaille pendant deux heures avec ses mitaines rayées. Sa petite sœur lui apporte une bougie pour éclairer l'intérieur le soir venu. Ensemble, ils admirent leur igloo qui brille dans la nuit.","question":"Combien de temps Maxime met-il à construire l'igloo ?","options":["Deux heures","Une heure","Toute la journée","Trente minutes"],"answer":"Deux heures"},
      {"text":"Alicia et son grand frère font du camping près d'un lac tranquille en été. Le soir, ils font griller des guimauves autour d'un feu de camp. Un raton laveur curieux s'approche de leur tente pendant la nuit. Alicia range vite la nourriture pour ne pas attirer d'autres visiteurs.","question":"Quel animal s'approche de la tente pendant la nuit ?","options":["Un raton laveur","Un renard","Un ours","Un lapin"],"answer":"Un raton laveur"},
      {"text":"Étienne apprend à jouer du violon avec sa nouvelle enseignante de musique. Après trois semaines de pratique, il réussit enfin à jouer une petite mélodie sans fausse note. Sa famille l'applaudit pendant le souper du dimanche. Étienne promet de jouer une chanson complète pour Noël.","question":"Combien de semaines Étienne pratique-t-il avant de réussir sa mélodie ?","options":["Trois semaines","Une semaine","Six semaines","Deux mois"],"answer":"Trois semaines"},
      {"text":"Sofia visite le marché public avec son papa un samedi matin. Elle choisit un gros potiron orange pour décorer le perron. Le vendeur lui offre gratuitement une petite citrouille miniature. Sofia range fièrement ses trésors dans le panier à vélo.","question":"Que choisit Sofia au marché pour décorer le perron ?","options":["Un potiron orange","Des épis de maïs","Un bouquet de fleurs","Une citrouille verte"],"answer":"Un potiron orange"},
      {"text":"Vincent construit un labyrinthe pour sa souris de compagnie avec des tubes de carton. Il cache un petit morceau de fromage au centre du labyrinthe. La souris met dix minutes à trouver le chemin. Vincent chronomètre chaque essai dans un cahier bleu.","question":"Que Vincent cache-t-il au centre du labyrinthe ?","options":["Un morceau de fromage","Une graine de tournesol","Un bout de carotte","Une bille de verre"],"answer":"Un morceau de fromage"},
      {"text":"Laurence et ses amies montent une pièce de théâtre sur les pirates pour la fête de fin d'année. Laurence joue le rôle de la capitaine courageuse avec un bandeau sur l'œil. Elle porte une épée en carton et un chapeau à plumes. Le public applaudit longtemps à la fin de la pièce.","question":"Quel rôle Laurence joue-t-elle dans la pièce ?","options":["La capitaine courageuse","Le perroquet","Le marin apeuré","La sirène"],"answer":"La capitaine courageuse"},
      {"text":"Hugo aide son papa à réparer la vieille bicyclette rouge trouvée au grenier. Ils nettoient la chaîne et gonflent les pneus dégonflés. Hugo peint ensuite le panier avec des fleurs jaunes. Le dimanche, il fait un tour complet du quartier sur sa bicyclette réparée.","question":"De quelle couleur Hugo peint-il le panier de la bicyclette ?","options":["Jaune","Rouge","Bleu","Vert"],"answer":"Jaune"},
      {"text":"Amélie découvre un nid d'oiseau tombé avec trois œufs bleus intacts sous le grand saule. Elle appelle doucement son papa sans toucher aux œufs. Ensemble, ils replacent délicatement le nid dans les branches basses. Le lendemain, ils voient la maman oiseau revenir couver ses œufs.","question":"Combien d'œufs Amélie trouve-t-elle dans le nid ?","options":["Trois","Cinq","Deux","Quatre"],"answer":"Trois"},
      {"text":"Jacob participe à un concours de châteaux de neige organisé par la municipalité. Avec son équipe, il sculpte un château orné de tourelles pointues. Un juge mesure la hauteur du château avec un ruban à mesurer. L'équipe de Jacob remporte le deuxième prix, une paire de mitaines neuves.","question":"Quel prix l'équipe de Jacob remporte-t-elle ?","options":["Une paire de mitaines","Un trophée doré","Une tuque","Un certificat"],"answer":"Une paire de mitaines"},
      {"text":"Florence visite la bibliothèque du quartier chaque mercredi après l'école. Elle emprunte toujours des livres sur les animaux marins pour sa collection. Cette semaine, la bibliothécaire lui recommande un livre sur les baleines à bosse. Florence le lit entièrement avant même d'arriver chez elle.","question":"Quel jour Florence visite-t-elle la bibliothèque ?","options":["Le mercredi","Le lundi","Le vendredi","Le samedi"],"answer":"Le mercredi"},
      {"text":"William plante des tomates avec sa maman dans le potager derrière la maison. Il arrose les jeunes plants chaque matin avant de partir à l'école. Après six semaines, les premières tomates rouges apparaissent enfin sur les tiges. William en cueille une pour la mettre dans son sandwich.","question":"Après combien de semaines les premières tomates apparaissent-elles ?","options":["Six semaines","Deux semaines","Dix semaines","Un mois"],"answer":"Six semaines"},
      {"text":"Clara rencontre un petit dragon vert qui a perdu son chemin dans la cour d'école. Le dragon, timide, ne crache que de la fumée quand il éternue. Clara lui offre son sandwich pour le réconforter. Le dragon repart ensuite en volant vers les montagnes lointaines.","question":"Que fait le dragon quand il éternue ?","options":["Il crache de la fumée","Il crache du feu","Il fait un bruit fort","Il perd des écailles"],"answer":"Il crache de la fumée"},
      {"text":"Adam et sa classe visitent une caserne de pompiers pour une sortie scolaire. Le pompier leur montre le grand camion rouge équipé d'une échelle. Adam essaie le casque de pompier, beaucoup trop grand pour sa tête. À la fin, chaque élève reçoit un autocollant en forme de camion.","question":"Que reçoit chaque élève à la fin de la visite ?","options":["Un autocollant","Un casque miniature","Une carte postale","Un porte-clés"],"answer":"Un autocollant"},
      {"text":"Naomi apprend à faire du patin à roues alignées dans l'entrée de garage avec son papa. Elle tombe plusieurs fois, mais garde le sourire à chaque chute. Après une heure de pratique, elle réussit à faire le tour du pâté de maisons. Sa maman la félicite avec une limonade fraîche.","question":"Que fait la maman de Naomi pour la féliciter ?","options":["Elle lui offre une limonade","Elle prend une photo","Elle lui achète des patins neufs","Elle organise une fête"],"answer":"Elle lui offre une limonade"},
      {"text":"Elliot fabrique un cerf-volant en forme de poisson avec du papier orange et des baguettes de bois. Un dimanche venteux, il l'amène voler au grand parc près de chez lui. Le cerf-volant monte si haut qu'il touche presque les nuages. Elliot doit courir pour ne pas perdre le fil.","question":"En quelle forme est le cerf-volant d'Elliot ?","options":["Un poisson","Un dragon","Une étoile","Un oiseau"],"answer":"Un poisson"},
      {"text":"Rose et sa grand-maman tricotent une écharpe rayée pendant les longues soirées d'hiver. Rose choisit les couleurs rouge et blanche pour rappeler son équipe de hockey préférée. Après trois semaines de tricot, l'écharpe est enfin terminée. Rose la porte fièrement à la patinoire le samedi suivant.","question":"Quelles couleurs Rose choisit-elle pour l'écharpe ?","options":["Rouge et blanche","Bleue et jaune","Verte et noire","Orange et grise"],"answer":"Rouge et blanche"},
      {"text":"Marc découvre une carte au trésor cachée dans un vieux livre du grenier. La carte indique un chemin qui mène jusqu'au vieux chêne du jardin. Avec sa sœur, il creuse doucement sous les racines de l'arbre. Ils trouvent finalement une boîte remplie de vieilles pièces de monnaie.","question":"Où la carte au trésor mène-t-elle Marc ?","options":["Jusqu'au vieux chêne du jardin","Jusqu'à la rivière","Jusqu'au grenier voisin","Jusqu'à la cabane du parc"],"answer":"Jusqu'au vieux chêne du jardin"},
      {"text":"Coralie participe à un cours de natation à la piscine municipale chaque jeudi soir. Aujourd'hui, elle réussit enfin à nager la longueur complète du bassin sans s'arrêter. Son entraîneuse lui remet un petit certificat de progrès. Coralie le montre fièrement à toute sa famille au souper.","question":"Quel jour Coralie suit-elle son cours de natation ?","options":["Le jeudi","Le mardi","Le lundi","Le dimanche"],"answer":"Le jeudi"},
      {"text":"Tristan et son papa réparent une vieille horloge trouvée dans une vente de garage. Ils remplacent les piles usées et huilent les petits engrenages. L'horloge se remet enfin à tic-tac après un long silence. Tristan la suspend fièrement dans sa chambre au-dessus de son lit.","question":"Où Tristan suspend-il l'horloge réparée ?","options":["Au-dessus de son lit","Dans la cuisine","Dans le salon","Au-dessus de la porte"],"answer":"Au-dessus de son lit"},
      {"text":"Ophélie observe des fourmis transporter des miettes de pain sur le trottoir devant chez elle. Elle suit la file de fourmis jusqu'à une petite fourmilière près d'une pierre. Sa maman lui explique comment les fourmis travaillent en équipe. Ophélie décide de leur laisser une miette de biscuit en cadeau.","question":"Jusqu'où Ophélie suit-elle la file de fourmis ?","options":["Jusqu'à une fourmilière près d'une pierre","Jusqu'au jardin voisin","Jusqu'à la porte de garage","Jusqu'au trottoir suivant"],"answer":"Jusqu'à une fourmilière près d'une pierre"},
      {"text":"Louis visite une ferme laitière avec sa classe au début de l'automne. Le fermier lui montre comment traire une vache à la main. Louis goûte ensuite un verre de lait frais tout juste recueilli. Avant de partir, chaque élève reçoit un petit morceau de fromage en cadeau.","question":"Que goûte Louis à la ferme laitière ?","options":["Du lait frais","Du fromage chaud","De la crème glacée","Du yogourt"],"answer":"Du lait frais"},
      {"text":"Victoria construit un système de poulies avec des cordes et des bobines de fil pour envoyer des messages à son amie d'en face. Les deux maisons sont séparées par une petite ruelle. Elles envoient des mots doux attachés à un petit panier. Leurs parents trouvent l'invention très astucieuse.","question":"Comment Victoria envoie-t-elle des messages à son amie ?","options":["Avec un système de poulies","Par téléphone","Avec des pigeons voyageurs","Par la fenêtre directement"],"answer":"Avec un système de poulies"},
      {"text":"Benjamin trouve un vieux violon poussiéreux dans le sous-sol de sa grand-maman. Elle lui raconte que c'était le violon de son propre papa autrefois. Benjamin décide de prendre des cours pour apprendre à en jouer. Après plusieurs mois, il joue une berceuse pour sa grand-maman émue.","question":"À qui appartenait le violon avant Benjamin ?","options":["Au papa de sa grand-maman","À sa tante","À son grand-père","À un voisin musicien"],"answer":"Au papa de sa grand-maman"},
      {"text":"Ariane et ses amis organisent une chasse aux œufs colorés dans le parc du quartier au printemps. Elle trouve neuf œufs cachés sous des buissons et des roches. Le dernier œuf, doré, est caché tout en haut d'un arbre bas. Ariane le récupère avec l'aide de son grand frère.","question":"Combien d'œufs Ariane trouve-t-elle en tout ?","options":["Dix","Neuf","Sept","Douze"],"answer":"Dix"},
      {"text":"Émilie apprend à faire du pain avec sa maman un dimanche pluvieux. Elle pétrit la pâte pendant de longues minutes sur le comptoir enfariné. Pendant que le pain cuit, toute la maison sent bon le pain chaud. Émilie coupe fièrement la première tranche pour son papa.","question":"Que fait Émilie pendant de longues minutes sur le comptoir ?","options":["Elle pétrit la pâte","Elle mélange la farine","Elle beurre le moule","Elle décore le pain"],"answer":"Elle pétrit la pâte"},
      {"text":"Thomas construit un radeau miniature avec des bâtons et de la ficelle pour le faire flotter dans le ruisseau du parc. Il attache une petite voile faite d'une feuille de papier. Le radeau flotte doucement jusqu'à un petit barrage de roches. Thomas le récupère avant qu'il ne s'échoue.","question":"Avec quoi Thomas fabrique-t-il la voile de son radeau ?","options":["Une feuille de papier","Un mouchoir de tissu","Une feuille d'arbre","Un morceau de plastique"],"answer":"Une feuille de papier"},
      {"text":"Justine visite un aquarium géant avec sa famille pendant les vacances d'été. Elle assiste à un spectacle de dauphins qui sautent à travers des cerceaux. Un dresseur explique que les dauphins mangent surtout du poisson. Justine achète une peluche de dauphin gris à la boutique.","question":"Que font les dauphins pendant le spectacle ?","options":["Ils sautent à travers des cerceaux","Ils chantent des chansons","Ils nagent en cercle","Ils font des tours de piscine"],"answer":"Ils sautent à travers des cerceaux"},
      {"text":"Julien découvre un petit lutin caché derrière les livres de la bibliothèque de sa classe. Le lutin, coquin, mélange chaque nuit les crayons du bureau de l'enseignante. Julien décide de rester après l'école pour l'observer discrètement. Il découvre que le lutin adore simplement jouer des tours amusants.","question":"Que fait le lutin chaque nuit ?","options":["Il mélange les crayons","Il cache les cahiers","Il déplace les chaises","Il efface le tableau"],"answer":"Il mélange les crayons"},
      {"text":"Émile ramasse des feuilles d'érable colorées avec son papa un samedi d'automne. Ils remplissent trois grands sacs pour faire un immense tas dans la cour. Émile prend son élan et saute directement dans le tas de feuilles. Son papa prend une photo souvenir de ce moment joyeux.","question":"Combien de sacs de feuilles Émile et son papa remplissent-ils ?","options":["Trois","Cinq","Deux","Un"],"answer":"Trois"},
      {"text":"Noah construit une maquette de château fort avec des blocs de bois pour un projet scolaire. Il ajoute un pont-levis fait de carton et des tourelles pointues. Sa maîtresse admire les détails du donjon miniature. Noah reçoit une étoile dorée collée sur son projet.","question":"Que reçoit Noah pour son projet de château fort ?","options":["Une étoile dorée","Un certificat","Un ruban bleu","Un livre"],"answer":"Une étoile dorée"},
      {"text":"Mia trouve une petite grenouille verte sautillant sur le trottoir après la pluie. Elle la transporte doucement jusqu'à l'étang du parc voisin dans ses mains en coupe. La grenouille plonge aussitôt dans l'eau avec un petit plouf. Mia rentre chez elle satisfaite d'avoir aidé la grenouille.","question":"Où Mia transporte-t-elle la grenouille ?","options":["Jusqu'à l'étang du parc","Jusqu'à son jardin","Jusqu'à la rivière","Jusqu'au ruisseau derrière l'école"],"answer":"Jusqu'à l'étang du parc"},
      {"text":"Émile pêche pour la première fois avec son oncle sur le lac au chalet familial. Après une longue attente, il sent enfin une prise au bout de sa ligne. Ensemble, ils remontent une truite argentée qui se débat. Émile décide finalement de la remettre à l'eau doucement.","question":"Quel poisson Émile attrape-t-il ?","options":["Une truite","Un brochet","Une perchaude","Un doré"],"answer":"Une truite"},
      {"text":"Alicia visite le zoo avec sa famille et s'arrête longtemps devant l'enclos des girafes. Une girafe curieuse s'approche de la clôture pour manger des feuilles offertes par le gardien. Alicia remarque que sa langue est étonnamment longue et bleutée. Elle dessine la girafe dans son carnet de voyage.","question":"Devant quel enclos Alicia s'arrête-t-elle longtemps ?","options":["L'enclos des girafes","L'enclos des lions","L'enclos des singes","L'enclos des éléphants"],"answer":"L'enclos des girafes"},
      {"text":"Gabriel aide son papi à réparer la clôture du jardin abîmée par la tempête. Ils remplacent trois planches cassées par du bois neuf. Gabriel tient les clous pendant que son papi martèle soigneusement. À la fin, ils peignent la clôture en blanc pour finir le travail.","question":"Combien de planches Gabriel et son papi remplacent-ils ?","options":["Trois","Cinq","Deux","Six"],"answer":"Trois"},
      {"text":"Charlotte participe à un concours de dessin sur le thème de l'espace organisé par la bibliothèque. Elle dessine une fusée entourée d'étoiles filantes et d'une lune souriante. Le jury admire les couleurs vives choisies par Charlotte. Elle remporte le premier prix, un ensemble de crayons de couleur.","question":"Quel est le thème du concours de dessin ?","options":["L'espace","Les animaux","Les saisons","Les océans"],"answer":"L'espace"},
      {"text":"Antoine construit un moulin à vent miniature avec des bâtonnets de bois pour son projet de sciences. Il le plante dans le jardin pour observer comment le vent le fait tourner. Un jour de grand vent, le moulin tourne si vite qu'il s'envole presque. Antoine le rattrape juste à temps près de la clôture.","question":"Où Antoine plante-t-il son moulin à vent ?","options":["Dans le jardin","Sur le balcon","Dans la cour d'école","Sur le toit de la maison"],"answer":"Dans le jardin"},
      {"text":"Félix observe des lucioles scintiller dans la cour arrière un soir d'été chaud. Il en attrape délicatement une dans un pot en verre avec des trous dans le couvercle. Après l'avoir admirée quelques minutes, il la relâche pour qu'elle retrouve ses amies. Le ciel étoilé brille au-dessus de lui pendant tout ce temps.","question":"Que fait Félix après avoir admiré la luciole ?","options":["Il la relâche","Il la garde dans sa chambre","Il l'apporte à l'école","Il la met dans un aquarium"],"answer":"Il la relâche"},
      {"text":"Rosalie et son papa font voler un avion en papier depuis le balcon du huitième étage. L'avion plane longtemps avant d'atterrir sur le toit d'une voiture garée en bas. Rosalie descend récupérer son avion avec la permission du voisin. Elle décore ensuite l'avion avec des autocollants d'étoiles avant de le relancer.","question":"Où l'avion en papier atterrit-il ?","options":["Sur le toit d'une voiture","Dans un arbre","Sur le trottoir","Dans une fontaine"],"answer":"Sur le toit d'une voiture"},
      {"text":"Léa cultive un petit potager de fines herbes sur le rebord de sa fenêtre. Elle plante du basilic, de la menthe et du persil dans trois petits pots. Chaque matin, elle vaporise un peu d'eau sur les jeunes pousses. Après quelques semaines, sa maman utilise le basilic dans une recette de pâtes.","question":"Combien de sortes de fines herbes Léa plante-t-elle ?","options":["Trois","Deux","Quatre","Cinq"],"answer":"Trois"},
      {"text":"Olivier découvre une petite tortue traversant lentement le chemin de gravier du parc. Il attend patiemment à côté d'elle pour qu'aucun cycliste ne la dérange. Une fois la tortue arrivée en sécurité de l'autre côté, Olivier continue sa promenade. Il raconte fièrement son aventure à sa maman au souper.","question":"Que fait Olivier pendant que la tortue traverse le chemin ?","options":["Il attend patiemment à côté d'elle","Il la porte de l'autre côté","Il prend une photo","Il appelle son papa"],"answer":"Il attend patiemment à côté d'elle"},
      {"text":"Zoé participe à un atelier de poterie au centre communautaire un mercredi après-midi. Elle façonne un petit bol bleu turquoise avec l'aide de l'animatrice. Le bol doit cuire dans un four spécial pendant toute une semaine. Zoé revient le chercher fièrement et l'offre à sa maman pour son anniversaire.","question":"Que façonne Zoé à l'atelier de poterie ?","options":["Un bol bleu turquoise","Une tasse rouge","Une assiette blanche","Un vase vert"],"answer":"Un bol bleu turquoise"},
      {"text":"Théo et son grand-père observent des castors construire un barrage sur la rivière derrière le chalet. Les castors transportent des branches dans leur gueule toute la soirée. Théo compte au moins six castors qui travaillent ensemble sans arrêt. Son grand-père lui explique que les castors travaillent surtout la nuit.","question":"Combien de castors Théo compte-t-il au minimum ?","options":["Six","Quatre","Dix","Deux"],"answer":"Six"},
      {"text":"Camille reçoit en cadeau un cerf-volant en forme de papillon pour son anniversaire. Elle l'essaie immédiatement dans le champ derrière chez elle avec sa maman. Le vent est parfait et le cerf-volant monte très haut dans le ciel bleu. Camille le fait voler pendant toute une heure sans jamais se fatiguer.","question":"En quelle forme est le cerf-volant reçu par Camille ?","options":["Un papillon","Un oiseau","Une étoile","Un poisson"],"answer":"Un papillon"},
      {"text":"Xavier participe à un rallye de vélo organisé dans son quartier durant l'été. Il doit trouver cinq indices cachés le long du parcours pour gagner. Le troisième indice est caché sous un banc près de la fontaine du parc. Xavier termine le rallye en deuxième place, tout content.","question":"Où le troisième indice est-il caché ?","options":["Sous un banc près de la fontaine","Dans une boîte aux lettres","Sur un arbre","Derrière une poubelle"],"answer":"Sous un banc près de la fontaine"},
      {"text":"Juliette fabrique des marionnettes avec de vieilles chaussettes et des boutons pour les yeux. Elle en fait une douzaine pour monter un petit spectacle dans le salon. Ses parents s'assoient sur le canapé pour regarder la représentation. À la fin, tout le monde applaudit fort les personnages de Juliette.","question":"Avec quoi Juliette fabrique-t-elle ses marionnettes ?","options":["De vieilles chaussettes","Du papier journal","Des sacs en papier","Des gants usés"],"answer":"De vieilles chaussettes"},
      {"text":"Samuel visite une cabane dans les arbres construite par des ingénieurs dans un grand parc national. La cabane est reliée à une autre par un pont suspendu en corde. Samuel traverse le pont lentement en tenant bien les cordages. Du haut de la cabane, il aperçoit tout le parc en contrebas.","question":"Comment les deux cabanes dans les arbres sont-elles reliées ?","options":["Par un pont suspendu en corde","Par un tunnel de bois","Par une tyrolienne","Par un escalier en colimaçon"],"answer":"Par un pont suspendu en corde"},
      {"text":"Alice trouve un vieux coffre en bois fermé à clé dans le grenier de sa tante. Après avoir cherché partout, elle découvre la clé cachée sous un tapis poussiéreux. À l'intérieur du coffre, elle trouve de vieilles photos et un collier de perles. Sa tante lui raconte l'histoire de chaque objet avec émotion.","question":"Où la clé du coffre est-elle cachée ?","options":["Sous un tapis poussiéreux","Dans une boîte à bijoux","Sous une lampe","Derrière un miroir"],"answer":"Sous un tapis poussiéreux"},
      {"text":"Nathan et sa classe visitent une érablière pendant une sortie scolaire au printemps. L'enseignante leur montre comment on entaille un érable pour recueillir la sève. Nathan goûte une petite gorgée d'eau d'érable tout juste recueillie. Il trouve le goût légèrement sucré et rafraîchissant.","question":"Que goûte Nathan à l'érablière ?","options":["De l'eau d'érable","Du sirop chaud","Du sucre à la crème","De la tire d'érable"],"answer":"De l'eau d'érable"},
      {"text":"Chloé aide son papa à installer des mangeoires à oiseaux dans le jardin avant l'hiver. Ils remplissent chaque mangeoire de graines de tournesol. Le lendemain matin, cinq mésanges viennent déjà picorer joyeusement. Chloé les observe depuis la fenêtre de la cuisine avec des jumelles.","question":"Avec quoi Chloé et son papa remplissent-ils les mangeoires ?","options":["Des graines de tournesol","Des miettes de pain","Du maïs séché","Des noix concassées"],"answer":"Des graines de tournesol"},
      {"text":"Raphaël participe à un camp de robotique pendant l'été avec des amis de son quartier. Son équipe construit un petit robot capable de suivre une ligne noire sur le sol. Après plusieurs essais, le robot réussit enfin le parcours complet sans erreur. L'équipe de Raphaël reçoit un ruban bleu pour leur réussite.","question":"Que le robot de Raphaël réussit-il à faire ?","options":["Suivre une ligne noire","Ramasser des objets","Grimper des marches","Éviter des obstacles"],"answer":"Suivre une ligne noire"},
      {"text":"Éloïse plante un jardin de papillons avec des fleurs colorées derrière la maison de ses parents. Elle choisit des zinnias et des soucis pour attirer les papillons monarques. Après quelques semaines, elle compte fièrement huit papillons qui butinent ses fleurs. Éloïse prend des photos pour son projet de sciences.","question":"Combien de papillons Éloïse compte-t-elle après quelques semaines ?","options":["Huit","Cinq","Douze","Trois"],"answer":"Huit"},
      {"text":"Simon découvre un petit robot égaré dans le parc, clignotant faiblement d'une lumière rouge. Il le ramène chez lui et recharge sa batterie avec un câble trouvé dans le garage. Le robot se réveille et remercie Simon dans une langue robotique amusante. Ensemble, ils cherchent le propriétaire du robot toute la semaine.","question":"De quelle couleur clignote la lumière du robot égaré ?","options":["Rouge","Bleue","Verte","Jaune"],"answer":"Rouge"},
      {"text":"Béatrice fait de l'équitation pour la première fois lors d'un camp d'été à la campagne. Elle monte un poney brun nommé Caramel qui adore les pommes. La monitrice lui apprend à tenir les rênes correctement. Béatrice fait le tour complet du champ sans tomber une seule fois.","question":"Comment s'appelle le poney monté par Béatrice ?","options":["Caramel","Biscuit","Chocolat","Praline"],"answer":"Caramel"},
      {"text":"Maxime construit une cabane secrète sous l'escalier du sous-sol avec des coussins et une lampe de poche. Il y installe une petite bibliothèque de bandes dessinées. Sa petite sœur découvre la cachette et demande à s'y joindre. Maxime accepte, et ils y lisent ensemble tous les samedis.","question":"Où Maxime construit-il sa cabane secrète ?","options":["Sous l'escalier du sous-sol","Dans le grenier","Derrière le garage","Dans sa chambre"],"answer":"Sous l'escalier du sous-sol"},
      {"text":"Alicia visite une serre tropicale au jardin botanique avec sa mamie un jour de pluie. Elle découvre des orchidées violettes et un petit ruisseau artificiel qui traverse la serre. Un papillon bleu se pose même sur son épaule pendant la visite. Alicia achète une carte postale d'orchidée au magasin de souvenirs.","question":"Quelle couleur sont les orchidées découvertes par Alicia ?","options":["Violettes","Roses","Blanches","Jaunes"],"answer":"Violettes"},
      {"text":"Étienne fabrique un herbier avec des feuilles ramassées dans le boisé près de chez lui. Il presse chaque feuille entre deux pages d'un gros dictionnaire pendant une semaine. Une fois séchées, il les colle soigneusement dans un cahier avec leurs noms. Son enseignante affiche son herbier au babillard de la classe.","question":"Où Étienne presse-t-il ses feuilles pour les sécher ?","options":["Entre deux pages d'un dictionnaire","Sous un tapis","Dans une boîte en carton","Sous des livres empilés"],"answer":"Entre deux pages d'un dictionnaire"},
      {"text":"Sofia et son papa observent des baleines depuis un bateau d'excursion pendant leurs vacances au bord du fleuve. Une baleine bleue immense passe tout près du bateau en soufflant de l'eau. Sofia crie de joie et prend une photo juste à temps. Le guide explique que cette baleine est l'une des plus grandes du monde.","question":"Quelle sorte de baleine Sofia et son papa observent-ils ?","options":["Une baleine bleue","Un rorqual à bosse","Un béluga","Un cachalot"],"answer":"Une baleine bleue"},
      {"text":"Vincent participe à un défilé de costumes à l'école déguisé en astronaute avec un casque en carton argenté. Sa maîtresse lui demande de présenter son costume devant toute la classe. Vincent explique fièrement qu'il rêve de voyager jusqu'à Mars un jour. Il reçoit un applaudissement chaleureux de ses camarades.","question":"En quoi Vincent est-il déguisé pour le défilé ?","options":["Un astronaute","Un pirate","Un chevalier","Un pompier"],"answer":"Un astronaute"},
      {"text":"Laurence trouve une petite souris grise cachée dans son sac d'école pendant le dîner. Elle avertit doucement son enseignante sans faire de bruit pour ne pas effrayer ses camarades. Ensemble, elles transportent la souris dehors près du boisé. Laurence surnomme la petite souris Grisette avant de la relâcher.","question":"Où Laurence trouve-t-elle la souris grise ?","options":["Dans son sac d'école","Dans son pupitre","Dans la classe voisine","Sous son bureau"],"answer":"Dans son sac d'école"},
      {"text":"Hugo participe à une chasse au trésor organisée pour son anniversaire dans le parc du quartier. Le premier indice le mène vers la glissoire, puis vers la fontaine. Après avoir résolu cinq indices, Hugo trouve enfin un coffre rempli de bonbons. Il partage sa découverte avec tous ses amis présents.","question":"Vers quoi le premier indice mène-t-il Hugo ?","options":["La glissoire","La fontaine","Le banc de parc","Le module d'escalade"],"answer":"La glissoire"},
      {"text":"Amélie apprend à faire de la voile avec son moniteur sur le lac près du camp d'été. Le vent pousse fort et le petit voilier gîte dangereusement d'un côté. Amélie garde son calme et suit exactement les conseils de son moniteur. Elle redresse le voilier juste à temps sous les applaudissements du camp.","question":"Que fait Amélie quand le voilier gîte ?","options":["Elle garde son calme et suit les conseils","Elle saute à l'eau","Elle crie pour de l'aide","Elle lâche la voile"],"answer":"Elle garde son calme et suit les conseils"},
      {"text":"Jacob découvre un vieux gramophone poussiéreux dans le magasin d'antiquités de son quartier. Le propriétaire lui fait écouter un disque de musique ancienne aux sons craquelés. Jacob trouve la mélodie étrange mais fascinante. Il demande à sa maman de revenir la semaine suivante pour l'écouter encore.","question":"Que le propriétaire fait-il écouter à Jacob ?","options":["Un disque de musique ancienne","Une cassette audio","Une radio à piles","Un enregistrement récent"],"answer":"Un disque de musique ancienne"},
      {"text":"Florence construit un igloo pour ses figurines de pingouins avec des cubes de sucre blanc. Elle utilise du glaçage comme colle pour assembler chaque cube. Son petit frère l'aide à placer les dernières pièces sur le toit. Ensemble, ils prennent une photo de leur création avant de la manger en dessert.","question":"Avec quoi Florence construit-elle l'igloo miniature ?","options":["Des cubes de sucre","Des blocs de neige","Des cubes de fromage","Des morceaux de papier"],"answer":"Des cubes de sucre"},
      {"text":"William observe un arc-en-ciel double apparaître après une averse d'été dans la cour arrière. Il court chercher sa sœur pour qu'elle voie aussi ce spectacle rare. Ensemble, ils comptent les sept couleurs visibles dans le grand arc. Leur papa prend une photo qu'il affiche ensuite sur le frigo.","question":"Combien de couleurs William et sa sœur comptent-ils dans l'arc-en-ciel ?","options":["Sept","Cinq","Six","Huit"],"answer":"Sept"},
      {"text":"Clara aide sa maman à organiser une vente de garage un samedi matin ensoleillé. Elle range soigneusement de vieux jouets et des livres sur une table pliante. Une voisine achète son ancien vélo rose pour dix dollars. Clara garde l'argent dans une petite tirelire en forme de cochon.","question":"Que la voisine achète-t-elle à Clara ?","options":["Son ancien vélo rose","Une bicyclette bleue","Un ballon de plage","Une trottinette"],"answer":"Son ancien vélo rose"},
      {"text":"Adam participe à un concours de constructions en blocs Lego organisé à la bibliothèque municipale. Il construit un phare géant avec une lumière clignotante au sommet. Les juges admirent la hauteur impressionnante de sa tour. Adam remporte le prix de la construction la plus originale.","question":"Que construit Adam pour le concours ?","options":["Un phare géant","Un château fort","Un vaisseau spatial","Un pont suspendu"],"answer":"Un phare géant"},
      {"text":"Naomi trouve un chaton orange miaulant faiblement sous le porche de sa voisine un matin frais. Elle lui apporte immédiatement un peu de lait tiède dans une petite soucoupe. Sa voisine reconnaît le chaton comme celui de la famille du coin de la rue. Naomi le ramène chez lui, heureuse de l'avoir aidé.","question":"Où Naomi trouve-t-elle le chaton orange ?","options":["Sous le porche de sa voisine","Dans le jardin","Sous sa voiture","Derrière la poubelle"],"answer":"Sous le porche de sa voisine"},
      {"text":"Elliot fabrique une horloge solaire dans la cour d'école pour son projet de sciences. Il plante un bâton droit au centre d'un cercle tracé à la craie. Toute la journée, il marque l'ombre du bâton toutes les heures. À la fin, Elliot explique fièrement son projet devant la classe entière.","question":"Que plante Elliot au centre du cercle tracé à la craie ?","options":["Un bâton droit","Une pierre","Un drapeau","Une règle"],"answer":"Un bâton droit"},
      {"text":"Rose visite un observatoire astronomique avec l'école lors d'une sortie nocturne spéciale. À travers le grand télescope, elle observe les cratères de la lune en détail. L'astronome lui montre aussi la planète Jupiter et ses lunes. Rose dessine tout ce qu'elle voit dans son carnet d'étoiles.","question":"Que Rose observe-t-elle en premier à travers le télescope ?","options":["Les cratères de la lune","Les anneaux de Saturne","Une comète","Le soleil"],"answer":"Les cratères de la lune"},
      {"text":"Marc et ses amis fabriquent un système d'irrigation miniature pour leur potager scolaire avec des bouteilles recyclées. Ils percent de petits trous dans chaque bouteille pour laisser couler l'eau lentement. Après une semaine, les plants de laitue poussent beaucoup plus vite. L'enseignante les félicite pour cette invention astucieuse.","question":"Que Marc et ses amis fabriquent-ils avec des bouteilles recyclées ?","options":["Un système d'irrigation","Une serre miniature","Un composteur","Un épouvantail"],"answer":"Un système d'irrigation"},
      {"text":"Coralie découvre une chenille verte grignotant les feuilles de son plant de persil sur le balcon. Elle décide de l'observer chaque jour dans un contenant avec des trous d'air. Après deux semaines, la chenille forme une chrysalide accrochée à une branche. Coralie assiste enfin à la naissance d'un magnifique papillon.","question":"Combien de temps s'écoule avant que la chenille forme sa chrysalide ?","options":["Deux semaines","Une semaine","Un mois","Trois jours"],"answer":"Deux semaines"},
      {"text":"Tristan participe à un tournoi d'échecs organisé à la bibliothèque un samedi pluvieux. Il affronte un adversaire beaucoup plus âgé que lui pendant la finale. Après une longue partie de quarante minutes, Tristan gagne grâce à une astuce apprise de son papa. Il repart avec une médaille d'argent autour du cou.","question":"Combien de temps dure la partie finale de Tristan ?","options":["Quarante minutes","Vingt minutes","Une heure","Dix minutes"],"answer":"Quarante minutes"},
      {"text":"Ophélie visite une plantation de citrouilles avec sa famille à l'automne. Elle se perd un peu dans le grand labyrinthe de maïs avant de retrouver son chemin. Elle choisit ensuite la plus grosse citrouille qu'elle peut porter pour la maison. Sa maman prend une photo d'Ophélie fière à côté de sa citrouille.","question":"Dans quoi Ophélie se perd-elle un peu ?","options":["Un labyrinthe de maïs","Un champ de tournesols","Une forêt de sapins","Un verger de pommiers"],"answer":"Un labyrinthe de maïs"},
      {"text":"Louis construit une maquette de système solaire pour son projet de sciences avec des boules de mousse peintes. Il suspend chaque planète à un cintre avec du fil de pêche. Mars, peinte en rouge orangé, est sa planète préférée du projet. Sa classe entière admire la maquette suspendue au plafond.","question":"Quelle est la planète préférée de Louis dans son projet ?","options":["Mars","Vénus","Neptune","Mercure"],"answer":"Mars"},
      {"text":"Victoria aide son papi à nourrir les canards du parc chaque dimanche matin avec des grains spéciaux. Un canard boiteux s'approche toujours en premier, plus lentement que les autres. Victoria lui donne une portion supplémentaire de grains en cachette. Son papi sourit en la voyant si généreuse envers l'animal.","question":"Quel canard s'approche toujours en premier ?","options":["Le canard boiteux","Le plus gros canard","Le canard blanc","Le plus jeune canard"],"answer":"Le canard boiteux"},
      {"text":"Benjamin fabrique un herbier sonore pour son projet de musique en enregistrant le bruissement de différentes feuilles. Il enregistre le bruit des feuilles d'érable, de chêne et de bouleau. Il fait ensuite écouter ses enregistrements à sa classe les yeux fermés. Ses camarades doivent deviner quel arbre correspond à chaque son.","question":"Combien de sortes de feuilles Benjamin enregistre-t-il ?","options":["Trois","Deux","Quatre","Cinq"],"answer":"Trois"},
      {"text":"Ariane trouve un vieux journal intime caché dans un tiroir secret de son nouveau bureau. Il appartenait à une fillette qui vivait dans la même maison il y a cent ans. Ariane lit avec émerveillement les histoires de cette autre époque. Elle décide de commencer elle aussi son propre journal intime.","question":"À qui appartenait le journal intime trouvé par Ariane ?","options":["Une fillette qui vivait dans la maison il y a cent ans","Sa grand-mère","Une voisine","Sa maman quand elle était petite"],"answer":"Une fillette qui vivait dans la maison il y a cent ans"},
      {"text":"Émilie participe à un concours de cerfs-volants sur la plage avec son papa un jour venteux. Leur cerf-volant en forme d'aigle vole plus haut que tous les autres concurrents. Le juge chronomètre chaque vol avec un petit sifflet. Émilie et son papa remportent finalement le ruban du vol le plus long.","question":"En quelle forme est le cerf-volant d'Émilie et de son papa ?","options":["Un aigle","Un dragon","Une étoile","Un poisson"],"answer":"Un aigle"}
    ],
    science: [
      {"text":"Quand tu manges, la nourriture descend dans ton estomac par un tube appelé l'œsophage. L'estomac produit des sucs qui aident à digérer les aliments. Ce processus peut prendre plusieurs heures.","question":"Comment s'appelle le tube qui transporte la nourriture vers l'estomac ?","options":["L'œsophage","L'intestin","Le foie","Le poumon"],"answer":"L'œsophage"},
      {"text":"Le cœur est un muscle qui pompe le sang dans tout le corps. Il bat environ 100 000 fois par jour. Le sang transporte l'oxygène et les nutriments vers toutes les parties du corps.","question":"Combien de fois le cœur bat-il environ chaque jour ?","options":["100 000 fois","1 000 fois","10 000 fois","1 000 000 fois"],"answer":"100 000 fois"},
      {"text":"Les poumons servent à respirer. Quand tu inspires, l'air entre dans tes poumons et l'oxygène passe dans ton sang. Quand tu expires, ton corps rejette le gaz carbonique.","question":"Que fait le corps quand tu expires ?","options":["Il rejette le gaz carbonique","Il absorbe de l'eau","Il digère la nourriture","Il fabrique du sang"],"answer":"Il rejette le gaz carbonique"},
      {"text":"Un adulte possède 206 os dans son squelette. Les os soutiennent le corps et protègent les organes importants comme le cœur et le cerveau. Le squelette permet aussi au corps de bouger.","question":"Combien d'os un adulte a-t-il dans son squelette ?","options":["206","150","300","50"],"answer":"206"},
      {"text":"Les muscles sont attachés aux os par des cordes solides appelées tendons. Quand un muscle se contracte, il tire sur l'os et le corps bouge. Le corps humain compte plus de 600 muscles.","question":"Comment s'appellent les cordes qui attachent les muscles aux os ?","options":["Les tendons","Les nerfs","Les veines","Les cartilages"],"answer":"Les tendons"},
      {"text":"La peau est le plus grand organe du corps humain. Elle protège l'intérieur du corps contre les microbes et les blessures. La peau aide aussi à contrôler la température du corps.","question":"Quel est le plus grand organe du corps humain ?","options":["La peau","Le foie","Le cœur","Le cerveau"],"answer":"La peau"},
      {"text":"Le cerveau contrôle presque tout ce que fait le corps, comme penser, bouger et ressentir. Il envoie des messages au reste du corps grâce à des nerfs. Le cerveau est protégé par le crâne.","question":"Qu'est-ce qui protège le cerveau ?","options":["Le crâne","La peau","Les côtes","Les muscles"],"answer":"Le crâne"},
      {"text":"Les yeux permettent de voir la lumière et les couleurs. La pupille est le petit trou noir au centre de l'œil qui laisse entrer la lumière. Dans le noir, la pupille s'agrandit pour capter plus de lumière.","question":"Que fait la pupille dans le noir ?","options":["Elle s'agrandit","Elle rapetisse","Elle change de couleur","Elle disparaît"],"answer":"Elle s'agrandit"},
      {"text":"Les oreilles captent les sons et les envoient au cerveau. À l'intérieur de l'oreille, de minuscules os font vibrer un liquide. Les oreilles nous aident aussi à garder notre équilibre.","question":"En plus d'entendre, à quoi servent aussi les oreilles ?","options":["À garder l'équilibre","À sentir les odeurs","À goûter les aliments","À voir la lumière"],"answer":"À garder l'équilibre"},
      {"text":"La langue est couverte de petites bosses appelées papilles gustatives. Elles permettent de goûter les saveurs sucrées, salées, acides et amères. La langue aide aussi à parler et à avaler.","question":"Comment s'appellent les petites bosses sur la langue ?","options":["Les papilles gustatives","Les alvéoles","Les globules","Les follicules"],"answer":"Les papilles gustatives"},
      {"text":"Le nez sert à sentir les odeurs et à filtrer l'air qu'on respire. De petits poils à l'intérieur du nez arrêtent la poussière avant qu'elle entre dans les poumons. L'odorat aide aussi à goûter la nourriture.","question":"Que font les petits poils à l'intérieur du nez ?","options":["Ils arrêtent la poussière","Ils produisent des sons","Ils goûtent les aliments","Ils réchauffent le sang"],"answer":"Ils arrêtent la poussière"},
      {"text":"La peau contient des milliers de petits capteurs qui envoient des messages au cerveau. Grâce à eux, on sent le chaud, le froid, la douleur et les textures. Le bout des doigts est une des parties les plus sensibles du corps.","question":"Quelle partie du corps est parmi les plus sensibles au toucher ?","options":["Le bout des doigts","Le talon","Le coude","Le dos"],"answer":"Le bout des doigts"},
      {"text":"Les enfants ont environ 20 dents de lait, qui tombent une à une pour laisser place aux dents d'adulte. Les dents servent à mâcher et à couper les aliments. Il existe plusieurs types de dents, comme les incisives et les molaires.","question":"Combien de dents de lait un enfant a-t-il environ ?","options":["20","32","10","50"],"answer":"20"},
      {"text":"Pendant le sommeil, le corps se repose et le cerveau range les souvenirs de la journée. Les enfants ont besoin d'environ 10 heures de sommeil chaque nuit pour bien grandir. Le manque de sommeil peut rendre fatigué et irritable.","question":"Que fait le cerveau pendant le sommeil ?","options":["Il range les souvenirs","Il arrête de fonctionner","Il fabrique des os","Il digère la nourriture"],"answer":"Il range les souvenirs"},
      {"text":"Quand on fait de l'exercice, le cœur bat plus vite pour envoyer plus de sang aux muscles. Les muscles ont besoin de plus d'oxygène quand ils travaillent fort. C'est pourquoi on respire aussi plus vite après avoir couru.","question":"Pourquoi le cœur bat-il plus vite pendant l'exercice ?","options":["Pour envoyer plus de sang aux muscles","Pour refroidir le corps","Pour digérer la nourriture","Pour aider à voir"],"answer":"Pour envoyer plus de sang aux muscles"},
      {"text":"Certains animaux, comme l'ours, dorment tout l'hiver : c'est ce qu'on appelle l'hibernation. Avant l'hiver, l'ours mange beaucoup pour faire des réserves de graisse. Pendant l'hibernation, son cœur bat très lentement pour économiser de l'énergie.","question":"Que fait l'ours avant l'hiver pour se préparer à l'hibernation ?","options":["Il mange beaucoup","Il migre vers le sud","Il perd son pelage","Il construit un nid"],"answer":"Il mange beaucoup"},
      {"text":"Chaque automne, certains oiseaux comme les oies quittent le Québec pour voler vers des régions plus chaudes. Ce long voyage s'appelle la migration. Les oiseaux reviennent au printemps quand le temps se réchauffe.","question":"Comment s'appelle le long voyage que font les oies en automne ?","options":["La migration","L'hibernation","La métamorphose","La pollinisation"],"answer":"La migration"},
      {"text":"Le papillon commence sa vie comme un œuf, puis devient une chenille qui mange beaucoup de feuilles. Ensuite, la chenille s'enferme dans une chrysalide. À l'intérieur, elle se transforme en papillon adulte.","question":"Que fait la chenille avant de se transformer en papillon ?","options":["Elle s'enferme dans une chrysalide","Elle pond un œuf","Elle hiberne dans le sol","Elle tisse une toile"],"answer":"Elle s'enferme dans une chrysalide"},
      {"text":"La grenouille commence sa vie dans l'eau sous forme d'œuf, puis devient un têtard qui respire avec des branchies. Le têtard grandit et développe des pattes. À la fin, il perd sa queue et devient une grenouille adulte qui peut vivre sur terre.","question":"Avec quoi le têtard respire-t-il au début de sa vie ?","options":["Des branchies","Des poumons","La peau","Des narines"],"answer":"Des branchies"},
      {"text":"Dans une chaîne alimentaire, l'herbe est mangée par le lapin, et le lapin est mangé par le renard. L'énergie du soleil passe ainsi d'un être vivant à l'autre. Chaque animal dépend d'un autre pour se nourrir.","question":"Qui mange l'herbe dans cette chaîne alimentaire ?","options":["Le lapin","Le renard","Le soleil","L'oiseau"],"answer":"Le lapin"},
      {"text":"Le caméléon peut changer la couleur de sa peau pour se cacher des prédateurs ou pour communiquer. Ce changement de couleur s'appelle le camouflage. Le caméléon a aussi des yeux qui bougent chacun de leur côté.","question":"Pourquoi le caméléon change-t-il la couleur de sa peau ?","options":["Pour se cacher des prédateurs","Pour attirer la pluie","Pour respirer sous l'eau","Pour grandir plus vite"],"answer":"Pour se cacher des prédateurs"},
      {"text":"L'ours polaire a une épaisse fourrure blanche et une couche de graisse sous la peau. Ces deux choses le protègent du froid extrême de l'Arctique. Sa fourrure blanche l'aide aussi à se camoufler dans la neige.","question":"Que fait la fourrure blanche de l'ours polaire, en plus de le réchauffer ?","options":["Elle le camoufle dans la neige","Elle le rend plus rapide","Elle attire les poissons","Elle le fait flotter"],"answer":"Elle le camoufle dans la neige"},
      {"text":"Le chameau vit dans le désert où il fait très chaud et où l'eau est rare. Sa bosse ne contient pas d'eau, mais de la graisse qui lui sert de réserve d'énergie. Le chameau peut survivre plusieurs jours sans boire.","question":"Qu'est-ce que la bosse du chameau contient réellement ?","options":["De la graisse","De l'eau","De l'air","Du sable"],"answer":"De la graisse"},
      {"text":"Les poissons respirent grâce à des branchies, situées de chaque côté de leur tête. L'eau passe à travers les branchies, qui absorbent l'oxygène dissous dans l'eau. C'est très différent des poumons des humains.","question":"Où sont situées les branchies des poissons ?","options":["De chaque côté de la tête","Sous la queue","Dans le ventre","Sur le dos"],"answer":"De chaque côté de la tête"},
      {"text":"Le hibou est un animal nocturne, ce qui veut dire qu'il est actif la nuit. Ses grands yeux lui permettent de bien voir dans le noir. Le hibou peut aussi tourner sa tête presque à l'envers pour repérer ses proies.","question":"Que veut dire le mot « nocturne » pour le hibou ?","options":["Qu'il est actif la nuit","Qu'il vole très haut","Qu'il vit dans l'eau","Qu'il mange des plantes"],"answer":"Qu'il est actif la nuit"},
      {"text":"Contrairement aux insectes, les araignées ont huit pattes au lieu de six. Elles n'ont pas non plus d'antennes. Beaucoup d'araignées tissent des toiles pour attraper leur nourriture.","question":"Combien de pattes une araignée a-t-elle ?","options":["Huit","Six","Dix","Quatre"],"answer":"Huit"},
      {"text":"Les fourmis vivent en grands groupes appelés colonies, où chaque fourmi a un rôle précis. La reine pond les œufs pendant que les autres fourmis cherchent de la nourriture. Une colonie peut compter des milliers de fourmis.","question":"Quel est le rôle de la reine dans une colonie de fourmis ?","options":["Pondre les œufs","Chercher la nourriture","Construire le nid","Défendre la colonie"],"answer":"Pondre les œufs"},
      {"text":"En volant de fleur en fleur pour récolter le nectar, les abeilles transportent du pollen. Ce transport aide les plantes à se reproduire : c'est la pollinisation. Sans les abeilles, beaucoup de plantes auraient du mal à produire des fruits.","question":"Qu'est-ce que les abeilles transportent en volant de fleur en fleur ?","options":["Du pollen","De l'eau","Des graines","Des feuilles"],"answer":"Du pollen"},
      {"text":"L'éléphant d'Afrique est le plus gros animal terrestre de la planète. Il utilise sa trompe pour boire, manger et même se doucher. Un éléphant adulte peut manger plus de 100 kilogrammes de nourriture par jour.","question":"À quoi sert la trompe de l'éléphant ?","options":["À boire, manger et se doucher","À voler","À creuser des tunnels","À nager sous l'eau"],"answer":"À boire, manger et se doucher"},
      {"text":"La baleine bleue est le plus gros animal qui ait jamais vécu sur Terre, même plus gros que les dinosaures. C'est un mammifère, donc elle doit remonter à la surface pour respirer de l'air. Elle se nourrit surtout de minuscules crevettes appelées krill.","question":"De quoi la baleine bleue se nourrit-elle surtout ?","options":["De krill","De phoques","De coraux","De méduses"],"answer":"De krill"},
      {"text":"Les dauphins utilisent des sons pour se déplacer et chasser dans l'eau, même quand elle est trouble. Ce système s'appelle l'écholocalisation. Les sons rebondissent sur les objets et reviennent aux dauphins, qui savent alors où se trouvent les choses autour d'eux.","question":"Comment s'appelle le système que les dauphins utilisent pour se repérer avec des sons ?","options":["L'écholocalisation","La photosynthèse","La migration","L'hibernation"],"answer":"L'écholocalisation"},
      {"text":"Les manchots ne peuvent pas voler, mais ce sont d'excellents nageurs. Leurs ailes se sont transformées en nageoires au fil du temps. Une épaisse couche de graisse les protège du froid intense de l'Antarctique.","question":"En quoi les ailes des manchots se sont-elles transformées ?","options":["En nageoires","En pattes","En bec","En plumes légères"],"answer":"En nageoires"},
      {"text":"La pieuvre a huit bras couverts de ventouses qui l'aident à s'agripper et à goûter. Quand elle se sent menacée, elle peut libérer un nuage d'encre pour s'échapper. La pieuvre peut aussi changer de couleur pour se camoufler.","question":"Que libère la pieuvre quand elle se sent menacée ?","options":["Un nuage d'encre","Une bulle d'air","Un jet d'eau salée","Une décharge électrique"],"answer":"Un nuage d'encre"},
      {"text":"Les serpents n'ont pas de pattes et se déplacent en ondulant leur corps. Leur peau est couverte d'écailles. Certains serpents avalent leurs proies en entier, sans les mâcher.","question":"Comment les serpents avalent-ils souvent leurs proies ?","options":["En entier, sans les mâcher","En les coupant en morceaux","En les faisant cuire au soleil","En les mâchant lentement"],"answer":"En entier, sans les mâcher"},
      {"text":"La carapace de la tortue est faite d'os recouverts d'une matière dure, un peu comme nos ongles. Cette carapace fait partie de son squelette : la tortue ne peut pas en sortir. Elle protège la tortue contre les prédateurs.","question":"De quoi la carapace de la tortue est-elle faite ?","options":["D'os recouverts d'une matière dure","De bois","De plumes serrées","De sable durci"],"answer":"D'os recouverts d'une matière dure"},
      {"text":"Les plantes fabriquent leur propre nourriture grâce à un processus appelé photosynthèse. Elles utilisent la lumière du soleil, l'eau et le gaz carbonique de l'air pour produire du sucre. En même temps, elles libèrent de l'oxygène dans l'air.","question":"Que libèrent les plantes dans l'air pendant la photosynthèse ?","options":["De l'oxygène","Du gaz carbonique","De la vapeur d'eau salée","De l'azote"],"answer":"De l'oxygène"},
      {"text":"Quand une graine reçoit assez d'eau, de chaleur et d'air, elle commence à germer. Une petite racine sort en premier pour aller chercher l'eau dans le sol. Ensuite, une petite tige pousse vers le haut, en direction de la lumière.","question":"Qu'est-ce qui sort en premier quand une graine germe ?","options":["Une petite racine","Une fleur","Un fruit","Une feuille verte"],"answer":"Une petite racine"},
      {"text":"Les racines d'une plante poussent sous la terre et servent à plusieurs choses importantes. Elles absorbent l'eau et les minéraux du sol, et elles retiennent aussi la plante bien ancrée dans la terre. Certaines racines, comme la carotte, servent de réserve de nourriture.","question":"Que font les racines en plus d'absorber l'eau ?","options":["Elles ancrent la plante dans le sol","Elles produisent des fleurs","Elles attirent les insectes","Elles fabriquent de l'oxygène"],"answer":"Elles ancrent la plante dans le sol"},
      {"text":"Les feuilles des plantes sont vertes à cause d'une substance appelée chlorophylle. La chlorophylle capte la lumière du soleil pour aider la plante à fabriquer sa nourriture. À l'automne, certaines feuilles perdent leur chlorophylle et changent de couleur.","question":"Pourquoi les feuilles sont-elles habituellement vertes ?","options":["À cause de la chlorophylle","À cause de l'eau","À cause du sable","À cause du sucre"],"answer":"À cause de la chlorophylle"},
      {"text":"Le pollen est une fine poussière produite par les fleurs. Quand le pollen d'une fleur se rend jusqu'à une autre fleur de la même espèce, cela permet la formation de graines. Le vent et les insectes aident souvent à transporter le pollen.","question":"Qu'est-ce que le transport du pollen permet aux fleurs de former ?","options":["Des graines","Des racines","Des épines","Des nuages"],"answer":"Des graines"},
      {"text":"Chaque année, un arbre ajoute un nouvel anneau de bois à l'intérieur de son tronc. En comptant ces anneaux sur une souche coupée, on peut savoir l'âge de l'arbre. Les anneaux plus larges indiquent souvent une année où l'arbre a bien poussé.","question":"Comment peut-on savoir l'âge d'un arbre coupé ?","options":["En comptant ses anneaux","En mesurant ses feuilles","En pesant son tronc","En regardant ses racines"],"answer":"En comptant ses anneaux"},
      {"text":"Les pétales colorés des fleurs servent à attirer les insectes comme les abeilles et les papillons. Ces couleurs vives agissent un peu comme une affiche publicitaire. Certaines fleurs dégagent aussi un parfum sucré pour attirer encore plus d'insectes.","question":"À quoi servent les couleurs vives des pétales ?","options":["À attirer les insectes","À se protéger du froid","À absorber l'eau de pluie","À repousser les oiseaux"],"answer":"À attirer les insectes"},
      {"text":"Un fruit se forme à partir de la fleur d'une plante après la pollinisation. À l'intérieur du fruit se trouvent les graines, qui pourront donner naissance à de nouvelles plantes. Manger un fruit et jeter ses graines par terre peut aider à disperser l'espèce.","question":"Que trouve-t-on à l'intérieur d'un fruit ?","options":["Des graines","Des racines","Du pollen sec","Des épines"],"answer":"Des graines"},
      {"text":"Les arbres feuillus perdent leurs feuilles chaque automne pour économiser de l'énergie durant l'hiver. Avant de tomber, les feuilles changent de couleur parce que la chlorophylle verte disparaît. Cela laisse apparaître des couleurs jaunes, oranges et rouges déjà présentes dans la feuille.","question":"Pourquoi les feuilles changent-elles de couleur à l'automne ?","options":["Parce que la chlorophylle disparaît","Parce qu'il pleut plus","Parce que le vent les colore","Parce que les racines gèlent"],"answer":"Parce que la chlorophylle disparaît"},
      {"text":"Le cactus vit dans le désert, où il pleut très rarement. Sa tige épaisse lui permet de stocker de grandes quantités d'eau pour les périodes sèches. Ses épines remplacent ses feuilles, ce qui limite la perte d'eau par évaporation.","question":"Pourquoi le cactus a-t-il une tige épaisse ?","options":["Pour stocker de l'eau","Pour attirer les insectes","Pour produire de l'ombre","Pour pousser plus vite"],"answer":"Pour stocker de l'eau"},
      {"text":"La dionée attrape-mouche est une plante carnivore qui capture de petits insectes. Quand un insecte touche les poils sensibles à l'intérieur de ses feuilles, celles-ci se referment rapidement. La plante digère ensuite l'insecte pour obtenir des nutriments.","question":"Que se passe-t-il quand un insecte touche les poils sensibles de la plante ?","options":["Les feuilles se referment","La plante change de couleur","La plante fleurit","Les racines s'allongent"],"answer":"Les feuilles se referment"},
      {"text":"Pour bien grandir, une plante a besoin de lumière, d'eau, d'air et de nutriments présents dans le sol. Si l'un de ces éléments manque, la plante peut avoir de la difficulté à pousser ou même mourir. C'est pourquoi il faut arroser les plantes régulièrement et leur donner de la lumière.","question":"Que peut-il arriver à une plante si un élément essentiel lui manque ?","options":["Elle peut avoir de la difficulté à pousser","Elle change d'espèce","Elle devient plus grande","Elle produit plus de fruits"],"answer":"Elle peut avoir de la difficulté à pousser"},
      {"text":"Le Soleil est une étoile, une énorme boule de gaz brûlant qui produit de la lumière et de la chaleur. Il est situé au centre de notre système solaire. Toutes les planètes, dont la Terre, tournent autour de lui.","question":"Qu'est-ce que le Soleil, exactement ?","options":["Une étoile","Une planète","Une lune","Un astéroïde"],"answer":"Une étoile"},
      {"text":"La Terre tourne sur elle-même comme une toupie, un tour complet prenant environ 24 heures. C'est ce mouvement qui crée le jour et la nuit. La partie de la Terre qui fait face au Soleil vit le jour, tandis que l'autre côté est dans la nuit.","question":"Combien de temps la Terre met-elle pour faire un tour complet sur elle-même ?","options":["Environ 24 heures","Environ 12 heures","Environ 1 semaine","Environ 1 mois"],"answer":"Environ 24 heures"},
      {"text":"En plus de tourner sur elle-même, la Terre tourne aussi autour du Soleil. Ce grand tour prend environ 365 jours, ce qui correspond à une année. C'est ce mouvement autour du Soleil qui, combiné à l'inclinaison de la Terre, crée les saisons.","question":"Combien de temps prend le tour complet de la Terre autour du Soleil ?","options":["Environ 365 jours","Environ 30 jours","Environ 24 heures","Environ 100 jours"],"answer":"Environ 365 jours"},
      {"text":"La forme de la Lune semble changer dans le ciel au fil du mois : c'est ce qu'on appelle les phases de la Lune. On peut voir une pleine lune, un croissant de lune ou même aucune lune visible. Ces phases se répètent environ tous les 29 jours.","question":"Comment s'appelle le changement d'apparence de la Lune au fil du mois ?","options":["Les phases de la Lune","L'éclipse","La rotation solaire","La gravité lunaire"],"answer":"Les phases de la Lune"},
      {"text":"La Lune ne produit pas sa propre lumière. Ce que l'on voit briller dans le ciel la nuit est en fait la lumière du Soleil qui se reflète sur sa surface. Sans le Soleil, la Lune serait complètement sombre.","question":"D'où vient la lumière que l'on voit sur la Lune ?","options":["Du Soleil, qui se reflète sur elle","De la Lune elle-même","Des étoiles voisines","Des océans terrestres"],"answer":"Du Soleil, qui se reflète sur elle"},
      {"text":"Notre système solaire compte huit planètes qui tournent autour du Soleil. En partant du Soleil, on trouve Mercure, Vénus, la Terre, Mars, Jupiter, Saturne, Uranus et Neptune. Chaque planète a une taille et des caractéristiques différentes.","question":"Combien de planètes composent notre système solaire ?","options":["Huit","Six","Dix","Douze"],"answer":"Huit"},
      {"text":"Mars est surnommée la planète rouge à cause de la couleur de son sol, riche en fer rouillé. C'est la quatrième planète en partant du Soleil. Des robots envoyés par les scientifiques explorent sa surface pour chercher des traces d'eau ancienne.","question":"Pourquoi Mars est-elle surnommée la planète rouge ?","options":["À cause de la couleur de son sol","À cause de ses anneaux","À cause de sa chaleur","À cause de ses nuages"],"answer":"À cause de la couleur de son sol"},
      {"text":"Jupiter est la plus grosse planète de notre système solaire. Elle est si grande que plus de 1 300 planètes comme la Terre pourraient tenir à l'intérieur. Jupiter est surtout composée de gaz, sans surface solide comme la Terre.","question":"Quelle est la plus grosse planète du système solaire ?","options":["Jupiter","Mars","Vénus","Saturne"],"answer":"Jupiter"},
      {"text":"Saturne est facilement reconnaissable grâce à ses grands anneaux, formés de morceaux de glace et de roche. Ces anneaux tournent autour de la planète mais ne la touchent pas. Saturne est la deuxième plus grosse planète du système solaire, après Jupiter.","question":"De quoi sont formés les anneaux de Saturne ?","options":["De glace et de roche","De gaz coloré","De sable chaud","De métal liquide"],"answer":"De glace et de roche"},
      {"text":"Les étoiles que l'on voit la nuit semblent scintiller à cause de l'air qui bouge dans l'atmosphère terrestre. En réalité, les étoiles sont extrêmement loin de la Terre, beaucoup plus loin que le Soleil. Certaines des étoiles qu'on observe n'existent peut-être même plus.","question":"Pourquoi les étoiles semblent-elles scintiller ?","options":["À cause de l'air qui bouge dans l'atmosphère","À cause de leur couleur","À cause de la Lune","À cause du vent solaire"],"answer":"À cause de l'air qui bouge dans l'atmosphère"},
      {"text":"La gravité est une force invisible qui attire les objets vers le centre de la Terre. C'est elle qui fait que les objets tombent au lieu de flotter dans les airs. Sans la gravité, tout le monde flotterait, y compris les humains.","question":"Que ferait-on sans la gravité, selon le texte ?","options":["On flotterait","On courrait plus vite","On grandirait plus","On aurait plus chaud"],"answer":"On flotterait"},
      {"text":"Dans la Station spatiale internationale, les astronautes flottent parce qu'ils sont en état d'apesanteur. Ils doivent attacher leurs objets pour qu'ils ne s'envolent pas dans la cabine. Même dormir se fait attaché, pour ne pas flotter partout durant la nuit.","question":"Pourquoi les astronautes doivent-ils attacher leurs objets ?","options":["Pour qu'ils ne s'envolent pas","Pour les garder au chaud","Pour les protéger du Soleil","Pour les nettoyer plus facilement"],"answer":"Pour qu'ils ne s'envolent pas"},
      {"text":"Sous l'effet de la chaleur du Soleil, l'eau des lacs et des océans se transforme en vapeur et monte dans le ciel. Ce phénomène s'appelle l'évaporation. C'est la première étape du cycle de l'eau.","question":"Comment s'appelle la transformation de l'eau en vapeur sous l'effet du Soleil ?","options":["L'évaporation","La condensation","La précipitation","La sublimation"],"answer":"L'évaporation"},
      {"text":"En montant dans le ciel, la vapeur d'eau se refroidit et se transforme en minuscules gouttelettes qui forment les nuages. Ce phénomène s'appelle la condensation. Quand les gouttelettes deviennent trop lourdes, elles retombent sous forme de pluie.","question":"Que forment les gouttelettes d'eau quand elles se rassemblent dans le ciel ?","options":["Des nuages","Des arcs-en-ciel","Des vents","Des vagues"],"answer":"Des nuages"},
      {"text":"La pluie tombe quand les gouttes d'eau dans les nuages deviennent trop lourdes pour rester dans les airs. Ce phénomène fait partie du cycle de l'eau et permet d'arroser les plantes. L'eau de pluie retourne ensuite dans les rivières, les lacs et les océans.","question":"Pourquoi la pluie tombe-t-elle des nuages ?","options":["Parce que les gouttes deviennent trop lourdes","Parce que le vent les pousse","Parce que le Soleil les fait fondre","Parce que les nuages explosent"],"answer":"Parce que les gouttes deviennent trop lourdes"},
      {"text":"La neige se forme quand la vapeur d'eau dans les nuages se transforme directement en minuscules cristaux de glace, dans l'air très froid. Chaque flocon de neige a une forme unique à six côtés. La neige tombe surtout quand la température est proche ou sous 0 degré Celsius.","question":"Combien de côtés un flocon de neige a-t-il habituellement ?","options":["Six","Quatre","Huit","Trois"],"answer":"Six"},
      {"text":"Les saisons changent au cours de l'année à cause de l'inclinaison de la Terre sur son axe. Quand l'hémisphère Nord penche vers le Soleil, c'est l'été là-bas, et l'hiver dans l'hémisphère Sud. Cette inclinaison reste presque la même toute l'année, mais la position de la Terre autour du Soleil change.","question":"Qu'est-ce qui cause le changement des saisons ?","options":["L'inclinaison de la Terre","La vitesse du vent","La couleur du ciel","La distance de la Lune"],"answer":"L'inclinaison de la Terre"},
      {"text":"L'éclair est une décharge électrique géante qui se produit dans les nuages pendant un orage. Le tonnerre est le bruit causé par cette décharge qui chauffe l'air très rapidement. On voit l'éclair avant d'entendre le tonnerre parce que la lumière voyage plus vite que le son.","question":"Pourquoi voit-on l'éclair avant d'entendre le tonnerre ?","options":["Parce que la lumière voyage plus vite que le son","Parce que le tonnerre vient de plus loin","Parce que le son est plus fort","Parce que les nuages bloquent le bruit"],"answer":"Parce que la lumière voyage plus vite que le son"},
      {"text":"Un arc-en-ciel apparaît quand la lumière du Soleil traverse des gouttes de pluie dans l'air. La lumière se courbe et se sépare en plusieurs couleurs, comme le rouge, l'orange et le violet. C'est pourquoi on voit souvent un arc-en-ciel juste après une averse, quand le Soleil revient.","question":"Que fait la lumière du Soleil en traversant les gouttes de pluie ?","options":["Elle se sépare en plusieurs couleurs","Elle devient plus chaude","Elle se transforme en vent","Elle disparaît complètement"],"answer":"Elle se sépare en plusieurs couleurs"},
      {"text":"Le vent est causé par le déplacement de l'air, souvent parce que l'air chaud monte et l'air froid prend sa place. Plus la différence de température est grande, plus le vent peut être fort. Le vent peut transporter des nuages, des graines et même du sable.","question":"Qu'est-ce qui cause le vent, selon le texte ?","options":["Le déplacement de l'air","La rotation de la Lune","La chaleur du sol seulement","Les vagues de l'océan"],"answer":"Le déplacement de l'air"},
      {"text":"Il existe plusieurs types de nuages dans le ciel. Les cumulus ressemblent à de gros flocons de coton et annoncent souvent du beau temps. Les nuages gris et épais, appelés nimbus, annoncent plutôt de la pluie.","question":"À quoi ressemblent les nuages appelés cumulus ?","options":["À de gros flocons de coton","À de longues lignes fines","À des vagues grises","À des tourbillons noirs"],"answer":"À de gros flocons de coton"},
      {"text":"Le brouillard est en fait un nuage qui se forme tout près du sol, souvent tôt le matin. Il apparaît quand l'air près du sol se refroidit rapidement et que la vapeur d'eau se condense. Le brouillard peut rendre la conduite difficile parce qu'il réduit la visibilité.","question":"Où se forme le brouillard, contrairement aux autres nuages ?","options":["Tout près du sol","Très haut dans le ciel","Seulement au-dessus des océans","Seulement en hiver"],"answer":"Tout près du sol"},
      {"text":"La glace est de l'eau à l'état solide. Quand elle reçoit de la chaleur, elle fond et devient liquide. Si on continue à chauffer l'eau liquide très fort, elle finit par se transformer en vapeur, un gaz.","question":"Que devient la glace quand elle reçoit de la chaleur ?","options":["Elle fond et devient liquide","Elle devient plus dure","Elle se transforme en roche","Elle rapetisse sans fondre"],"answer":"Elle fond et devient liquide"},
      {"text":"L'eau se transforme en glace lorsque sa température descend à 0 degré Celsius. C'est ce qu'on appelle le point de congélation. En bas de cette température, l'eau reste habituellement gelée.","question":"À quelle température l'eau gèle-t-elle ?","options":["0 degré Celsius","10 degrés Celsius","-50 degrés Celsius","100 degrés Celsius"],"answer":"0 degré Celsius"},
      {"text":"Un aimant attire les objets en fer ou en acier, mais pas le bois ou le plastique. Chaque aimant a deux pôles, un pôle nord et un pôle sud. Deux pôles semblables se repoussent, tandis que deux pôles différents s'attirent.","question":"Que se passe-t-il quand on approche deux pôles semblables d'aimants ?","options":["Ils se repoussent","Ils s'attirent fortement","Ils fondent","Ils changent de couleur"],"answer":"Ils se repoussent"},
      {"text":"La lumière voyage toujours en ligne droite. Quand un objet bloque son passage, il empêche la lumière de continuer et crée une ombre de l'autre côté. Plus un objet est proche de la source de lumière, plus son ombre est grande.","question":"Que crée un objet qui bloque le passage de la lumière ?","options":["Une ombre","Un arc-en-ciel","Un écho","Un aimant"],"answer":"Une ombre"},
      {"text":"Le son est produit par des vibrations qui voyagent dans l'air jusqu'à nos oreilles. Quand on pince une corde de guitare, elle vibre très vite et produit un son. Le son voyage aussi dans l'eau, et même plus vite que dans l'air.","question":"Qu'est-ce qui produit le son ?","options":["Des vibrations","La lumière","La chaleur","La gravité"],"answer":"Des vibrations"},
      {"text":"Un objet flotte ou coule dans l'eau selon sa densité. Un objet léger pour sa taille, comme un morceau de bois, flotte facilement. Un objet lourd pour sa taille, comme une pierre, coule au fond.","question":"Pourquoi un morceau de bois flotte-t-il facilement ?","options":["Parce qu'il est léger pour sa taille","Parce qu'il est chaud","Parce qu'il est rond","Parce qu'il est mouillé"],"answer":"Parce qu'il est léger pour sa taille"},
      {"text":"Si on lâche une balle dans les airs, elle tombe toujours vers le sol à cause de la gravité. Cette force invisible attire tous les objets vers le centre de la Terre. Sans la gravité, les objets resteraient flotter là où on les lâche.","question":"Vers où la gravité attire-t-elle les objets ?","options":["Vers le centre de la Terre","Vers le Soleil","Vers la Lune","Vers le ciel"],"answer":"Vers le centre de la Terre"},
      {"text":"La friction est une force qui ralentit le mouvement quand deux surfaces se frottent l'une contre l'autre. C'est grâce à la friction entre nos souliers et le sol qu'on ne glisse pas en marchant. Sur la glace, il y a moins de friction, ce qui rend la marche plus difficile.","question":"Pourquoi est-il plus difficile de marcher sur la glace ?","options":["Parce qu'il y a moins de friction","Parce qu'il fait plus froid","Parce que la glace est transparente","Parce que la glace est plus lourde"],"answer":"Parce qu'il y a moins de friction"},
      {"text":"Pour qu'une ampoule s'allume, l'électricité doit circuler dans un chemin complet appelé circuit. Si le circuit est coupé, même à un seul endroit, le courant ne peut plus passer et l'ampoule s'éteint. Les fils électriques sont souvent faits de cuivre, un métal qui laisse bien passer l'électricité.","question":"Que se passe-t-il si un circuit électrique est coupé ?","options":["Le courant ne peut plus passer","L'ampoule devient plus brillante","Le fil change de couleur","Le courant double de force"],"answer":"Le courant ne peut plus passer"},
      {"text":"Le rouge, le bleu et le jaune sont appelés les couleurs primaires en peinture. En mélangeant deux couleurs primaires ensemble, on obtient une nouvelle couleur, appelée couleur secondaire. Par exemple, le bleu et le jaune mélangés donnent du vert.","question":"Quelle couleur obtient-on en mélangeant du bleu et du jaune ?","options":["Du vert","Du violet","De l'orange","Du brun"],"answer":"Du vert"},
      {"text":"La matière qui nous entoure existe sous trois états principaux : solide, liquide et gaz. Un glaçon est solide, l'eau qui coule du robinet est liquide, et la vapeur qui s'échappe d'une bouilloire est un gaz. Un même liquide, comme l'eau, peut passer d'un état à l'autre selon la température.","question":"Quel est l'état de l'eau qui coule du robinet ?","options":["Liquide","Solide","Gazeux","Aucun de ces états"],"answer":"Liquide"},
      {"text":"Contrairement à la plupart des solides, la glace flotte sur l'eau liquide au lieu de couler. Cela se produit parce que la glace est moins dense que l'eau liquide. C'est pourquoi les icebergs flottent dans l'océan, avec seulement une petite partie visible à la surface.","question":"Pourquoi la glace flotte-t-elle sur l'eau ?","options":["Parce qu'elle est moins dense que l'eau liquide","Parce qu'elle est plus chaude","Parce qu'elle est transparente","Parce qu'elle est salée"],"answer":"Parce qu'elle est moins dense que l'eau liquide"},
      {"text":"Quand le fer reste longtemps en contact avec l'eau et l'air, il peut développer de la rouille, une matière orangée et fragile. Ce phénomène s'appelle l'oxydation. C'est pourquoi on protège souvent le métal avec de la peinture pour éviter qu'il rouille.","question":"Comment s'appelle le phénomène qui fait rouiller le fer ?","options":["L'oxydation","L'évaporation","La combustion","La photosynthèse"],"answer":"L'oxydation"},
      {"text":"Quand on mélange du bicarbonate de soude avec du vinaigre, un liquide pétillant se forme et produit beaucoup de petites bulles. Ces bulles sont en fait du gaz carbonique créé par la réaction chimique entre les deux ingrédients. C'est une expérience populaire pour observer une réaction chimique en toute sécurité.","question":"Que produisent les bulles formées quand on mélange du bicarbonate de soude et du vinaigre ?","options":["Du gaz carbonique","De l'oxygène pur","De la vapeur d'eau","De l'azote liquide"],"answer":"Du gaz carbonique"},
      {"text":"L'air que nous respirons n'est pas une seule substance, mais un mélange de plusieurs gaz. Il contient surtout de l'azote et de l'oxygène, en plus de petites quantités d'autres gaz comme le gaz carbonique. Notre corps a besoin de l'oxygène présent dans l'air pour fonctionner.","question":"Quels sont les deux gaz principaux qui composent l'air ?","options":["L'azote et l'oxygène","L'hydrogène et l'hélium","Le gaz carbonique et l'ozone","La vapeur d'eau et le méthane"],"answer":"L'azote et l'oxygène"},
      {"text":"Recycler, c'est transformer un objet usagé, comme une bouteille de plastique ou une feuille de papier, en une nouvelle matière utilisable. Cela permet de réduire la quantité de déchets envoyés dans les sites d'enfouissement. Recycler aide aussi à économiser des ressources naturelles comme les arbres et le pétrole.","question":"Que permet le recyclage, selon le texte ?","options":["De réduire la quantité de déchets","D'augmenter la pollution","De faire fondre les glaciers","De produire plus de plastique neuf"],"answer":"De réduire la quantité de déchets"},
      {"text":"Les forêts sont parfois appelées les poumons de la planète parce que les arbres produisent de grandes quantités d'oxygène. Elles abritent aussi des milliers d'espèces d'animaux et de plantes. Protéger les forêts aide à garder l'air propre pour tous les êtres vivants.","question":"Pourquoi appelle-t-on parfois les forêts les poumons de la planète ?","options":["Parce qu'elles produisent beaucoup d'oxygène","Parce qu'elles retiennent l'eau de pluie","Parce qu'elles bloquent le vent","Parce qu'elles réchauffent l'air"],"answer":"Parce qu'elles produisent beaucoup d'oxygène"},
      {"text":"Les océans couvrent environ 70 % de la surface de la Terre. Ils abritent une immense variété d'animaux, des minuscules planctons aux immenses baleines. Les océans jouent aussi un rôle important dans le climat de la planète.","question":"Quel pourcentage de la surface de la Terre les océans couvrent-ils environ ?","options":["70 %","30 %","50 %","90 %"],"answer":"70 %"},
      {"text":"Le compost se forme quand des restes de nourriture et des feuilles mortes se décomposent grâce à des vers de terre et de petits organismes. Ce processus transforme les déchets en une matière riche appelée compost. Le compost peut ensuite être ajouté au sol pour aider les plantes à pousser.","question":"À quoi peut servir le compost une fois formé ?","options":["À aider les plantes à pousser","À nettoyer l'eau des lacs","À fabriquer du plastique","À produire de l'électricité"],"answer":"À aider les plantes à pousser"},
      {"text":"Une espèce est dite en voie de disparition quand il ne reste que très peu d'individus dans la nature. Cela peut arriver à cause de la perte de leur habitat ou de la chasse excessive. Des scientifiques travaillent à protéger ces espèces pour éviter qu'elles disparaissent complètement.","question":"Que veut dire qu'une espèce est « en voie de disparition » ?","options":["Qu'il en reste très peu dans la nature","Qu'elle vit seulement dans les zoos","Qu'elle change souvent de couleur","Qu'elle migre chaque année"],"answer":"Qu'il en reste très peu dans la nature"},
      {"text":"L'eau des océans est salée, tandis que l'eau des lacs et des rivières est généralement douce, c'est-à-dire sans sel. Les humains ne peuvent pas boire l'eau salée, car elle est mauvaise pour la santé. C'est pourquoi l'eau douce est si précieuse pour tous les êtres vivants.","question":"Pourquoi les humains ne peuvent-ils pas boire l'eau salée des océans ?","options":["Parce qu'elle est mauvaise pour la santé","Parce qu'elle est trop froide","Parce qu'elle est trop claire","Parce qu'elle contient du sucre"],"answer":"Parce qu'elle est mauvaise pour la santé"},
      {"text":"Le télescope est un instrument qui permet de voir des objets très loin dans le ciel, comme les planètes et les étoiles. Il utilise des lentilles ou des miroirs pour agrandir l'image des objets lointains. Grâce au télescope, les scientifiques ont découvert beaucoup de choses sur l'espace.","question":"À quoi sert un télescope ?","options":["À voir des objets très loin dans le ciel","À mesurer la température","À écouter les sons lointains","À produire de l'électricité"],"answer":"À voir des objets très loin dans le ciel"},
      {"text":"Le thermomètre est un instrument qui sert à mesurer la température, que ce soit celle de l'air, de l'eau ou du corps humain. Certains thermomètres contiennent un liquide qui monte ou descend selon la chaleur. Aujourd'hui, plusieurs thermomètres sont numériques et affichent un nombre directement.","question":"À quoi sert un thermomètre ?","options":["À mesurer la température","À mesurer le poids","À mesurer la distance","À mesurer le temps"],"answer":"À mesurer la température"},
      {"text":"Une boussole contient une petite aiguille aimantée qui pointe toujours vers le nord magnétique de la Terre. Elle aide les gens à s'orienter, surtout en forêt ou en mer, quand il n'y a pas d'autres repères. Les explorateurs utilisaient la boussole bien avant l'invention du GPS.","question":"Vers où pointe toujours l'aiguille d'une boussole ?","options":["Vers le nord magnétique","Vers le soleil","Vers l'est","Vers la ville la plus proche"],"answer":"Vers le nord magnétique"},
      {"text":"L'ampoule électrique transforme l'électricité en lumière. À l'intérieur d'une ampoule classique, un petit filament chauffe tellement qu'il devient lumineux. Aujourd'hui, les ampoules à DEL consomment beaucoup moins d'électricité que les anciennes ampoules.","question":"Que transforme une ampoule électrique ?","options":["L'électricité en lumière","L'eau en vapeur","Le son en lumière","La chaleur en électricité"],"answer":"L'électricité en lumière"},
      {"text":"La roue est une des inventions les plus importantes de l'histoire humaine. Elle permet de déplacer des objets lourds beaucoup plus facilement qu'en les traînant. Grâce à la roue, on a pu créer des chariots, puis plus tard des voitures et des trains.","question":"Pourquoi la roue est-elle si utile pour déplacer des objets lourds ?","options":["Elle rend le déplacement plus facile","Elle rend les objets plus légers","Elle empêche les objets de se briser","Elle produit de l'électricité"],"answer":"Elle rend le déplacement plus facile"},
      {"text":"Un levier est une machine simple, comme une longue barre posée sur un point d'appui, qui permet de soulever un objet lourd avec moins d'effort. Une balançoire à bascule fonctionne aussi selon ce principe. Les leviers sont utilisés depuis des milliers d'années pour déplacer de grosses pierres.","question":"À quoi sert un levier ?","options":["À soulever un objet lourd avec moins d'effort","À produire de la lumière","À mesurer la température","À purifier l'eau"],"answer":"À soulever un objet lourd avec moins d'effort"},
      {"text":"Un volcan est une ouverture dans la croûte terrestre par laquelle peut jaillir de la roche fondue appelée magma. Quand le magma sort à la surface, on l'appelle de la lave. Certains volcans dorment pendant des centaines d'années avant de se réveiller.","question":"Comment s'appelle la roche fondue quand elle sort à la surface d'un volcan ?","options":["De la lave","Du magma","Du granite","Du sable fondu"],"answer":"De la lave"},
      {"text":"Un tremblement de terre se produit quand des plaques rocheuses sous la surface de la Terre bougent soudainement. Ce mouvement fait vibrer le sol, parfois très fortement. Les scientifiques utilisent un appareil appelé sismographe pour mesurer la force des tremblements de terre.","question":"Quel appareil les scientifiques utilisent-ils pour mesurer la force des tremblements de terre ?","options":["Un sismographe","Un thermomètre","Un baromètre","Un télescope"],"answer":"Un sismographe"},
      {"text":"Chaque personne a des empreintes digitales uniques, formées par de petites lignes sur le bout des doigts. Même de vrais jumeaux n'ont pas exactement les mêmes empreintes. Les enquêteurs utilisent parfois les empreintes digitales pour identifier une personne.","question":"Est-ce que de vrais jumeaux ont les mêmes empreintes digitales ?","options":["Non, elles sont différentes","Oui, exactement les mêmes","Seulement sur le pouce","Seulement à la naissance"],"answer":"Non, elles sont différentes"},
      {"text":"Un écho se produit quand un son rebondit sur une surface dure, comme un mur de montagne, et revient jusqu'à nos oreilles. Dans un très grand espace vide, comme une grotte, on peut parfois entendre sa propre voix répétée. Le son doit voyager une certaine distance pour que l'écho soit perceptible.","question":"Que se passe-t-il quand un son rebondit sur une surface dure ?","options":["Un écho se produit","Un aimant se forme","Le son disparaît instantanément","La lumière change de couleur"],"answer":"Un écho se produit"}
    ],
    geography: [
      {"text":"L'Ontario est une province canadienne où vivent beaucoup de gens. Sa capitale, Toronto, est aussi la plus grande ville du Canada. Elle est située au bord du lac Ontario.","question":"Quelle ville est la capitale de l'Ontario ?","options":["Ottawa","Toronto","Hamilton","London"],"answer":"Toronto"},
      {"text":"La province de Québec a une capitale qui porte presque le même nom qu'elle. La ville de Québec est entourée de vieux murs de pierre et se trouve au bord du fleuve Saint-Laurent. C'est l'une des plus vieilles villes d'Amérique du Nord.","question":"Quelle ville est la capitale de la province de Québec ?","options":["Montréal","Québec","Trois-Rivières","Sherbrooke"],"answer":"Québec"},
      {"text":"La Colombie-Britannique est une province située sur la côte ouest du Canada. Sa capitale s'appelle Victoria et elle se trouve sur l'île de Vancouver, pas dans la ville de Vancouver elle-même. Le climat y est doux toute l'année.","question":"Où se trouve Victoria, la capitale de la Colombie-Britannique ?","options":["Sur l'île de Vancouver","Dans la ville de Vancouver","Sur l'île de Baffin","Près des Rocheuses"],"answer":"Sur l'île de Vancouver"},
      {"text":"L'Alberta est une province de l'Ouest canadien connue pour ses montagnes Rocheuses. Sa capitale, Edmonton, est située le long de la rivière Saskatchewan Nord. La plus grande ville de la province est plutôt Calgary.","question":"Quelle est la capitale de l'Alberta ?","options":["Calgary","Edmonton","Regina","Winnipeg"],"answer":"Edmonton"},
      {"text":"Le Manitoba se trouve au centre du Canada. Sa capitale, Winnipeg, est bâtie à l'endroit où se rejoignent deux rivières, la rivière Rouge et la rivière Assiniboine. C'est une ville importante pour le commerce depuis longtemps.","question":"Quelle est la capitale du Manitoba ?","options":["Winnipeg","Regina","Saskatoon","Brandon"],"answer":"Winnipeg"},
      {"text":"La Saskatchewan est une province connue pour ses grandes plaines agricoles. Sa capitale s'appelle Regina, mais sa ville la plus peuplée est Saskatoon. Le blé y pousse en abondance chaque été.","question":"Quelle est la capitale de la Saskatchewan ?","options":["Saskatoon","Regina","Winnipeg","Edmonton"],"answer":"Regina"},
      {"text":"La Nouvelle-Écosse est une province maritime presque entourée d'eau. Sa capitale, Halifax, possède l'un des plus grands ports naturels du monde. Beaucoup de bateaux y arrivent depuis l'océan Atlantique.","question":"Quelle est la capitale de la Nouvelle-Écosse ?","options":["Halifax","Fredericton","Charlottetown","St. John's"],"answer":"Halifax"},
      {"text":"Le Nouveau-Brunswick est la seule province canadienne officiellement bilingue, avec le français et l'anglais. Sa capitale s'appelle Fredericton et elle est traversée par la rivière Saint-Jean. Cette province touche à la fois le Québec et les États-Unis.","question":"Quelle est la capitale du Nouveau-Brunswick ?","options":["Fredericton","Moncton","Halifax","Saint-Jean"],"answer":"Fredericton"},
      {"text":"Terre-Neuve-et-Labrador est la province la plus à l'est du Canada. Sa capitale, St. John's, est aussi l'une des villes les plus proches de l'Europe en Amérique du Nord. Les pêcheurs y travaillent depuis des centaines d'années.","question":"Quelle est la capitale de Terre-Neuve-et-Labrador ?","options":["St. John's","Corner Brook","Gander","Labrador City"],"answer":"St. John's"},
      {"text":"L'Île-du-Prince-Édouard est la plus petite province du Canada. Sa capitale, Charlottetown, est reliée au reste du pays par un très long pont appelé le pont de la Confédération. L'île est reconnue pour ses champs de pommes de terre.","question":"Comment s'appelle le pont qui relie l'Île-du-Prince-Édouard au reste du Canada ?","options":["Le pont de la Confédération","Le pont Champlain","Le pont Jacques-Cartier","Le pont Victoria"],"answer":"Le pont de la Confédération"},
      {"text":"Le Yukon est un territoire situé dans le nord-ouest du Canada. Sa capitale s'appelle Whitehorse et elle est construite le long du fleuve Yukon. C'est dans ce territoire que se trouve le mont Logan, la plus haute montagne du pays.","question":"Quelle est la capitale du Yukon ?","options":["Whitehorse","Yellowknife","Iqaluit","Dawson"],"answer":"Whitehorse"},
      {"text":"Les Territoires du Nord-Ouest occupent une grande partie du nord du Canada. Leur capitale, Yellowknife, est bâtie sur les rives du Grand lac des Esclaves. On peut y observer de magnifiques aurores boréales presque chaque hiver.","question":"Sur les rives de quel lac se trouve la ville de Yellowknife ?","options":["Le Grand lac des Esclaves","Le Grand lac de l'Ours","Le lac Supérieur","Le lac Winnipeg"],"answer":"Le Grand lac des Esclaves"},
      {"text":"Le Nunavut est le plus jeune territoire du Canada. Il a été créé en 1999, séparé des Territoires du Nord-Ouest. C'est un territoire immense où vivent surtout des Inuits, et sa capitale s'appelle Iqaluit.","question":"Quel peuple vit principalement au Nunavut ?","options":["Les Inuits","Les Métis","Les Acadiens","Les Hurons-Wendat"],"answer":"Les Inuits"},
      {"text":"Montréal est la plus grande ville de la province de Québec. Elle est bâtie sur une île entourée par le fleuve Saint-Laurent et la rivière des Prairies. Au centre de la ville se dresse une colline appelée le mont Royal.","question":"Sur quoi Montréal est-elle construite ?","options":["Une île","Une presqu'île","Un plateau","Une vallée"],"answer":"Une île"},
      {"text":"Gatineau est une ville du Québec située juste en face d'Ottawa, de l'autre côté de la rivière des Outaouais. Plusieurs ponts relient les deux villes. Ensemble, elles forment une grande région appelée la région de la capitale nationale.","question":"Quelle rivière sépare Gatineau et Ottawa ?","options":["La rivière des Outaouais","Le fleuve Saint-Laurent","La rivière Saguenay","La rivière Richelieu"],"answer":"La rivière des Outaouais"},
      {"text":"Trois-Rivières est l'une des plus vieilles villes du Québec, fondée en 1634. Elle doit son nom à l'endroit où la rivière Saint-Maurice se divise en trois avant de rejoindre le fleuve Saint-Laurent. C'est une ville importante pour l'industrie du papier.","question":"Pourquoi la ville de Trois-Rivières porte-t-elle ce nom ?","options":["Une rivière s'y divise en trois avant le fleuve","Trois rivières différentes s'y rejoignent","Elle a été fondée trois fois","Elle compte trois ponts"],"answer":"Une rivière s'y divise en trois avant le fleuve"},
      {"text":"Sherbrooke est la principale ville de la région des Cantons-de-l'Est, aussi appelée l'Estrie. Elle est construite à la rencontre de deux rivières, la Saint-François et la Magog. Les collines douces de cette région sont magnifiques à l'automne.","question":"Dans quelle région du Québec se trouve la ville de Sherbrooke ?","options":["L'Estrie","La Gaspésie","Le Saguenay","La Côte-Nord"],"answer":"L'Estrie"},
      {"text":"Le Saguenay–Lac-Saint-Jean est une région du Québec célèbre pour son fjord, une vallée creusée par un ancien glacier et remplie d'eau salée. Le fjord du Saguenay est l'un des plus longs fjords du monde situés si loin au sud. Des baleines viennent parfois nager jusque dans ses eaux froides.","question":"Qu'est-ce qu'un fjord ?","options":["Une vallée creusée par un glacier et remplie d'eau","Une montagne couverte de neige","Un désert très froid","Une petite île rocheuse"],"answer":"Une vallée creusée par un glacier et remplie d'eau"},
      {"text":"La Gaspésie est une grande péninsule qui avance dans le golfe du Saint-Laurent, à l'est du Québec. On y trouve le rocher Percé, une immense roche percée d'un trou naturel. Beaucoup de touristes viennent admirer ses paysages côtiers.","question":"Comment appelle-t-on la grande roche percée d'un trou, célèbre en Gaspésie ?","options":["Le rocher Percé","Le mont Royal","Le cap Diamant","L'île Bonaventure"],"answer":"Le rocher Percé"},
      {"text":"La Côte-Nord est une immense région du Québec, longue et peu habitée, qui longe le fleuve Saint-Laurent au nord. Ses forêts et ses rivières sauvages abritent des animaux comme le caribou. On y trouve aussi d'importants barrages hydroélectriques.","question":"Quel animal sauvage habite les forêts de la Côte-Nord ?","options":["Le caribou","Le kangourou","L'éléphant","Le chameau"],"answer":"Le caribou"},
      {"text":"La région de Charlevoix, au Québec, a été formée il y a très longtemps par la chute d'une météorite géante. Ce paysage de montagnes et de vallées est aujourd'hui reconnu par l'UNESCO comme une réserve de la biosphère. On peut y admirer une vue magnifique sur le fleuve Saint-Laurent.","question":"Qu'est-ce qui a formé le paysage particulier de Charlevoix ?","options":["La chute d'une météorite","Un volcan éteint","Un glacier récent","Un tremblement de terre"],"answer":"La chute d'une météorite"},
      {"text":"Les Îles-de-la-Madeleine forment un petit archipel situé en plein cœur du golfe du Saint-Laurent. Ces îles sont reliées entre elles par de longues plages de sable doré. On y pratique beaucoup la pêche au homard.","question":"Qu'est-ce qui relie les îles de l'archipel des Îles-de-la-Madeleine entre elles ?","options":["De longues plages de sable","Un pont de pierre","Un tunnel sous-marin","Une route de glace"],"answer":"De longues plages de sable"},
      {"text":"Les Laurentides sont une chaîne de montagnes situées au nord de Montréal, au Québec. Ce sont parmi les plus vieilles montagnes du monde, formées il y a des centaines de millions d'années. En hiver, plusieurs stations de ski y accueillent des visiteurs.","question":"Que peut-on pratiquer dans les Laurentides en hiver ?","options":["Le ski","La plongée sous-marine","Le safari","La planche à voile"],"answer":"Le ski"},
      {"text":"L'Afrique est le deuxième plus grand continent du monde après l'Asie. On y trouve le désert du Sahara, le plus vaste désert chaud de la planète. L'Afrique compte aussi de grands fleuves comme le Nil et le Congo.","question":"Quel est le deuxième plus grand continent du monde ?","options":["L'Afrique","L'Amérique du Nord","L'Europe","L'Océanie"],"answer":"L'Afrique"},
      {"text":"L'Asie est le plus grand continent de la Terre, autant par sa superficie que par sa population. Elle abrite le mont Everest, le sommet le plus élevé du monde, ainsi que des pays très peuplés comme la Chine et l'Inde. Plus de la moitié des habitants de la planète y vivent.","question":"Quel est le plus grand continent du monde ?","options":["L'Asie","L'Afrique","L'Amérique du Sud","L'Europe"],"answer":"L'Asie"},
      {"text":"L'Europe est un continent relativement petit, mais il compte un très grand nombre de pays différents. Plusieurs langues différentes y sont parlées, souvent d'un pays à l'autre. La chaîne de montagnes des Alpes traverse plusieurs pays européens.","question":"Qu'est-ce qui caractérise l'Europe malgré sa petite taille ?","options":["Elle compte un très grand nombre de pays","Elle n'a qu'une seule langue","Elle est couverte de désert","Elle n'a aucune montagne"],"answer":"Elle compte un très grand nombre de pays"},
      {"text":"L'Amérique du Sud abrite la plus grande forêt tropicale du monde, la forêt amazonienne. Cette immense forêt s'étend sur plusieurs pays, dont le Brésil et le Pérou. Elle produit une grande partie de l'oxygène de notre planète.","question":"Comment s'appelle la plus grande forêt tropicale du monde ?","options":["La forêt amazonienne","La forêt boréale","La forêt noire","La taïga"],"answer":"La forêt amazonienne"},
      {"text":"L'Australie est à la fois un pays et le plus petit continent du monde. Elle est entièrement entourée d'océans, ce qui en fait une immense île. On y trouve des animaux uniques comme le kangourou et le koala.","question":"Quel est le plus petit continent du monde ?","options":["L'Australie","L'Europe","L'Amérique du Sud","L'Antarctique"],"answer":"L'Australie"},
      {"text":"L'Antarctique est le continent le plus froid de la planète, presque entièrement recouvert de glace. Personne n'y habite en permanence, à part des scientifiques qui y travaillent dans des stations de recherche. Des manchots y vivent malgré le froid extrême.","question":"Qui habite en Antarctique, à part les animaux ?","options":["Des scientifiques en mission","Des familles nombreuses","Des agriculteurs","Des pêcheurs"],"answer":"Des scientifiques en mission"},
      {"text":"L'Amérique du Nord est un continent qui comprend le Canada, les États-Unis et le Mexique, parmi d'autres pays. Il s'étend depuis l'Arctique glacé jusqu'aux régions tropicales près de l'équateur. Le Canada en est le pays le plus vaste.","question":"Quel pays est le plus vaste de l'Amérique du Nord ?","options":["Le Canada","Les États-Unis","Le Mexique","Le Guatemala"],"answer":"Le Canada"},
      {"text":"L'océan Atlantique est le deuxième plus grand océan du monde, après l'océan Pacifique. Il sépare l'Amérique de l'Europe et de l'Afrique. Le fleuve Saint-Laurent se jette dans cet océan.","question":"Dans quel océan se jette le fleuve Saint-Laurent ?","options":["L'océan Atlantique","L'océan Pacifique","L'océan Indien","L'océan Arctique"],"answer":"L'océan Atlantique"},
      {"text":"L'océan Indien est le troisième plus grand océan du monde. Il touche les côtes de l'Afrique, de l'Asie et de l'Australie. Ses eaux chaudes abritent de nombreux récifs de corail colorés.","question":"Quels continents bordent l'océan Indien ?","options":["L'Afrique, l'Asie et l'Australie","L'Europe et l'Amérique","Seulement l'Asie","L'Antarctique et l'Afrique"],"answer":"L'Afrique, l'Asie et l'Australie"},
      {"text":"L'océan Arctique est le plus petit et le plus froid des océans de la planète. Une grande partie de sa surface est recouverte de glace presque toute l'année. Des ours polaires chassent des phoques sur cette banquise.","question":"Quelle est la particularité de l'océan Arctique par rapport aux autres océans ?","options":["C'est le plus petit et le plus froid","C'est le plus grand du monde","Il ne gèle jamais","Il est situé près de l'équateur"],"answer":"C'est le plus petit et le plus froid"},
      {"text":"L'océan Austral entoure complètement le continent de l'Antarctique, tout au sud de la planète. Ses eaux glacées sont parmi les plus agitées du monde. Beaucoup de scientifiques le reconnaissent maintenant comme un cinquième océan.","question":"Quel continent est entouré par l'océan Austral ?","options":["L'Antarctique","L'Afrique","L'Australie","L'Amérique du Sud"],"answer":"L'Antarctique"},
      {"text":"Le Nil est un fleuve d'Afrique souvent présenté comme le plus long du monde. Il traverse plusieurs pays, dont l'Égypte, avant de se jeter dans la mer Méditerranée. Les pyramides de l'Égypte ancienne ont été construites tout près de ses rives.","question":"Sur quel continent coule le fleuve Nil ?","options":["L'Afrique","L'Asie","L'Amérique du Sud","L'Europe"],"answer":"L'Afrique"},
      {"text":"Le fleuve Amazone, en Amérique du Sud, transporte plus d'eau que tous les autres fleuves du monde réunis. Il traverse l'immense forêt amazonienne avant de se jeter dans l'océan Atlantique. Des dauphins roses vivent même dans ses eaux.","question":"Qu'est-ce qui rend le fleuve Amazone si particulier ?","options":["Il transporte plus d'eau que tout autre fleuve","Il est complètement gelé en hiver","Il coule à travers un désert","Il est le plus court du monde"],"answer":"Il transporte plus d'eau que tout autre fleuve"},
      {"text":"Le Mississippi est un très long fleuve qui traverse le centre des États-Unis, du nord au sud. Il se jette dans le golfe du Mexique après un long voyage. Autrefois, de grands bateaux à roues à aubes le parcouraient pour transporter des marchandises.","question":"Dans quel plan d'eau se jette le fleuve Mississippi ?","options":["Le golfe du Mexique","L'océan Pacifique","Le lac Supérieur","L'océan Atlantique"],"answer":"Le golfe du Mexique"},
      {"text":"Le fleuve Yangtsé est le plus long fleuve d'Asie et traverse la Chine d'ouest en est. Des centaines de millions de personnes vivent le long de ses rives. On y trouve aussi un immense barrage, l'un des plus grands du monde.","question":"Dans quel pays coule le fleuve Yangtsé ?","options":["La Chine","Le Japon","L'Inde","La Russie"],"answer":"La Chine"},
      {"text":"Le Danube est un fleuve d'Europe qui traverse plusieurs pays avant de se jeter dans la mer Noire. Des villes importantes comme Vienne et Budapest sont construites le long de ses rives. C'est le deuxième plus long fleuve d'Europe.","question":"Dans quelle mer se jette le Danube ?","options":["La mer Noire","La mer Méditerranée","La mer du Nord","La mer Baltique"],"answer":"La mer Noire"},
      {"text":"Les montagnes Rocheuses forment une immense chaîne qui traverse l'ouest du Canada et des États-Unis. Leurs sommets enneigés attirent des randonneurs et des skieurs toute l'année. Plusieurs rivières importantes prennent leur source dans ces montagnes.","question":"Dans quelle partie du Canada trouve-t-on les montagnes Rocheuses ?","options":["Dans l'Ouest","Dans l'Est","Dans le Sud","Dans le Grand Nord seulement"],"answer":"Dans l'Ouest"},
      {"text":"Les Andes forment la plus longue chaîne de montagnes du monde. Elles longent presque toute la côte ouest de l'Amérique du Sud, du Venezuela jusqu'au Chili. Des lamas vivent dans ses hauts plateaux froids.","question":"Quelle chaîne de montagnes est la plus longue du monde ?","options":["Les Andes","Les Rocheuses","Les Alpes","L'Himalaya"],"answer":"Les Andes"},
      {"text":"Le Kilimandjaro est la plus haute montagne d'Afrique. Même s'il se trouve près de l'équateur, dans un pays chaud comme la Tanzanie, son sommet reste couvert de neige. Beaucoup d'aventuriers rêvent d'atteindre son sommet.","question":"Où se trouve le mont Kilimandjaro ?","options":["En Tanzanie, en Afrique","Au Népal, en Asie","Au Chili, en Amérique du Sud","En France, en Europe"],"answer":"En Tanzanie, en Afrique"},
      {"text":"Les Alpes sont une chaîne de montagnes qui traverse plusieurs pays d'Europe, dont la France, la Suisse et l'Italie. Leurs sommets enneigés en font une destination populaire pour le ski. Le mont Blanc, son plus haut sommet, est aussi le plus haut d'Europe de l'Ouest.","question":"Comment s'appelle le plus haut sommet des Alpes ?","options":["Le mont Blanc","Le mont Everest","Le mont Logan","Le Kilimandjaro"],"answer":"Le mont Blanc"},
      {"text":"Le mont Denali, en Alaska, est la montagne la plus haute d'Amérique du Nord. Son nom signifie « le grand » dans une langue autochtone locale. Ses pentes sont couvertes de glaciers toute l'année.","question":"Quelle est la montagne la plus haute d'Amérique du Nord ?","options":["Le mont Denali","Le mont Logan","Le mont Everest","Le Kilimandjaro"],"answer":"Le mont Denali"},
      {"text":"Le désert du Sahara, en Afrique du Nord, est le plus grand désert chaud du monde. Ses dunes de sable peuvent s'étendre à perte de vue. Le jour, il y fait très chaud, mais la nuit, la température peut descendre beaucoup.","question":"Sur quel continent se trouve le désert du Sahara ?","options":["L'Afrique","L'Asie","L'Amérique du Sud","L'Australie"],"answer":"L'Afrique"},
      {"text":"Le désert de Gobi s'étend sur la Chine et la Mongolie, en Asie. Contrairement à ce qu'on pourrait croire, il y fait très froid en hiver, avec de la neige par endroits. On y a découvert de nombreux fossiles de dinosaures.","question":"Qu'a-t-on découvert en grand nombre dans le désert de Gobi ?","options":["Des fossiles de dinosaures","Des pièces d'or anciennes","Des glaciers immenses","Des forêts tropicales"],"answer":"Des fossiles de dinosaures"},
      {"text":"Le désert d'Atacama, au Chili, est reconnu comme l'un des endroits les plus secs de la planète. Dans certaines parties de ce désert, il ne pleut presque jamais. Le ciel y est si clair la nuit que des observatoires astronomiques y ont été construits.","question":"Pourquoi le désert d'Atacama est-il particulier ?","options":["C'est l'un des endroits les plus secs de la planète","C'est l'endroit le plus froid du monde","Il est recouvert de glace","Il pleut chaque jour"],"answer":"C'est l'un des endroits les plus secs de la planète"},
      {"text":"On pense souvent qu'un désert doit être chaud et couvert de sable, mais un désert est simplement un endroit où il tombe très peu de précipitations. Selon cette définition, l'Antarctique, recouvert de glace, est en fait le plus grand désert du monde. Il y tombe très peu de neige chaque année.","question":"Quel est, en réalité, le plus grand désert du monde ?","options":["L'Antarctique","Le Sahara","Le Gobi","L'Atacama"],"answer":"L'Antarctique"},
      {"text":"Les Grands Lacs forment le plus grand groupe de lacs d'eau douce du monde. Ils sont situés à la frontière entre le Canada et les États-Unis. On les appelle souvent Supérieur, Michigan, Huron, Érié et Ontario.","question":"Combien y a-t-il de Grands Lacs ?","options":["Cinq","Trois","Sept","Deux"],"answer":"Cinq"},
      {"text":"Le lac Baïkal, en Russie, est le lac le plus profond du monde. Il contient à lui seul une immense quantité d'eau douce, plus que tous les Grands Lacs réunis. En hiver, sa surface gèle complètement.","question":"Quelle est la particularité du lac Baïkal ?","options":["C'est le lac le plus profond du monde","C'est le plus petit lac du monde","Il ne gèle jamais","Il est situé en Afrique"],"answer":"C'est le lac le plus profond du monde"},
      {"text":"Le lac Saint-Jean est un immense lac situé au cœur de la région du Saguenay–Lac-Saint-Jean, au Québec. Plusieurs rivières s'y jettent avant que ses eaux ne rejoignent la rivière Saguenay. La région est reconnue pour ses délicieux bleuets.","question":"Dans quelle région du Québec se trouve le lac Saint-Jean ?","options":["Le Saguenay–Lac-Saint-Jean","La Gaspésie","L'Estrie","La Côte-Nord"],"answer":"Le Saguenay–Lac-Saint-Jean"},
      {"text":"Le Grand lac de l'Ours se trouve dans les Territoires du Nord-Ouest, au Canada. C'est le plus grand lac situé entièrement en territoire canadien. Ses eaux restent glacées une bonne partie de l'année.","question":"Où se situe le Grand lac de l'Ours ?","options":["Dans les Territoires du Nord-Ouest","En Colombie-Britannique","Au Québec","En Ontario"],"answer":"Dans les Territoires du Nord-Ouest"},
      {"text":"Le Grand lac des Esclaves, dans les Territoires du Nord-Ouest, est le lac le plus profond d'Amérique du Nord. La capitale du territoire, Yellowknife, est construite sur ses rives. Son nom vient d'un peuple autochtone qui vivait près de ses eaux.","question":"Quel est le lac le plus profond d'Amérique du Nord ?","options":["Le Grand lac des Esclaves","Le lac Supérieur","Le lac Baïkal","Le lac Saint-Jean"],"answer":"Le Grand lac des Esclaves"},
      {"text":"La France est un pays d'Europe reconnu pour sa tour Eiffel. Sa capitale, Paris, est traversée par la rivière Seine. Des millions de touristes visitent cette ville chaque année.","question":"Quelle rivière traverse Paris, la capitale de la France ?","options":["La Seine","La Loire","Le Rhône","La Tamise"],"answer":"La Seine"},
      {"text":"Le Japon est un pays d'Asie formé de plusieurs milliers d'îles. Sa capitale, Tokyo, est l'une des villes les plus peuplées du monde. Des trains très rapides, appelés trains à grande vitesse, y relient les grandes villes.","question":"Quelle est la capitale du Japon ?","options":["Tokyo","Pékin","Séoul","Bangkok"],"answer":"Tokyo"},
      {"text":"Même si Sydney est la ville la plus connue d'Australie, ce n'est pas sa capitale. La capitale officielle du pays s'appelle Canberra et a été construite spécialement pour ce rôle. Elle se trouve entre Sydney et Melbourne.","question":"Quelle est la capitale officielle de l'Australie ?","options":["Canberra","Sydney","Melbourne","Perth"],"answer":"Canberra"},
      {"text":"Le Brésil est le plus grand pays d'Amérique du Sud. Sa capitale, Brasília, a été construite au vingtième siècle en plein centre du pays. La plus grande ville du Brésil, São Paulo, n'est pas sa capitale.","question":"Quelle est la capitale du Brésil ?","options":["Brasília","São Paulo","Rio de Janeiro","Lima"],"answer":"Brasília"},
      {"text":"L'Égypte est un pays d'Afrique du Nord célèbre pour ses pyramides antiques. Sa capitale, Le Caire, est construite le long du fleuve Nil. C'est l'une des plus grandes villes d'Afrique.","question":"Quelle est la capitale de l'Égypte ?","options":["Le Caire","Alexandrie","Casablanca","Tripoli"],"answer":"Le Caire"},
      {"text":"L'Italie est un pays d'Europe qui a la forme d'une botte. Sa capitale, Rome, existe depuis plus de deux mille ans et compte de nombreux monuments anciens, comme le Colisée. Le pays est aussi connu pour ses volcans.","question":"Quel monument ancien célèbre se trouve à Rome ?","options":["Le Colisée","La tour Eiffel","Le Grand Canyon","Le Big Ben"],"answer":"Le Colisée"},
      {"text":"Le Mexique se trouve au sud des États-Unis, en Amérique du Nord. Sa capitale, Mexico, est l'une des villes les plus peuplées du monde. Elle a été construite là où se trouvait autrefois une ancienne cité aztèque.","question":"Quelle est la capitale du Mexique ?","options":["Mexico","Cancún","Guadalajara","Acapulco"],"answer":"Mexico"},
      {"text":"La Chine est le pays le plus peuplé d'Asie. Sa capitale s'appelle Pékin, et c'est là que se trouve la Cité interdite, un immense palais ancien. La Grande Muraille de Chine se trouve aussi non loin de cette ville.","question":"Quelle est la capitale de la Chine ?","options":["Pékin","Shanghai","Tokyo","Hong Kong"],"answer":"Pékin"},
      {"text":"L'Inde est un pays d'Asie où vivent plus d'un milliard de personnes. Sa capitale s'appelle New Delhi. Le célèbre monument du Taj Mahal se trouve dans une autre ville indienne, Agra.","question":"Quelle est la capitale de l'Inde ?","options":["New Delhi","Bombay","Agra","Bangkok"],"answer":"New Delhi"},
      {"text":"La Russie est le plus vaste pays du monde. Il est si grand qu'il touche à la fois l'Europe et l'Asie. Sa capitale, Moscou, se trouve dans la partie européenne du pays.","question":"Quel est le plus vaste pays du monde ?","options":["La Russie","Le Canada","La Chine","Le Brésil"],"answer":"La Russie"},
      {"text":"L'Allemagne est un pays d'Europe reconnu pour son économie puissante. Sa capitale, Berlin, a longtemps été séparée en deux par un mur, aujourd'hui disparu. C'est l'un des pays les plus peuplés du continent européen.","question":"Quelle est la capitale de l'Allemagne ?","options":["Berlin","Munich","Vienne","Amsterdam"],"answer":"Berlin"},
      {"text":"Le Royaume-Uni est un pays d'Europe formé de plusieurs îles. Sa capitale, Londres, est traversée par la rivière Tamise. La grande horloge Big Ben s'y trouve, tout près du Parlement.","question":"Quelle rivière traverse Londres ?","options":["La Tamise","La Seine","Le Rhin","Le Danube"],"answer":"La Tamise"},
      {"text":"Les États-Unis sont un grand pays d'Amérique du Nord voisin du Canada. Sa capitale, Washington, ne se trouve dans aucun état. Elle forme son propre district appelé le District de Columbia, où se trouve la Maison-Blanche.","question":"Quelle est la capitale des États-Unis ?","options":["Washington","New York","Los Angeles","Chicago"],"answer":"Washington"},
      {"text":"Le climat tropical se trouve surtout près de l'équateur, au centre de la planète. Il y fait chaud et humide toute l'année, sans vraie saison froide. De grandes forêts tropicales, comme celle de l'Amazonie, poussent dans ce type de climat.","question":"Où trouve-t-on surtout le climat tropical ?","options":["Près de l'équateur","Près des pôles","Dans les déserts froids","Sur les hautes montagnes"],"answer":"Près de l'équateur"},
      {"text":"Le climat polaire règne près du pôle Nord et du pôle Sud, où il fait extrêmement froid presque toute l'année. La glace et la neige y couvrent le sol pendant de très longs mois. Peu de plantes réussissent à pousser dans ces régions.","question":"Où trouve-t-on le climat polaire ?","options":["Près des pôles","Près de l'équateur","Dans les forêts tropicales","Dans les grandes prairies"],"answer":"Près des pôles"},
      {"text":"Le climat désertique se caractérise par très peu de pluie durant toute l'année. Le jour, il peut y faire extrêmement chaud, mais la nuit, la température baisse beaucoup. Le Sahara et l'Atacama sont deux exemples de régions au climat désertique.","question":"Qu'est-ce qui caractérise le climat désertique ?","options":["Très peu de pluie","Beaucoup de neige","Une chaleur humide constante","Des pluies abondantes chaque jour"],"answer":"Très peu de pluie"},
      {"text":"Le Québec a un climat tempéré, ce qui veut dire qu'il connaît quatre saisons bien différentes. L'été y est chaud, tandis que l'hiver est froid et neigeux. Le printemps et l'automne servent de transition entre ces deux saisons.","question":"Combien de saisons connaît le climat tempéré du Québec ?","options":["Quatre","Deux","Six","Une seule"],"answer":"Quatre"},
      {"text":"Les chutes du Niagara se trouvent à la frontière entre le Canada et les États-Unis. Une énorme quantité d'eau y tombe chaque seconde dans un grand nuage d'écume. Elles font partie des chutes d'eau les plus visitées du monde.","question":"Où se situent les chutes du Niagara ?","options":["À la frontière entre le Canada et les États-Unis","En plein cœur de l'Europe","Au centre de l'Afrique","Dans le désert du Sahara"],"answer":"À la frontière entre le Canada et les États-Unis"},
      {"text":"La Tour CN, à Toronto, a longtemps été la structure la plus haute du monde entièrement construite par des humains. On peut y monter très haut pour admirer la ville et le lac Ontario. Certains visiteurs osent même marcher sur une plateforme extérieure suspendue dans les airs.","question":"Dans quelle ville se trouve la Tour CN ?","options":["Toronto","Montréal","Ottawa","Vancouver"],"answer":"Toronto"},
      {"text":"La Grande Muraille de Chine est un immense mur construit il y a des siècles pour protéger le pays. Elle s'étend sur des milliers de kilomètres à travers des montagnes et des plaines. C'est l'une des constructions les plus impressionnantes jamais réalisées.","question":"Pourquoi la Grande Muraille de Chine a-t-elle été construite ?","options":["Pour protéger le pays","Pour observer les étoiles","Pour irriguer les champs","Pour traverser un désert"],"answer":"Pour protéger le pays"},
      {"text":"La tour Eiffel a été construite à Paris en 1889 pour une grande exposition. Elle est faite entièrement de fer et mesure plus de 300 mètres de haut. Aujourd'hui, elle est le symbole le plus connu de la France.","question":"En quel matériau la tour Eiffel est-elle construite ?","options":["Le fer","La pierre","Le bois","Le verre"],"answer":"Le fer"},
      {"text":"La Statue de la Liberté se dresse sur une petite île, à l'entrée du port de New York. Elle a été offerte aux États-Unis par la France il y a plus de cent ans. Elle tient une torche levée bien haut dans sa main droite.","question":"Qui a offert la Statue de la Liberté aux États-Unis ?","options":["La France","Le Canada","L'Angleterre","L'Espagne"],"answer":"La France"},
      {"text":"Les pyramides de Gizeh, en Égypte, ont été construites il y a plus de quatre mille ans. Elles servaient de tombeaux pour les anciens pharaons. La plus grande d'entre elles est restée le plus haut monument du monde pendant très longtemps.","question":"À quoi servaient les pyramides de Gizeh dans l'Égypte ancienne ?","options":["De tombeaux pour les pharaons","De châteaux royaux","De temples pour prier la pluie","De greniers à blé"],"answer":"De tombeaux pour les pharaons"},
      {"text":"Le Grand Canyon, aux États-Unis, est une gigantesque vallée creusée par le fleuve Colorado au fil de millions d'années. Ses parois rocheuses montrent des couches de couleurs différentes. C'est l'un des paysages naturels les plus impressionnants d'Amérique du Nord.","question":"Quel fleuve a creusé le Grand Canyon au fil du temps ?","options":["Le Colorado","Le Mississippi","Le Missouri","Le Rio Grande"],"answer":"Le Colorado"},
      {"text":"Un glacier est une énorme masse de glace qui se forme lorsque la neige s'accumule pendant très longtemps sans fondre. Les glaciers avancent très lentement, comme un fleuve de glace. On en trouve dans les montagnes élevées et près des pôles.","question":"Comment se forme un glacier ?","options":["Par l'accumulation de neige pendant longtemps","Par une pluie très forte","Par un vent chaud constant","Par une éruption volcanique"],"answer":"Par l'accumulation de neige pendant longtemps"},
      {"text":"La toundra est un paysage froid où le sol reste gelé presque toute l'année, même en été. On la trouve dans le nord du Canada, près de l'Arctique. Très peu d'arbres réussissent à y pousser à cause du froid.","question":"Pourquoi peu d'arbres poussent-ils dans la toundra ?","options":["Le sol reste gelé presque toute l'année","Il n'y a jamais de neige","Il fait trop chaud","Il pleut trop souvent"],"answer":"Le sol reste gelé presque toute l'année"},
      {"text":"Les Prairies canadiennes forment une vaste région plate qui couvre une bonne partie du Manitoba, de la Saskatchewan et de l'Alberta. On y cultive énormément de blé et d'autres céréales. Le paysage y est si plat qu'on peut voir très loin à l'horizon.","question":"Quelles provinces forment principalement les Prairies canadiennes ?","options":["Le Manitoba, la Saskatchewan et l'Alberta","Le Québec et l'Ontario","La Colombie-Britannique et le Yukon","La Nouvelle-Écosse et Terre-Neuve"],"answer":"Le Manitoba, la Saskatchewan et l'Alberta"},
      {"text":"L'île de Vancouver est la plus grande île de la côte ouest de l'Amérique du Nord. Elle se trouve au large de la Colombie-Britannique et abrite la ville de Victoria. Ses forêts anciennes comptent parmi les plus hautes du Canada.","question":"Sur la côte de quelle province se trouve l'île de Vancouver ?","options":["La Colombie-Britannique","Le Québec","L'Ontario","La Nouvelle-Écosse"],"answer":"La Colombie-Britannique"},
      {"text":"L'île de Baffin, au Nunavut, est la plus grande île du Canada. Elle est presque aussi grande que certains pays entiers. Une bonne partie de son territoire se trouve au-delà du cercle polaire arctique.","question":"Quelle est la plus grande île du Canada ?","options":["L'île de Baffin","L'île de Vancouver","Terre-Neuve","L'île du Prince-Édouard"],"answer":"L'île de Baffin"},
      {"text":"Terre-Neuve est une grande île située à l'extrémité est du Canada. Elle donne son nom à la province de Terre-Neuve-et-Labrador, qui comprend aussi une partie sur le continent. Les vagues de l'océan Atlantique frappent ses côtes rocheuses.","question":"Quel océan borde les côtes de l'île de Terre-Neuve ?","options":["L'océan Atlantique","L'océan Pacifique","L'océan Indien","L'océan Arctique"],"answer":"L'océan Atlantique"},
      {"text":"Sur une carte, les quatre points cardinaux servent à s'orienter. Le nord est habituellement placé vers le haut, tandis que le sud est vers le bas. L'est se trouve à droite et l'ouest à gauche.","question":"Où se trouve habituellement le nord sur une carte ?","options":["Vers le haut","Vers le bas","À droite","À gauche"],"answer":"Vers le haut"},
      {"text":"L'équateur est une ligne imaginaire qui fait le tour de la Terre, à égale distance des deux pôles. Elle divise notre planète en deux moitiés appelées hémisphères. Les régions près de l'équateur sont généralement très chaudes.","question":"Qu'est-ce que l'équateur ?","options":["Une ligne imaginaire à égale distance des deux pôles","Une chaîne de montagnes en Afrique","Un océan situé au centre de la Terre","Un fleuve qui traverse l'Amérique"],"answer":"Une ligne imaginaire à égale distance des deux pôles"},
      {"text":"Le pôle Nord et le pôle Sud sont les deux points les plus froids de la Terre. Le pôle Nord se trouve au milieu de l'océan Arctique, recouvert de glace flottante. Le pôle Sud, lui, se trouve sur le continent de l'Antarctique.","question":"Sur quel continent se trouve le pôle Sud ?","options":["L'Antarctique","L'Afrique","L'Asie","L'Amérique du Nord"],"answer":"L'Antarctique"},
      {"text":"La Terre est divisée en deux grandes moitiés appelées hémisphères, séparées par l'équateur. Le Canada se trouve dans l'hémisphère Nord, tandis que l'Australie se trouve dans l'hémisphère Sud. Les saisons y sont donc inversées.","question":"Dans quel hémisphère se trouve le Canada ?","options":["L'hémisphère Nord","L'hémisphère Sud","L'hémisphère Est","L'hémisphère Ouest"],"answer":"L'hémisphère Nord"},
      {"text":"Sur une carte géographique, la légende explique ce que représentent les différents symboles et couleurs utilisés. Sans elle, il serait difficile de comprendre le dessin d'une carte. La légende se trouve habituellement dans un coin de la carte.","question":"À quoi sert la légende sur une carte ?","options":["À expliquer les symboles et les couleurs","À indiquer la météo du jour","À montrer l'heure exacte","À calculer la population"],"answer":"À expliquer les symboles et les couleurs"},
      {"text":"Les scientifiques débattent parfois pour savoir si le Nil, en Afrique, ou l'Amazone, en Amérique du Sud, est le fleuve le plus long du monde. Les deux mesurent plus de 6000 kilomètres. Ce sont, dans tous les cas, les deux plus longs fleuves de la planète.","question":"Quels sont les deux fleuves considérés comme les plus longs du monde ?","options":["Le Nil et l'Amazone","Le Mississippi et le Danube","Le Yangtsé et le Congo","Le Saint-Laurent et le Rhin"],"answer":"Le Nil et l'Amazone"},
      {"text":"La Cité du Vatican, en Europe, est le plus petit pays du monde. Elle se trouve entièrement à l'intérieur de la ville de Rome, en Italie. On pourrait la traverser à pied en quelques minutes seulement.","question":"Quel est le plus petit pays du monde ?","options":["La Cité du Vatican","Monaco","Le Luxembourg","Le Portugal"],"answer":"La Cité du Vatican"},
      {"text":"La fosse des Mariannes, dans l'océan Pacifique, est l'endroit le plus profond de tous les océans du monde. Elle est si profonde que le mont Everest y disparaîtrait complètement s'il y était déposé. Très peu de créatures vivent à une si grande profondeur.","question":"Où se trouve l'endroit le plus profond des océans ?","options":["Dans la fosse des Mariannes","Dans le lac Baïkal","Dans le golfe du Mexique","Dans la mer Méditerranée"],"answer":"Dans la fosse des Mariannes"},
      {"text":"Les chutes Angel, au Venezuela, sont les plus hautes chutes d'eau du monde. L'eau y tombe d'une falaise si haute qu'elle se transforme parfois en brume avant même d'atteindre le sol. Elles se trouvent au cœur de la jungle, loin de toute ville.","question":"Où se trouvent les plus hautes chutes d'eau du monde ?","options":["Au Venezuela","Au Canada","En France","En Chine"],"answer":"Au Venezuela"},
      {"text":"Le Groenland est la plus grande île du monde, si on ne compte pas les continents. Bien qu'il soit très proche du Canada, il appartient au pays du Danemark, en Europe. La majeure partie de son territoire est recouverte d'une épaisse couche de glace.","question":"Quelle est la plus grande île du monde ?","options":["Le Groenland","L'île de Baffin","Madagascar","L'Islande"],"answer":"Le Groenland"},
      {"text":"Au Canada, plusieurs peuples autochtones, comme les Premières Nations, les Inuits et les Métis, vivent sur le territoire depuis des milliers d'années. Certaines communautés autochtones habitent des territoires appelés réserves. Chaque nation possède sa propre culture, sa propre langue et ses propres traditions.","question":"Depuis combien de temps environ les peuples autochtones vivent-ils sur le territoire du Canada ?","options":["Depuis des milliers d'années","Depuis une centaine d'années","Depuis cinquante ans","Depuis l'arrivée des bateaux à vapeur"],"answer":"Depuis des milliers d'années"},
      {"text":"La baie d'Hudson est une immense baie qui occupe une grande partie du centre-nord du Canada. Elle est si grande qu'on la confond parfois avec une mer intérieure. Ses eaux gèlent complètement pendant une bonne partie de l'hiver.","question":"Que fait la baie d'Hudson pendant une bonne partie de l'hiver ?","options":["Elle gèle complètement","Elle s'assèche complètement","Elle devient très chaude","Elle change de couleur"],"answer":"Elle gèle complètement"},
      {"text":"La baie de Fundy, entre la Nouvelle-Écosse et le Nouveau-Brunswick, connaît les marées les plus hautes du monde. Le niveau de l'eau peut monter et descendre de plus de quinze mètres en une seule journée. Des bateaux peuvent se retrouver posés sur le sol boueux à marée basse.","question":"Qu'est-ce qui rend la baie de Fundy célèbre ?","options":["Elle a les marées les plus hautes du monde","Elle ne gèle jamais","Elle est entièrement asséchée","Elle est la plus profonde du Canada"],"answer":"Elle a les marées les plus hautes du monde"},
      {"text":"La Terre est divisée en sept grands continents : l'Afrique, l'Amérique du Nord, l'Amérique du Sud, l'Antarctique, l'Asie, l'Europe et l'Océanie. Chacun d'eux a des paysages, des climats et des habitants très différents. L'Asie est de loin le plus peuplé d'entre eux.","question":"Combien y a-t-il de continents sur la Terre ?","options":["Sept","Cinq","Neuf","Quatre"],"answer":"Sept"},
      {"text":"En plus du nord, du sud, de l'est et de l'ouest, il existe des directions intermédiaires sur une carte, comme le nord-est ou le sud-ouest. Ces directions aident à s'orienter encore plus précisément. On les retrouve toutes réunies sur un dessin appelé la rose des vents.","question":"Comment appelle-t-on le dessin qui réunit toutes les directions sur une carte ?","options":["La rose des vents","Le globe terrestre","L'atlas","Le fuseau horaire"],"answer":"La rose des vents"},
      {"text":"Le Canada est le seul pays au monde bordé par trois océans différents. À l'ouest, c'est l'océan Pacifique; à l'est, l'océan Atlantique; et au nord, l'océan Arctique. C'est pourquoi le Canada possède l'un des plus longs littoraux du monde.","question":"Par combien d'océans le Canada est-il bordé ?","options":["Trois","Deux","Quatre","Un seul"],"answer":"Trois"},
      {"text":"Le Canada est si vaste qu'il est divisé en plusieurs fuseaux horaires différents. Quand il est midi à Terre-Neuve, il peut être seulement huit heures et demie du matin en Colombie-Britannique. Il faut donc parfois ajuster l'heure quand on voyage d'un bout à l'autre du pays.","question":"Pourquoi le Canada est-il divisé en plusieurs fuseaux horaires ?","options":["Parce qu'il est très vaste","Parce qu'il n'a qu'une seule saison","Parce qu'il est entouré de montagnes","Parce qu'il n'a pas d'océan"],"answer":"Parce qu'il est très vaste"}
    ],
    history: [
      {"text":"Louis Hébert a été le premier colon à cultiver la terre en Nouvelle-France. Il est arrivé à Québec en 1617 avec sa famille pour y vivre en permanence. Il était aussi apothicaire, un peu comme un pharmacien d'aujourd'hui.","question":"Quel métier exerçait aussi Louis Hébert, en plus d'être cultivateur ?","options":["Apothicaire","Menuisier","Forgeron","Notaire"],"answer":"Apothicaire"},
      {"text":"En 1642, Paul de Chomedey de Maisonneuve a fondé une petite colonie appelée Ville-Marie. Cette colonie était située sur une île au bord du fleuve Saint-Laurent. Elle allait plus tard devenir la ville de Montréal.","question":"Quel nom portait la colonie fondée par Paul de Chomedey de Maisonneuve en 1642 ?","options":["Ville-Marie","Port-Royal","Trois-Rivières","Tadoussac"],"answer":"Ville-Marie"},
      {"text":"Jeanne Mance a fondé l'Hôtel-Dieu de Montréal, le premier hôpital de la ville. Elle voulait soigner les malades et les blessés de la colonie. Cet hôpital existe encore aujourd'hui, plusieurs siècles plus tard.","question":"Qu'est-ce que Jeanne Mance a fondé à Montréal ?","options":["Un hôpital","Une école","Un moulin","Une banque"],"answer":"Un hôpital"},
      {"text":"Marguerite Bourgeoys est arrivée à Ville-Marie en 1653 pour enseigner aux enfants de la colonie. Elle a ouvert la première école de Montréal dans une vieille étable. Elle a aussi fondé une communauté de religieuses enseignantes.","question":"Où Marguerite Bourgeoys a-t-elle ouvert la première école de Montréal ?","options":["Dans une vieille étable","Dans un moulin","Dans une église","Dans un fort"],"answer":"Dans une vieille étable"},
      {"text":"Jean Talon a été le premier grand intendant de la Nouvelle-France. Il voulait que la colonie ait plus d'habitants et produise elle-même ses richesses. Il a encouragé l'agriculture, la pêche et la construction de navires.","question":"Quel titre portait Jean Talon en Nouvelle-France ?","options":["Intendant","Gouverneur","Roi","Évêque"],"answer":"Intendant"},
      {"text":"Entre 1663 et 1673, environ 800 jeunes femmes appelées les filles du roi sont venues s'établir en Nouvelle-France. Le roi de France payait leur voyage pour qu'elles puissent se marier avec les colons. Elles ont beaucoup aidé à faire grandir la population de la colonie.","question":"Comment appelait-on les jeunes femmes venues se marier en Nouvelle-France entre 1663 et 1673 ?","options":["Les filles du roi","Les dames de la cour","Les sœurs grises","Les filles du fleuve"],"answer":"Les filles du roi"},
      {"text":"En Nouvelle-France, les terres étaient souvent divisées en longues bandes étroites le long du fleuve Saint-Laurent. Ce système s'appelait le régime seigneurial. Chaque habitant avait ainsi accès à l'eau pour transporter ses récoltes.","question":"Pourquoi les terres étaient-elles découpées en longues bandes étroites en Nouvelle-France ?","options":["Pour que chaque habitant ait accès à l'eau","Pour éviter les inondations","Pour cacher les maisons","Pour faciliter la chasse"],"answer":"Pour que chaque habitant ait accès à l'eau"},
      {"text":"Les coureurs des bois étaient des jeunes hommes de la Nouvelle-France qui partaient au loin échanger des marchandises avec les nations autochtones. Ils rapportaient surtout des fourrures de castor. Ils connaissaient très bien les rivières et les forêts.","question":"Que rapportaient surtout les coureurs des bois de leurs voyages ?","options":["Des fourrures de castor","Des épices","Des poissons séchés","Du sucre d'érable"],"answer":"Des fourrures de castor"},
      {"text":"En Europe, les gens aimaient beaucoup les chapeaux faits avec de la fourrure de castor. C'est pourquoi le commerce des fourrures est devenu très important en Nouvelle-France. Les Autochtones et les colons échangeaient souvent des peaux contre des outils.","question":"Pourquoi le commerce des fourrures était-il si important en Nouvelle-France ?","options":["Les chapeaux de castor étaient très demandés en Europe","Le castor donnait beaucoup de viande","Les castors étaient sacrés","La fourrure servait à faire des bateaux"],"answer":"Les chapeaux de castor étaient très demandés en Europe"},
      {"text":"Le comte de Frontenac a été gouverneur de la Nouvelle-France à deux reprises. Il a fait construire des forts pour protéger la colonie. Il est resté célèbre pour son caractère énergique.","question":"Quel titre occupait le comte de Frontenac en Nouvelle-France ?","options":["Gouverneur","Intendant","Évêque","Capitaine de navire"],"answer":"Gouverneur"},
      {"text":"La ville de Québec est entourée de murs de pierre appelés fortifications. Ils ont été construits pour protéger la ville contre des attaques. Aujourd'hui, Québec est la seule ville fortifiée d'Amérique du Nord au nord du Mexique.","question":"Pourquoi les fortifications de Québec ont-elles été construites ?","options":["Pour protéger la ville contre des attaques","Pour empêcher les inondations","Pour garder les animaux","Pour décorer la ville"],"answer":"Pour protéger la ville contre des attaques"},
      {"text":"Les habitants de la Nouvelle-France cultivaient surtout le blé et élevaient des animaux comme les vaches et les poules. L'hiver, ils devaient faire des réserves de nourriture parce que la saison froide durait longtemps. Beaucoup de familles vivaient près du fleuve Saint-Laurent.","question":"Pourquoi les habitants devaient-ils faire des réserves de nourriture ?","options":["Parce que l'hiver durait longtemps","Parce qu'il n'y avait pas de marché","Parce que les récoltes étaient interdites","Parce que les animaux mangeaient tout"],"answer":"Parce que l'hiver durait longtemps"},
      {"text":"En 1759, une bataille importante a eu lieu près de la ville de Québec, sur un terrain appelé les plaines d'Abraham. Les armées françaises et britanniques s'y sont affrontées pour le contrôle de la colonie. Cette bataille a marqué un tournant dans l'histoire de la Nouvelle-France.","question":"Où la bataille de 1759 entre les armées françaises et britanniques a-t-elle eu lieu ?","options":["Sur les plaines d'Abraham","À Ville-Marie","À Tadoussac","À Gaspé"],"answer":"Sur les plaines d'Abraham"},
      {"text":"En 1763, un traité signé à Paris a mis fin à la guerre entre la France et l'Angleterre. La France a alors cédé la Nouvelle-France à l'Angleterre. Les habitants de la colonie sont devenus des sujets britanniques.","question":"Qu'est-ce que la France a fait en signant le traité de Paris en 1763 ?","options":["Elle a cédé la Nouvelle-France à l'Angleterre","Elle a acheté la Louisiane","Elle a construit un nouveau fort","Elle a envoyé plus de colons"],"answer":"Elle a cédé la Nouvelle-France à l'Angleterre"},
      {"text":"La Compagnie de la Baie d'Hudson a été fondée en 1670 pour faire le commerce des fourrures. Elle a construit des postes de traite tout autour de la baie d'Hudson. C'est l'une des plus vieilles compagnies encore actives aujourd'hui.","question":"En quelle année la Compagnie de la Baie d'Hudson a-t-elle été fondée ?","options":["1670","1608","1759","1867"],"answer":"1670"},
      {"text":"Trois-Rivières a été fondée en 1634 par Laviolette, un peu après Québec. Cette ville est située à l'endroit où la rivière Saint-Maurice se jette dans le fleuve Saint-Laurent. Elle est devenue un important centre pour le commerce des fourrures.","question":"À quel endroit la ville de Trois-Rivières a-t-elle été fondée ?","options":["Là où la rivière Saint-Maurice rejoint le fleuve","Sur une île au milieu de l'océan","Au sommet d'une montagne","Près des chutes Niagara"],"answer":"Là où la rivière Saint-Maurice rejoint le fleuve"},
      {"text":"Étienne Brûlé a été l'un des premiers Européens à explorer la région des Grands Lacs. Il vivait souvent parmi les nations autochtones pour apprendre leurs langues. Ses connaissances ont beaucoup aidé les explorateurs venus après lui.","question":"Pourquoi Étienne Brûlé vivait-il souvent parmi les nations autochtones ?","options":["Pour apprendre leurs langues","Pour construire des châteaux","Pour fuir la guerre","Pour cultiver du blé"],"answer":"Pour apprendre leurs langues"},
      {"text":"Louis Jolliet, né en Nouvelle-France près de Québec, a exploré le fleuve Mississippi en 1673 avec le père Jacques Marquette. Ensemble, ils ont dessiné une des premières cartes de ce grand fleuve. Leur voyage a permis de mieux connaître le centre de l'Amérique du Nord.","question":"Quel grand fleuve Louis Jolliet a-t-il exploré en 1673 ?","options":["Le Mississippi","Le Saint-Laurent","L'Amazone","Le Nil"],"answer":"Le Mississippi"},
      {"text":"Pierre de La Vérendrye a exploré l'ouest de l'Amérique du Nord au dix-huitième siècle. Il cherchait un chemin vers une mer de l'Ouest qu'il croyait exister. Ses voyages ont permis de mieux connaître les Prairies canadiennes.","question":"Que cherchait Pierre de La Vérendrye durant ses explorations ?","options":["Un chemin vers une mer de l'Ouest","De l'or caché","Une nouvelle capitale","Un passage vers l'Égypte"],"answer":"Un chemin vers une mer de l'Ouest"},
      {"text":"Dans chaque seigneurie de la Nouvelle-France, il y avait souvent un moulin banal pour moudre le grain. Les habitants devaient utiliser ce moulin et payer une petite redevance au seigneur. Le moulin était donc un endroit très important pour la communauté.","question":"À quoi servait le moulin banal dans une seigneurie ?","options":["À moudre le grain","À fabriquer des chapeaux","À construire des bateaux","À garder les animaux"],"answer":"À moudre le grain"},
      {"text":"Les peuples iroquoiens vivaient dans de longues maisons en bois appelées maisons longues. Plusieurs familles y habitaient ensemble. Ils cultivaient le maïs, les haricots et la courge, qu'on appelle les trois sœurs.","question":"Comment s'appellent le maïs, les haricots et la courge cultivés ensemble par les peuples iroquoiens ?","options":["Les trois sœurs","Les trois frères","Les trois récoltes","Les trois trésors"],"answer":"Les trois sœurs"},
      {"text":"Les peuples algonquiens se déplaçaient souvent pour suivre le gibier et changer de territoire de chasse. Ils habitaient dans des wigwams, des habitations légères faciles à transporter. La chasse et la pêche étaient très importantes pour leur mode de vie.","question":"Pourquoi les peuples algonquiens se déplaçaient-ils souvent ?","options":["Pour suivre le gibier","Pour éviter les inondations","Pour trouver de l'or","Pour fuir les tempêtes de sable"],"answer":"Pour suivre le gibier"},
      {"text":"La nation huronne-wendat habitait près de la baie Georgienne avant l'arrivée des Européens. Ce peuple était reconnu pour ses talents de commerçants. Les Hurons-Wendat sont devenus des alliés importants des Français.","question":"Pour quel talent la nation huronne-wendat était-elle reconnue ?","options":["Le commerce","La navigation en mer","La construction de pyramides","L'élevage de chevaux"],"answer":"Le commerce"},
      {"text":"La Confédération haudenosaunee unissait plusieurs nations, dont les Mohawks et les Senecas. Ces nations avaient décidé de vivre en paix entre elles et de s'entraider. On l'appelle aussi la Confédération iroquoise.","question":"Pourquoi les nations de la Confédération haudenosaunee se sont-elles unies ?","options":["Pour vivre en paix et s'entraider","Pour construire des châteaux","Pour naviguer sur l'océan","Pour cultiver des oliviers"],"answer":"Pour vivre en paix et s'entraider"},
      {"text":"Les Inuits habitent les régions arctiques du Canada, où il fait très froid. Ils ont appris à construire des igloos, des abris faits de blocs de neige. Ils chassaient le phoque et le caribou pour se nourrir et fabriquer des vêtements chauds.","question":"Avec quoi les Inuits construisaient-ils leurs igloos ?","options":["Des blocs de neige","Des troncs d'arbres","Des briques de terre","Des peaux de castor"],"answer":"Des blocs de neige"},
      {"text":"Le peuple mi'kmaq vit depuis très longtemps dans la région de l'Atlantique, notamment en Nouvelle-Écosse et au Nouveau-Brunswick. Les Mi'kmaq pêchaient beaucoup et utilisaient des canots d'écorce pour se déplacer. Ils ont été parmi les premiers peuples à rencontrer les explorateurs européens.","question":"Dans quelle région le peuple mi'kmaq vit-il depuis longtemps ?","options":["La région de l'Atlantique","Les montagnes Rocheuses","Le désert du Sahara","Les plaines de l'Ouest"],"answer":"La région de l'Atlantique"},
      {"text":"Le peuple métis est né des mariages entre des Européens et des Autochtones, surtout dans l'Ouest canadien. Les Métis ont développé leur propre langue, appelée le mitchif, ainsi que leurs propres traditions. Ils ont joué un rôle important dans le commerce des fourrures.","question":"Comment s'appelle la langue développée par les Métis ?","options":["Le mitchif","Le gaélique","Le patois","Le créole"],"answer":"Le mitchif"},
      {"text":"Certaines nations autochtones fabriquaient des ceintures de wampum avec de petites perles violettes et blanches. Ces ceintures servaient à sceller des ententes importantes entre nations. Elles racontaient aussi des événements marquants sous forme de motifs.","question":"À quoi servaient les ceintures de wampum ?","options":["À sceller des ententes importantes","À décorer les canots","À protéger contre le froid","À transporter de l'eau"],"answer":"À sceller des ententes importantes"},
      {"text":"Le canot d'écorce de bouleau a été inventé par les Autochtones bien avant l'arrivée des Européens. Il était léger, facile à porter et parfait pour naviguer sur les rivières. Les explorateurs et les coureurs des bois l'ont rapidement adopté pour leurs voyages.","question":"Pourquoi le canot d'écorce de bouleau était-il si pratique ?","options":["Il était léger et facile à porter","Il pouvait voler","Il était fait de métal solide","Il flottait sans jamais bouger"],"answer":"Il était léger et facile à porter"},
      {"text":"Les Autochtones ont inventé des raquettes à neige pour marcher plus facilement dans la neige épaisse. Ces raquettes répartissent le poids du corps sur une plus grande surface. Les colons de la Nouvelle-France ont vite appris à les utiliser durant l'hiver.","question":"À quoi servent les raquettes à neige ?","options":["À marcher plus facilement dans la neige épaisse","À traverser les rivières","À grimper les montagnes rocheuses","À chasser les poissons"],"answer":"À marcher plus facilement dans la neige épaisse"},
      {"text":"Au fil des siècles, plusieurs traités ont été signés entre les nations autochtones et la Couronne britannique. Ces ententes portaient souvent sur le partage des terres et des ressources. Elles sont encore importantes aujourd'hui pour comprendre les relations entre les peuples.","question":"Sur quoi portaient souvent les traités signés entre les nations autochtones et la Couronne ?","options":["Le partage des terres et des ressources","La construction de pyramides","Le commerce du sucre","La création de nouvelles langues"],"answer":"Le partage des terres et des ressources"},
      {"text":"Un pow-wow est une grande fête autochtone où l'on danse, chante et joue du tambour. Les familles se rassemblent pour célébrer leur culture et partager des traditions. Ces rassemblements existent encore aujourd'hui partout au Canada.","question":"Que font les gens durant un pow-wow ?","options":["Ils dansent, chantent et jouent du tambour","Ils construisent des châteaux","Ils font la course de chevaux","Ils naviguent sur l'océan"],"answer":"Ils dansent, chantent et jouent du tambour"},
      {"text":"Vers l'an 1000, des explorateurs vikings venus de Scandinavie ont établi un petit campement à L'Anse aux Meadows, à Terre-Neuve. C'est le plus ancien site connu de la présence européenne en Amérique du Nord. Les Vikings n'y sont pas restés très longtemps.","question":"Où se trouve le site viking de L'Anse aux Meadows ?","options":["À Terre-Neuve","En Ontario","Au Nunavut","En Colombie-Britannique"],"answer":"À Terre-Neuve"},
      {"text":"En 1497, l'explorateur John Cabot a traversé l'Atlantique pour le compte de l'Angleterre. Il a atteint les côtes de ce qui deviendra Terre-Neuve. Son voyage a permis à l'Angleterre de réclamer des terres en Amérique du Nord.","question":"Pour quel pays John Cabot voyageait-il en 1497 ?","options":["L'Angleterre","L'Espagne","Le Portugal","La Hollande"],"answer":"L'Angleterre"},
      {"text":"Henry Hudson a exploré une grande baie du nord du Canada, qui porte aujourd'hui son nom. Il cherchait un passage pour atteindre l'Asie plus rapidement. La baie d'Hudson est devenue un lieu important pour le commerce des fourrures.","question":"Que cherchait Henry Hudson en explorant le nord du Canada ?","options":["Un passage pour atteindre l'Asie","De l'or caché","Une nouvelle capitale","Des mines de diamants"],"answer":"Un passage pour atteindre l'Asie"},
      {"text":"Le 1er juillet 1867, quatre colonies se sont unies pour former le Canada. Cette union s'appelle la Confédération canadienne. Depuis ce jour, le Canada fête son anniversaire chaque année le 1er juillet.","question":"Combien de colonies se sont unies pour former le Canada en 1867 ?","options":["Quatre","Deux","Dix","Six"],"answer":"Quatre"},
      {"text":"Sir John A. Macdonald a été le tout premier premier ministre du Canada. Il a occupé ce rôle à partir de 1867. Il a beaucoup travaillé à unir les différentes régions du pays.","question":"Quel poste Sir John A. Macdonald a-t-il occupé à partir de 1867 ?","options":["Premier ministre du Canada","Gouverneur de la Nouvelle-France","Roi d'Angleterre","Maire de Montréal"],"answer":"Premier ministre du Canada"},
      {"text":"En 1885, le dernier clou du chemin de fer Canadien Pacifique a été planté. Ce chemin de fer reliait enfin la côte atlantique à la côte pacifique. Il a permis de transporter plus facilement les gens et les marchandises partout au pays.","question":"Qu'est-ce que le chemin de fer Canadien Pacifique a permis de relier ?","options":["La côte atlantique à la côte pacifique","Le Canada à l'Europe","Montréal à Paris","Le Nord au pôle Sud"],"answer":"La côte atlantique à la côte pacifique"},
      {"text":"Le drapeau canadien avec la feuille d'érable rouge a été adopté officiellement en 1965. Avant cette date, le Canada utilisait un drapeau différent. La feuille d'érable est un symbole très important pour les Canadiens.","question":"En quelle année le drapeau à la feuille d'érable a-t-il été adopté ?","options":["1965","1867","1608","1759"],"answer":"1965"},
      {"text":"En 1918, les femmes ont obtenu le droit de voter aux élections fédérales au Canada. Avant cette date, seuls les hommes pouvaient voter. Ce changement a marqué une étape importante pour l'égalité entre les hommes et les femmes.","question":"Qu'ont obtenu les femmes canadiennes en 1918 ?","options":["Le droit de voter aux élections fédérales","Le droit de conduire une voiture","Le droit de posséder une ferme","Le droit de voyager en train"],"answer":"Le droit de voter aux élections fédérales"},
      {"text":"Alexander Graham Bell a inventé le téléphone alors qu'il vivait en partie au Canada. Il a fait breveter son invention en 1876. Grâce à lui, les gens ont pu communiquer à distance beaucoup plus facilement.","question":"Quelle invention est associée à Alexander Graham Bell ?","options":["Le téléphone","La radio","L'ampoule électrique","L'avion"],"answer":"Le téléphone"},
      {"text":"En 1864, des représentants des colonies britanniques d'Amérique du Nord se sont réunis à Charlottetown. Ils ont discuté ensemble de la possibilité de s'unir pour former un seul pays. Cette rencontre est considérée comme le point de départ de la Confédération canadienne.","question":"Dans quelle ville la rencontre de 1864 sur l'union des colonies a-t-elle eu lieu ?","options":["Charlottetown","Ottawa","Toronto","Québec"],"answer":"Charlottetown"},
      {"text":"En 1857, la reine Victoria a choisi la ville d'Ottawa comme capitale du Canada. Cette ville se trouvait à la frontière entre le Haut-Canada et le Bas-Canada, ce qui semblait un bon compromis. Ottawa est encore la capitale du Canada aujourd'hui.","question":"Qui a choisi Ottawa comme capitale du Canada en 1857 ?","options":["La reine Victoria","Jacques Cartier","Samuel de Champlain","John A. Macdonald"],"answer":"La reine Victoria"},
      {"text":"Au dix-neuvième siècle, un réseau secret appelé le chemin de fer clandestin aidait des personnes à fuir l'esclavage aux États-Unis. Plusieurs d'entre elles trouvaient refuge au Canada, où l'esclavage était interdit. Ce réseau n'était pas un vrai train, mais un ensemble de routes et de caches secrètes.","question":"Qu'était vraiment le chemin de fer clandestin ?","options":["Un ensemble de routes et de caches secrètes","Un vrai train souterrain","Une compagnie de bateaux","Une école secrète"],"answer":"Un ensemble de routes et de caches secrètes"},
      {"text":"En 1999, un nouveau territoire appelé le Nunavut a été créé dans le nord du Canada. Ce territoire a été formé pour donner plus de pouvoir aux Inuits sur leurs terres. Le mot Nunavut signifie « notre terre » en inuktitut.","question":"Que signifie le mot Nunavut en inuktitut ?","options":["Notre terre","Grande rivière","Terre gelée","Pays du Nord"],"answer":"Notre terre"},
      {"text":"Le Nil est un très long fleuve qui traverse l'Égypte. Chaque année, ses crues déposaient une terre fertile sur ses rives. Grâce à cela, les Égyptiens de l'Antiquité pouvaient cultiver du blé et nourrir leur population.","question":"Pourquoi les crues du Nil étaient-elles importantes pour les Égyptiens ?","options":["Elles rendaient la terre fertile pour l'agriculture","Elles servaient à fabriquer des bateaux","Elles refroidissaient le désert","Elles créaient de l'or"],"answer":"Elles rendaient la terre fertile pour l'agriculture"},
      {"text":"Les Égyptiens de l'Antiquité écrivaient avec des petits dessins appelés hiéroglyphes. Chaque dessin pouvait représenter un son ou une idée. Pendant longtemps, personne ne savait comment lire ces symboles anciens.","question":"Comment s'appelle l'écriture égyptienne faite de petits dessins ?","options":["Les hiéroglyphes","Le cunéiforme","L'alphabet grec","Les runes"],"answer":"Les hiéroglyphes"},
      {"text":"Les Égyptiens de l'Antiquité croyaient en une vie après la mort. Pour préparer le corps à ce voyage, ils le momifiaient avec des bandelettes et des huiles spéciales. Les momies étaient ensuite placées dans des tombeaux.","question":"Pourquoi les Égyptiens momifiaient-ils les corps ?","options":["Parce qu'ils croyaient en une vie après la mort","Pour les vendre au marché","Pour les protéger du soleil","Pour en faire des statues"],"answer":"Parce qu'ils croyaient en une vie après la mort"},
      {"text":"Le Grand Sphinx de Gizeh est une immense statue avec un corps de lion et une tête humaine. Il se trouve tout près des grandes pyramides d'Égypte. C'est l'une des plus grandes statues jamais construites dans l'Antiquité.","question":"Quelle forme a le corps du Grand Sphinx de Gizeh ?","options":["Un corps de lion","Un corps de cheval","Un corps d'aigle","Un corps de serpent"],"answer":"Un corps de lion"},
      {"text":"Cléopâtre a été une célèbre reine d'Égypte dans l'Antiquité. Elle était connue pour son intelligence et son habileté à diriger son pays. Elle a été l'une des dernières souveraines de l'Égypte ancienne.","question":"Qu'est-ce qui rendait Cléopâtre célèbre selon le texte ?","options":["Son intelligence et son habileté à diriger","Sa taille immense","Ses inventions mécaniques","Ses voyages en Chine"],"answer":"Son intelligence et son habileté à diriger"},
      {"text":"Les Égyptiens de l'Antiquité fabriquaient une sorte de papier appelé papyrus à partir d'une plante qui poussait le long du Nil. Ce papyrus leur servait à écrire des textes et à dessiner. Le mot « papier » vient d'ailleurs du mot papyrus.","question":"À partir de quoi les Égyptiens fabriquaient-ils le papyrus ?","options":["Une plante qui poussait le long du Nil","De la laine de mouton","Des peaux d'animaux","Du sable du désert"],"answer":"Une plante qui poussait le long du Nil"},
      {"text":"Les premiers Jeux olympiques ont eu lieu dans la Grèce antique, il y a très longtemps. Des athlètes de différentes cités grecques venaient y concourir en l'honneur du dieu Zeus. Pendant les jeux, les guerres entre les cités étaient parfois interrompues.","question":"En l'honneur de quel dieu les premiers Jeux olympiques avaient-ils lieu ?","options":["Zeus","Osiris","Neptune","Apollon"],"answer":"Zeus"},
      {"text":"Dans la ville d'Athènes, en Grèce antique, les citoyens pouvaient voter pour décider des lois de la cité. On appelle ce système la démocratie, un mot qui signifie « le pouvoir du peuple ». Toutefois, seuls certains habitants avaient le droit de voter à cette époque.","question":"Que signifie le mot « démocratie » ?","options":["Le pouvoir du peuple","Le pouvoir des rois","Le pouvoir des dieux","Le pouvoir de l'armée"],"answer":"Le pouvoir du peuple"},
      {"text":"Les Grecs de l'Antiquité racontaient des histoires sur des dieux et des déesses qui vivaient, selon eux, sur le mont Olympe. Ces récits s'appellent la mythologie grecque. Zeus était considéré comme le roi de tous les dieux.","question":"Où les dieux grecs vivaient-ils, selon la mythologie ?","options":["Sur le mont Olympe","Dans le désert du Sahara","Au fond de la mer Méditerranée","Dans les pyramides"],"answer":"Sur le mont Olympe"},
      {"text":"Le Parthénon est un ancien temple grec construit sur une colline d'Athènes appelée l'Acropole. Il était dédié à la déesse Athéna. Ses grandes colonnes de pierre sont encore admirées aujourd'hui par les visiteurs.","question":"À quelle déesse le Parthénon était-il dédié ?","options":["Athéna","Isis","Vénus","Diane"],"answer":"Athéna"},
      {"text":"Les Grecs de l'Antiquité ont créé leur propre alphabet, avec des lettres comme alpha et bêta. Cet alphabet a beaucoup influencé d'autres systèmes d'écriture, dont l'alphabet que nous utilisons aujourd'hui. Les mots alpha et bêta ont même donné le mot « alphabet ».","question":"Quelles sont les deux premières lettres de l'alphabet grec, mentionnées dans le texte ?","options":["Alpha et bêta","A et B","Delta et gamma","Oméga et sigma"],"answer":"Alpha et bêta"},
      {"text":"Dans la Grèce antique, les gens aimaient assister à des pièces de théâtre présentées en plein air. Ces spectacles se déroulaient dans de grands théâtres en pierre construits à flanc de colline. Les acteurs portaient parfois des masques pour représenter leurs personnages.","question":"Que portaient parfois les acteurs grecs pour représenter leurs personnages ?","options":["Des masques","Des couronnes d'or","Des capes rouges","Des chapeaux pointus"],"answer":"Des masques"},
      {"text":"Les Romains de l'Antiquité ont construit un immense réseau de routes pour relier les villes de leur empire. Ces routes étaient si bien faites que certaines existent encore aujourd'hui. Elles permettaient aux soldats et aux marchands de voyager plus rapidement.","question":"Pourquoi les Romains ont-ils construit un grand réseau de routes ?","options":["Pour relier les villes de leur empire","Pour cacher leurs trésors","Pour éviter les montagnes","Pour cultiver du blé"],"answer":"Pour relier les villes de leur empire"},
      {"text":"Le Colisée de Rome est un immense amphithéâtre construit il y a près de deux mille ans. Des milliers de personnes pouvaient s'y rassembler pour assister à des spectacles. C'est aujourd'hui l'un des monuments les plus visités du monde.","question":"Combien de personnes pouvaient se rassembler au Colisée ?","options":["Des milliers","Une dizaine","Une centaine","Un million"],"answer":"Des milliers"},
      {"text":"Jules César a été un chef militaire et politique très puissant de la Rome antique. Il a conquis de nombreux territoires pour agrandir l'Empire romain. Le septième mois de l'année, juillet, tire son nom de Jules César.","question":"De quel personnage le mois de juillet tire-t-il son nom ?","options":["Jules César","Auguste","Néron","Hadrien"],"answer":"Jules César"},
      {"text":"Les Romains ont construit de longs aqueducs pour transporter l'eau depuis les montagnes jusqu'aux villes. Certains aqueducs traversaient des vallées grâce à d'immenses arches de pierre. Cette eau servait à boire, mais aussi à alimenter les bains publics.","question":"À quoi servaient les aqueducs romains ?","options":["À transporter l'eau jusqu'aux villes","À défendre les frontières","À cultiver des légumes","À fabriquer des vêtements"],"answer":"À transporter l'eau jusqu'aux villes"},
      {"text":"Les Romains de l'Antiquité utilisaient des lettres pour écrire les nombres, comme I, V, X et C. On appelle ce système les chiffres romains. On peut encore les voir aujourd'hui sur certaines horloges.","question":"Où peut-on encore voir des chiffres romains aujourd'hui, selon le texte ?","options":["Sur certaines horloges","Sur les drapeaux","Sur les billets d'avion","Sur les cartes de hockey"],"answer":"Sur certaines horloges"},
      {"text":"Les Romains parlaient une langue appelée le latin. Cette langue s'est répandue dans tout l'Empire romain, qui était très vaste. Aujourd'hui, plusieurs langues comme le français, l'espagnol et l'italien viennent du latin.","question":"De quelle ancienne langue le français est-il issu ?","options":["Le latin","Le grec","L'arabe","Le celte"],"answer":"Le latin"},
      {"text":"Au Moyen Âge, les chevaliers suivaient un ensemble de règles appelé le code de la chevalerie. Ils devaient être braves, loyaux et protéger les plus faibles. Devenir chevalier demandait de nombreuses années d'entraînement.","question":"Comment s'appelaient les règles que suivaient les chevaliers au Moyen Âge ?","options":["Le code de la chevalerie","Le code seigneurial","Le code des marchands","Le code royal"],"answer":"Le code de la chevalerie"},
      {"text":"Plusieurs châteaux du Moyen Âge étaient entourés d'un fossé rempli d'eau appelé une douve. Ce fossé rendait plus difficile l'accès au château pour des ennemis. On traversait souvent la douve grâce à un pont-levis qu'on pouvait relever.","question":"Comment appelait-on le fossé rempli d'eau autour d'un château médiéval ?","options":["Une douve","Un donjon","Une herse","Un rempart"],"answer":"Une douve"},
      {"text":"Au Moyen Âge, la société était organisée selon un système appelé la féodalité. Le roi donnait des terres à des seigneurs, qui devaient ensuite le protéger et lui obéir. Les paysans, eux, travaillaient la terre pour les seigneurs.","question":"Que devaient faire les seigneurs en échange des terres reçues du roi ?","options":["Le protéger et lui obéir","Lui construire des pyramides","Lui envoyer des lettres chaque jour","Lui offrir tous leurs chevaux"],"answer":"Le protéger et lui obéir"},
      {"text":"Au Moyen Âge, des marchands venus de partout se rassemblaient dans les villes pour de grandes foires. On pouvait y acheter des épices, des tissus et bien d'autres marchandises. Ces foires duraient parfois plusieurs jours.","question":"Que pouvait-on acheter dans les grandes foires médiévales, selon le texte ?","options":["Des épices et des tissus","Des voitures","Des livres imprimés","Des ordinateurs"],"answer":"Des épices et des tissus"},
      {"text":"Vers 1440, un homme nommé Johannes Gutenberg a inventé une nouvelle façon d'imprimer des livres en Allemagne. Grâce à sa presse, on pouvait produire beaucoup plus de livres, et plus rapidement qu'avant. Avant cette invention, les livres étaient copiés à la main, ce qui prenait énormément de temps.","question":"Qu'est-ce que Johannes Gutenberg a inventé vers 1440 ?","options":["Une presse à imprimer","Une boussole","Un moulin à eau","Un télescope"],"answer":"Une presse à imprimer"},
      {"text":"Marco Polo était un marchand et voyageur italien du Moyen Âge. Il a parcouru un très long chemin jusqu'en Chine, où il a rencontré le grand empereur mongol Kublai Khan. À son retour, il a raconté ses aventures dans un livre qui a fasciné bien des lecteurs.","question":"Jusqu'où Marco Polo a-t-il voyagé, selon le texte ?","options":["Jusqu'en Chine","Jusqu'en Égypte","Jusqu'au Canada","Jusqu'en Grèce"],"answer":"Jusqu'en Chine"},
      {"text":"Au Moyen Âge, les gens ont construit de grandes cathédrales avec de hautes tours et de magnifiques vitraux colorés. Ces constructions pouvaient prendre plus de cent ans à terminer. Les vitraux racontaient souvent des histoires religieuses en images.","question":"Que racontaient souvent les vitraux des cathédrales médiévales ?","options":["Des histoires religieuses","Des recettes de cuisine","Des batailles navales","Des cartes du monde"],"answer":"Des histoires religieuses"},
      {"text":"Avant de devenir chevalier, un jeune garçon du Moyen Âge devait d'abord servir comme écuyer. L'écuyer aidait un chevalier, s'occupait de ses armes et apprenait à monter à cheval. Cet entraînement pouvait durer plusieurs années.","question":"Que faisait un écuyer avant de devenir chevalier ?","options":["Il aidait un chevalier et apprenait à monter à cheval","Il gouvernait une ville","Il cultivait des vignes","Il naviguait sur un bateau"],"answer":"Il aidait un chevalier et apprenait à monter à cheval"},
      {"text":"Les Vikings, venus des pays scandinaves, étaient d'habiles navigateurs. Ils construisaient de longs bateaux appelés drakkars, assez légers pour naviguer sur les rivières et assez solides pour traverser l'océan. Leurs voyages les ont menés jusqu'en Amérique du Nord.","question":"Comment s'appelaient les bateaux construits par les Vikings ?","options":["Des drakkars","Des galions","Des caravelles","Des radeaux"],"answer":"Des drakkars"},
      {"text":"Au Moyen Âge, les chevaliers participaient parfois à des tournois pour montrer leur habileté au combat. Lors d'une joute, deux chevaliers à cheval essayaient de se toucher avec une longue lance. Ces événements attiraient beaucoup de spectateurs.","question":"Que faisaient deux chevaliers lors d'une joute ?","options":["Ils essayaient de se toucher avec une lance","Ils couraient un marathon","Ils construisaient un pont","Ils chantaient une chanson"],"answer":"Ils essayaient de se toucher avec une lance"},
      {"text":"En 1492, l'explorateur Christophe Colomb a traversé l'océan Atlantique avec trois navires. Il cherchait une nouvelle route vers l'Asie, mais il est plutôt arrivé en Amérique. Ce voyage a changé pour toujours les relations entre l'Europe et l'Amérique.","question":"Que cherchait Christophe Colomb lors de son voyage de 1492 ?","options":["Une nouvelle route vers l'Asie","Une mine d'or au Canada","Un passage vers l'Afrique","Une île déserte"],"answer":"Une nouvelle route vers l'Asie"},
      {"text":"L'expédition dirigée par Ferdinand Magellan a été la première à faire le tour du monde en bateau. Le voyage a duré près de trois ans et a été très difficile. Magellan lui-même est mort en chemin, mais une partie de son équipage a terminé le voyage.","question":"Combien de temps a duré l'expédition de Magellan autour du monde ?","options":["Près de trois ans","Une semaine","Dix ans","Un mois"],"answer":"Près de trois ans"},
      {"text":"Vasco de Gama était un explorateur portugais qui a trouvé une route maritime pour aller de l'Europe jusqu'en Inde. Il a contourné le sud de l'Afrique pour y arriver. Grâce à lui, le commerce des épices entre l'Europe et l'Asie est devenu plus facile.","question":"Quel continent Vasco de Gama a-t-il contourné pour atteindre l'Inde ?","options":["L'Afrique","L'Amérique","L'Australie","L'Antarctique"],"answer":"L'Afrique"},
      {"text":"Zheng He était un grand navigateur chinois qui a dirigé d'immenses flottes de bateaux il y a plusieurs siècles. Ses expéditions l'ont mené jusqu'en Afrique et au Moyen-Orient. Ses navires étaient parmi les plus grands construits à cette époque.","question":"Jusqu'où les expéditions de Zheng He l'ont-elles mené, selon le texte ?","options":["Jusqu'en Afrique et au Moyen-Orient","Jusqu'en Amérique du Nord","Jusqu'au pôle Nord","Jusqu'en Australie"],"answer":"Jusqu'en Afrique et au Moyen-Orient"},
      {"text":"Le continent américain tire son nom d'Amerigo Vespucci, un explorateur italien. Il a compris que les terres découvertes par Christophe Colomb formaient un nouveau continent, et non l'Asie. Des cartographes ont ensuite utilisé son prénom pour nommer ces terres.","question":"De quel explorateur le mot « Amérique » tire-t-il son nom ?","options":["Amerigo Vespucci","Christophe Colomb","Jacques Cartier","Marco Polo"],"answer":"Amerigo Vespucci"},
      {"text":"Francis Drake était un navigateur anglais qui a réussi à faire le tour du monde à bord de son navire. Il a rapporté beaucoup de richesses en Angleterre après son voyage. La reine d'Angleterre l'a fait chevalier pour le remercier.","question":"Qu'a fait la reine d'Angleterre pour remercier Francis Drake ?","options":["Elle l'a fait chevalier","Elle lui a donné un château","Elle l'a nommé roi","Elle a construit une statue de lui en or"],"answer":"Elle l'a fait chevalier"},
      {"text":"Leif Erikson était un explorateur viking qui aurait atteint l'Amérique du Nord bien avant Christophe Colomb. Il venait du Groenland et cherchait de nouvelles terres à explorer. Certains historiens croient qu'il a débarqué à Terre-Neuve.","question":"D'où venait l'explorateur viking Leif Erikson ?","options":["Du Groenland","De l'Espagne","De l'Italie","De l'Égypte"],"answer":"Du Groenland"},
      {"text":"Ibn Battuta était un grand voyageur né en Afrique du Nord il y a plusieurs siècles. Il a parcouru des dizaines de milliers de kilomètres à travers l'Afrique, l'Asie et le Moyen-Orient. Il a écrit un livre pour raconter tout ce qu'il avait vu durant ses voyages.","question":"Qu'a fait Ibn Battuta pour raconter ses voyages ?","options":["Il a écrit un livre","Il a peint une fresque","Il a composé une chanson","Il a construit un musée"],"answer":"Il a écrit un livre"},
      {"text":"La roue est l'une des plus anciennes et des plus importantes inventions de l'histoire humaine. Elle a été inventée il y a plusieurs milliers d'années, probablement en Mésopotamie. Grâce à la roue, il est devenu beaucoup plus facile de transporter des objets lourds.","question":"Où la roue aurait-elle été inventée, selon le texte ?","options":["En Mésopotamie","En France","Au Canada","En Australie"],"answer":"En Mésopotamie"},
      {"text":"La boussole a été inventée en Chine il y a très longtemps. Cet outil utilise une aiguille aimantée qui pointe toujours vers le nord. Les marins l'ont ensuite utilisée pour mieux se repérer en mer.","question":"Quel pays a inventé la boussole, selon le texte ?","options":["La Chine","L'Espagne","Le Canada","L'Angleterre"],"answer":"La Chine"},
      {"text":"Le papier a été inventé en Chine il y a environ deux mille ans. Avant cette invention, les gens écrivaient sur des matériaux plus difficiles à utiliser, comme la pierre ou le bambou. L'invention du papier a rendu l'écriture beaucoup plus facile.","question":"Sur quels matériaux les gens écrivaient-ils avant l'invention du papier, selon le texte ?","options":["La pierre ou le bambou","Le verre ou le métal","La glace ou le sable","Le plastique ou le carton"],"answer":"La pierre ou le bambou"},
      {"text":"Thomas Edison est reconnu pour avoir amélioré l'ampoule électrique à la fin du dix-neuvième siècle. Son ampoule pouvait rester allumée beaucoup plus longtemps que les modèles précédents. Cette invention a changé la façon dont les gens éclairaient leur maison.","question":"Quelle invention est associée à Thomas Edison dans le texte ?","options":["L'ampoule électrique","Le téléphone","L'avion","L'automobile"],"answer":"L'ampoule électrique"},
      {"text":"Au Moyen Âge, des moines construisaient de grandes horloges mécaniques pour connaître l'heure des prières. Ces horloges étaient installées dans les tours des monastères et des églises. Elles ont été parmi les premières horloges mécaniques en Europe.","question":"Pourquoi les moines du Moyen Âge construisaient-ils des horloges mécaniques ?","options":["Pour connaître l'heure des prières","Pour prédire la météo","Pour mesurer la vitesse du vent","Pour compter les récoltes"],"answer":"Pour connaître l'heure des prières"},
      {"text":"Il y a plus de cinq mille ans, les Sumériens de Mésopotamie ont inventé une des premières écritures au monde. Ils traçaient de petits signes en forme de coins dans de l'argile molle. On appelle cette écriture le cunéiforme.","question":"Comment s'appelle l'ancienne écriture inventée par les Sumériens ?","options":["Le cunéiforme","Les hiéroglyphes","L'alphabet latin","Le braille"],"answer":"Le cunéiforme"},
      {"text":"James Watt a grandement amélioré la machine à vapeur à la fin du dix-huitième siècle. Cette machine a permis de faire fonctionner des usines et, plus tard, des trains. Son invention a changé la façon dont les gens travaillaient et voyageaient.","question":"Quelle machine James Watt a-t-il grandement améliorée ?","options":["La machine à vapeur","L'ordinateur","Le moulin à vent","La montgolfière"],"answer":"La machine à vapeur"},
      {"text":"Avant l'invention des horloges mécaniques, les gens utilisaient parfois un cadran solaire pour connaître l'heure. L'ombre d'une tige projetée par le soleil indiquait l'heure sur le cadran. Ce système ne fonctionnait toutefois pas la nuit ou par temps nuageux.","question":"Comment un cadran solaire indiquait-il l'heure ?","options":["Grâce à l'ombre d'une tige projetée par le soleil","Grâce à un ressort mécanique","Grâce à de l'eau qui coulait","Grâce à une aiguille aimantée"],"answer":"Grâce à l'ombre d'une tige projetée par le soleil"},
      {"text":"L'abaque est un des plus anciens outils utilisés pour compter et calculer. Il est formé de petites boules qu'on déplace le long de tiges. Cet outil était utilisé dans plusieurs civilisations anciennes, dont la Chine et la Mésopotamie.","question":"Comment sont formées les boules de l'abaque, selon le texte ?","options":["Elles se déplacent le long de tiges","Elles flottent dans l'eau","Elles tournent autour d'un aimant","Elles sont attachées à une roue"],"answer":"Elles se déplacent le long de tiges"},
      {"text":"La Grande Muraille de Chine est un immense mur construit il y a plusieurs siècles pour protéger le pays contre des envahisseurs. Elle s'étend sur des milliers de kilomètres à travers montagnes et plaines. C'est l'une des plus grandes constructions jamais réalisées par des humains.","question":"Pourquoi la Grande Muraille de Chine a-t-elle été construite ?","options":["Pour protéger le pays contre des envahisseurs","Pour irriguer les champs","Pour relier deux océans","Pour observer les étoiles"],"answer":"Pour protéger le pays contre des envahisseurs"},
      {"text":"En Chine, un empereur a fait fabriquer des milliers de soldats en terre cuite pour garder son tombeau. Chaque statue avait un visage différent des autres. Cette armée de terre cuite est restée cachée sous terre pendant plus de deux mille ans avant d'être découverte.","question":"En quelle matière étaient faits les soldats de l'armée découverte en Chine ?","options":["En terre cuite","En or massif","En bois sculpté","En verre"],"answer":"En terre cuite"},
      {"text":"Stonehenge est un monument formé d'énormes pierres dressées, situé en Angleterre. Il a été construit il y a des milliers d'années, mais personne ne sait exactement à quoi il servait. Certains chercheurs pensent qu'il était lié à l'observation du soleil.","question":"Dans quel pays se trouve le monument de Stonehenge ?","options":["L'Angleterre","La France","L'Italie","La Grèce"],"answer":"L'Angleterre"},
      {"text":"La Mésopotamie est une région ancienne située entre deux grands fleuves, le Tigre et l'Euphrate. On la considère souvent comme l'un des berceaux des premières civilisations. Les habitants de cette région ont inventé l'écriture et développé l'agriculture.","question":"Entre quels deux fleuves se trouve la Mésopotamie ?","options":["Le Tigre et l'Euphrate","Le Nil et le Jourdain","Le Saint-Laurent et l'Outaouais","Le Rhône et la Seine"],"answer":"Le Tigre et l'Euphrate"},
      {"text":"Machu Picchu est une ancienne cité construite par les Incas, il y a plusieurs siècles, tout en haut des montagnes du Pérou. Les Incas étaient d'habiles bâtisseurs qui empilaient des pierres sans utiliser de ciment. Cette cité est restée cachée longtemps avant d'être redécouverte.","question":"Où se trouve l'ancienne cité inca de Machu Picchu ?","options":["Tout en haut des montagnes du Pérou","Au bord du fleuve Nil","Dans le désert du Sahara","Sur une île grecque"],"answer":"Tout en haut des montagnes du Pérou"},
      {"text":"La route de la soie était un ensemble de chemins reliant la Chine à l'Europe et au Moyen-Orient. Les marchands y transportaient de la soie, des épices et bien d'autres marchandises précieuses. Ce commerce a permis aux différents peuples d'échanger aussi des idées et des connaissances.","question":"Que transportaient surtout les marchands sur la route de la soie, selon le texte ?","options":["De la soie et des épices","Du pétrole et du charbon","Des ordinateurs","Des voitures"],"answer":"De la soie et des épices"},
      {"text":"Les Aztèques ont construit leur capitale, Tenochtitlan, au milieu d'un grand lac au Mexique. Ils avaient créé des jardins flottants pour cultiver leurs aliments. Cette ville était très grande et impressionnante pour l'époque.","question":"Où les Aztèques ont-ils construit leur capitale, Tenochtitlan ?","options":["Au milieu d'un grand lac","Au sommet d'une montagne","Le long d'un désert","Sur une île de l'océan Atlantique"],"answer":"Au milieu d'un grand lac"},
      {"text":"Les Phéniciens étaient un peuple ancien de grands marins et commerçants. Ils naviguaient partout dans la mer Méditerranée pour vendre leurs marchandises. On leur attribue aussi la création d'un des premiers alphabets de l'histoire.","question":"Sur quelle mer les Phéniciens naviguaient-ils surtout, selon le texte ?","options":["La mer Méditerranée","L'océan Pacifique","La mer des Caraïbes","L'océan Arctique"],"answer":"La mer Méditerranée"},
      {"text":"Le royaume de Koush se trouvait au sud de l'Égypte ancienne, dans la région qu'on appelle aujourd'hui le Soudan. Les habitants de ce royaume ont eux aussi construit des pyramides, plus petites que celles d'Égypte. Koush a longtemps commercé avec l'Égypte, son voisin.","question":"Où se trouvait le royaume de Koush, selon le texte ?","options":["Au sud de l'Égypte ancienne","Au nord de la Grèce","À l'est de la Chine","Au centre de l'Europe"],"answer":"Au sud de l'Égypte ancienne"},
      {"text":"Angkor Wat est un immense temple construit il y a près de neuf cents ans au Cambodge, en Asie. Il a été bâti par les rois de l'Empire khmer pour honorer leurs dieux. C'est aujourd'hui l'un des plus grands monuments religieux du monde.","question":"Dans quel pays se trouve le temple d'Angkor Wat ?","options":["Le Cambodge","L'Inde","Le Japon","L'Égypte"],"answer":"Le Cambodge"}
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
  updateCurrentProfile({ stars: state.stars });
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
    { word: '🐟', spoken: 'Trouve le poisson' },
    { word: '🐦', spoken: "Trouve l'oiseau" },
    { word: '🐄', spoken: 'Trouve la vache' },
    { word: '🐖', spoken: 'Trouve le cochon' },
    { word: '🐑', spoken: 'Trouve le mouton' },
    { word: '🐔', spoken: 'Trouve la poule' },
    { word: '🐴', spoken: 'Trouve le cheval' },
    { word: '🦆', spoken: 'Trouve le canard' },
    { word: '🐝', spoken: "Trouve l'abeille" },
    { word: '🦋', spoken: 'Trouve le papillon' },
    { word: '🐢', spoken: 'Trouve la tortue' },
    { word: '🐸', spoken: 'Trouve la grenouille' },
    { word: '🐍', spoken: 'Trouve le serpent' },
    { word: '🦁', spoken: 'Trouve le lion' },
    { word: '🐯', spoken: 'Trouve le tigre' },
    { word: '🐘', spoken: "Trouve l'éléphant" },
    { word: '🐒', spoken: 'Trouve le singe' },
    { word: '🦒', spoken: 'Trouve la girafe' },
    { word: '🍎', spoken: 'Trouve la pomme' },
    { word: '🍌', spoken: 'Trouve la banane' },
    { word: '🍇', spoken: 'Trouve le raisin' },
    { word: '🍓', spoken: 'Trouve la fraise' },
    { word: '🍊', spoken: "Trouve l'orange" },
    { word: '🍉', spoken: 'Trouve la pastèque' },
    { word: '🍍', spoken: "Trouve l'ananas" },
    { word: '🍞', spoken: 'Trouve le pain' },
    { word: '🧀', spoken: 'Trouve le fromage' },
    { word: '🥚', spoken: "Trouve l'œuf" },
    { word: '🍕', spoken: 'Trouve la pizza' },
    { word: '🍦', spoken: 'Trouve la crème glacée' },
    { word: '🍪', spoken: 'Trouve le biscuit' },
    { word: '🍰', spoken: 'Trouve le gâteau' },
    { word: '🥕', spoken: 'Trouve la carotte' },
    { word: '🥦', spoken: 'Trouve le brocoli' },
    { word: '🍅', spoken: 'Trouve la tomate' },
    { word: '🌽', spoken: 'Trouve le maïs' },
    { word: '🍫', spoken: 'Trouve le chocolat' },
    { word: '🥛', spoken: 'Trouve le lait' },
    { word: '🚗', spoken: 'Trouve la voiture' },
    { word: '🚌', spoken: "Trouve l'autobus" },
    { word: '🚲', spoken: 'Trouve le vélo' },
    { word: '🚂', spoken: 'Trouve le train' },
    { word: '✈️', spoken: "Trouve l'avion" },
    { word: '🚁', spoken: "Trouve l'hélicoptère" },
    { word: '⛵', spoken: 'Trouve le bateau' },
    { word: '🚒', spoken: 'Trouve le camion de pompiers' },
    { word: '🚑', spoken: "Trouve l'ambulance" },
    { word: '🏍️', spoken: 'Trouve la moto' },
    { word: '🏠', spoken: 'Trouve la maison' },
    { word: '🛏️', spoken: 'Trouve le lit' },
    { word: '🪑', spoken: 'Trouve la chaise' },
    { word: '🚪', spoken: 'Trouve la porte' },
    { word: '🪟', spoken: 'Trouve la fenêtre' },
    { word: '📺', spoken: 'Trouve la télévision' },
    { word: '📱', spoken: 'Trouve le téléphone' },
    { word: '💡', spoken: "Trouve l'ampoule" },
    { word: '🔑', spoken: 'Trouve la clé' },
    { word: '🪥', spoken: 'Trouve la brosse à dents' },
    { word: '🧸', spoken: "Trouve l'ourson en peluche" },
    { word: '🎈', spoken: 'Trouve le ballon de fête' },
    { word: '⚽', spoken: 'Trouve le ballon de soccer' },
    { word: '📖', spoken: 'Trouve le livre' },
    { word: '✏️', spoken: 'Trouve le crayon' },
    { word: '☀️', spoken: 'Trouve le soleil' },
    { word: '🌙', spoken: 'Trouve la lune' },
    { word: '⭐', spoken: "Trouve l'étoile" },
    { word: '🌧️', spoken: 'Trouve la pluie' },
    { word: '❄️', spoken: 'Trouve la neige' },
    { word: '🌈', spoken: "Trouve l'arc-en-ciel" },
    { word: '🌳', spoken: "Trouve l'arbre" },
    { word: '🌸', spoken: 'Trouve la fleur' },
    { word: '🍁', spoken: "Trouve la feuille d'érable" },
    { word: '🏔️', spoken: 'Trouve la montagne' },
    { word: '🌊', spoken: 'Trouve la vague' },
    { word: '🔥', spoken: 'Trouve le feu' },
    { word: '💧', spoken: "Trouve la goutte d'eau" },
    { word: '⛄', spoken: 'Trouve le bonhomme de neige' },
    { word: '🌵', spoken: 'Trouve le cactus' },
    { word: '👶', spoken: 'Trouve le bébé' },
    { word: '👦', spoken: 'Trouve le garçon' },
    { word: '👧', spoken: 'Trouve la fille' },
    { word: '👨‍🚒', spoken: 'Trouve le pompier' },
    { word: '👮', spoken: 'Trouve le policier' },
    { word: '👨‍🍳', spoken: 'Trouve le cuisinier' },
    { word: '🧑‍🌾', spoken: 'Trouve le fermier' },
    { word: '🎅', spoken: 'Trouve le père Noël' },
    { word: '🧙', spoken: 'Trouve le magicien' },
    { word: '🧚', spoken: 'Trouve la fée' },
    { word: '👕', spoken: 'Trouve le t-shirt' },
    { word: '👖', spoken: 'Trouve le pantalon' },
    { word: '🧦', spoken: 'Trouve la chaussette' },
    { word: '👟', spoken: 'Trouve le soulier' },
    { word: '🎩', spoken: 'Trouve le chapeau' },
    { word: '👂', spoken: "Trouve l'oreille" },
    { word: '👁️', spoken: "Trouve l'œil" },
    { word: '👃', spoken: 'Trouve le nez' },
    { word: '🖐️', spoken: 'Trouve la main' },
    { word: '🦷', spoken: 'Trouve la dent' }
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
  { syllables: ['LI', 'VRE'], word: 'livre', emoji: '📖' },
  { syllables: ['É', 'CO', 'LE'], word: 'école', emoji: '🏫' },
  { syllables: ['VOI', 'TU', 'RE'], word: 'voiture', emoji: '🚗' },
  { syllables: ['CHIEN'], word: 'chien', emoji: '🐕' },
  { syllables: ['OI', 'SEAU'], word: 'oiseau', emoji: '🐦' },
  { syllables: ['É', 'TOI', 'LE'], word: 'étoile', emoji: '⭐' },
  { syllables: ['FRAISE'], word: 'fraise', emoji: '🍓' },
  { syllables: ['CA', 'NARD'], word: 'canard', emoji: '🦆' },
  { syllables: ['LA', 'PIN'], word: 'lapin', emoji: '🐰' },
  { syllables: ['SOU', 'RIS'], word: 'souris', emoji: '🐭' },
  { syllables: ['TI', 'GRE'], word: 'tigre', emoji: '🐯' },
  { syllables: ['SINGE'], word: 'singe', emoji: '🐒' },
  { syllables: ['CHE', 'VAL'], word: 'cheval', emoji: '🐴' },
  { syllables: ['CO', 'CHON'], word: 'cochon', emoji: '🐖' },
  { syllables: ['MOU', 'TON'], word: 'mouton', emoji: '🐑' },
  { syllables: ['A', 'RAI', 'GNÉE'], word: 'araignée', emoji: '🕷️' },
  { syllables: ['PA', 'PI', 'LLON'], word: 'papillon', emoji: '🦋' },
  { syllables: ['TOR', 'TUE'], word: 'tortue', emoji: '🐢' },
  { syllables: ['GRE', 'NOU', 'ILLE'], word: 'grenouille', emoji: '🐸' },
  { syllables: ['A', 'BEILLE'], word: 'abeille', emoji: '🐝' },
  { syllables: ['PIZ', 'ZA'], word: 'pizza', emoji: '🍕' },
  { syllables: ['FRO', 'MA', 'GE'], word: 'fromage', emoji: '🧀' },
  { syllables: ['CA', 'RO', 'TTE'], word: 'carotte', emoji: '🥕' },
  { syllables: ['CHO', 'CO', 'LAT'], word: 'chocolat', emoji: '🍫' },
  { syllables: ['PA', 'RA', 'PLUIE'], word: 'parapluie', emoji: '☔' },
  { syllables: ['CA', 'DEAU'], word: 'cadeau', emoji: '🎁' },
  { syllables: ['CHA', 'PEAU'], word: 'chapeau', emoji: '🎩' },
  { syllables: ['TÉ', 'LÉ', 'PHONE'], word: 'téléphone', emoji: '📱' },
  { syllables: ['MU', 'SI', 'QUE'], word: 'musique', emoji: '🎵' },
  { syllables: ['GUI', 'TARE'], word: 'guitare', emoji: '🎸' },
  { syllables: ['BA', 'TEAU'], word: 'bateau', emoji: '⛵' },
  { syllables: ['TRAIN'], word: 'train', emoji: '🚂' },
  { syllables: ['A', 'VION'], word: 'avion', emoji: '✈️' },
  { syllables: ['FU', 'SÉE'], word: 'fusée', emoji: '🚀' },
  { syllables: ['NUA', 'GE'], word: 'nuage', emoji: '☁️' },
  { syllables: ['ARBRE'], word: 'arbre', emoji: '🌳' },
  { syllables: ['MON', 'TA', 'GNE'], word: 'montagne', emoji: '⛰️' },
  { syllables: ['PLAGE'], word: 'plage', emoji: '🏖️' },
  { syllables: ['NEIGE'], word: 'neige', emoji: '❄️' },
  { syllables: ['CHÂ', 'TEAU'], word: 'château', emoji: '🏰' },
  { syllables: ['COU', 'RO', 'NNE'], word: 'couronne', emoji: '👑' },
  { syllables: ['DRA', 'GON'], word: 'dragon', emoji: '🐉' },
  { syllables: ['PRIN', 'CE', 'SSE'], word: 'princesse', emoji: '👸' },
  { syllables: ['FAN', 'TÔME'], word: 'fantôme', emoji: '👻' },
  { syllables: ['CI', 'TROU', 'ILLE'], word: 'citrouille', emoji: '🎃' },
  { syllables: ['LU', 'NE', 'TTES'], word: 'lunettes', emoji: '👓' },
  { syllables: ['MONTRE'], word: 'montre', emoji: '⌚' },
  { syllables: ['VA', 'LI', 'SE'], word: 'valise', emoji: '🧳' },
  { syllables: ['CRA', 'YON'], word: 'crayon', emoji: '✏️' },
  { syllables: ['CI', 'SEAUX'], word: 'ciseaux', emoji: '✂️' },
  { syllables: ['SA', 'VON'], word: 'savon', emoji: '🧼' },
  { syllables: ['CLÉ'], word: 'clé', emoji: '🔑' }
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

// =====================================================================
// --- Apprendre à lire (Maternelle) : parcours en 5 étapes ---
// 1. Les voyelles  2. Le premier son  3. Les syllabes  4. Les mots  5. Les phrases
// L'enfant lit d'abord ; la voix ne lit le mot qu'en aide (après une erreur) ou en récompense.
// =====================================================================
const READ_GOAL = 8; // bonnes réponses du premier coup pour débloquer l'étape suivante

const READ_STEPS = [
  { n: 1, icon: '🔤', title: 'Les voyelles', hint: 'a, i, o, u, é' },
  { n: 2, icon: '👂', title: 'Le premier son', hint: 's comme souris' },
  { n: 3, icon: '🧩', title: 'Les syllabes', hint: 'm + a = ma' },
  { n: 4, icon: '📖', title: 'Je lis des mots', hint: 'mo-to, vé-lo' },
  { n: 5, icon: '💬', title: 'Je lis des phrases', hint: 'Léo a une moto.' }
];

// Voyelle écrite → ce que la voix doit prononcer
const READ_VOWELS = { a: 'a', e: 'euh', i: 'i', o: 'o', u: 'u', 'é': 'é' };

// Mots qui commencent par un son clair (étape 2)
const READ_FIRST_SOUND = [
  { w: 'lune', l: 'l', e: '🌙' }, { w: 'lapin', l: 'l', e: '🐰' }, { w: 'lion', l: 'l', e: '🦁' },
  { w: 'moto', l: 'm', e: '🏍️' }, { w: 'mouton', l: 'm', e: '🐑' }, { w: 'maison', l: 'm', e: '🏠' },
  { w: 'souris', l: 's', e: '🐭' }, { w: 'soleil', l: 's', e: '☀️' }, { w: 'sapin', l: 's', e: '🌲' },
  { w: 'robot', l: 'r', e: '🤖' }, { w: 'renard', l: 'r', e: '🦊' }, { w: 'radio', l: 'r', e: '📻' },
  { w: 'fusée', l: 'f', e: '🚀' }, { w: 'fleur', l: 'f', e: '🌸' }, { w: 'feu', l: 'f', e: '🔥' },
  { w: 'nuage', l: 'n', e: '☁️' }, { w: 'nez', l: 'n', e: '👃' },
  { w: 'pomme', l: 'p', e: '🍎' }, { w: 'papillon', l: 'p', e: '🦋' },
  { w: 'tomate', l: 't', e: '🍅' }, { w: 'tortue', l: 't', e: '🐢' },
  { w: 'vache', l: 'v', e: '🐄' }, { w: 'vélo', l: 'v', e: '🚲' },
  { w: 'bateau', l: 'b', e: '⛵' }, { w: 'banane', l: 'b', e: '🍌' },
  { w: 'dé', l: 'd', e: '🎲' }, { w: 'dinosaure', l: 'd', e: '🦕' },
  { w: 'zèbre', l: 'z', e: '🦓' }, { w: 'jus', l: 'j', e: '🧃' },
  { w: 'avion', l: 'a', e: '✈️' }, { w: 'ananas', l: 'a', e: '🍍' },
  { w: 'île', l: 'i', e: '🏝️' }, { w: 'orange', l: 'o', e: '🍊' }, { w: 'olive', l: 'o', e: '🫒' }
];
const READ_LETTERS = ['a', 'i', 'o', 'u', 'é', 'l', 'm', 's', 'r', 'f', 'n', 'p', 't', 'v', 'b', 'd', 'z', 'j'];

// Étape 3 : consonnes + voyelles qui se prononcent bien
const READ_CONS = ['m', 'l', 's', 'r', 'f', 'n', 'p', 't', 'v', 'b', 'd'];
const READ_SYL_VOWELS = ['a', 'i', 'o', 'u', 'é'];

// Étape 4 : mots simples. (x) = lettre muette, affichée en gris.
const READ_WORDS = [
  { s: ['mo', 'to'], e: '🏍️' }, { s: ['vé', 'lo'], e: '🚲' }, { s: ['bé', 'bé'], e: '👶' },
  { s: ['lu', 'ne'], e: '🌙' }, { s: ['to', 'ma', 'te'], e: '🍅' }, { s: ['ba', 'na', 'ne'], e: '🍌' },
  { s: ['va', 'li', 'se'], e: '🧳' }, { s: ['ca', 'fé'], e: '☕' }, { s: ['ra', 'di', 'o'], e: '📻' },
  { s: ['ro', 'be'], e: '👗' }, { s: ['tu', 'li', 'pe'], e: '🌷' }, { s: ['ca', 'na', 'pé'], e: '🛋️' },
  { s: ['pi', 'ra', 'te'], e: '🏴‍☠️' }, { s: ['ro', 'bo(t)'], e: '🤖' }, { s: ['ta', 'xi'], e: '🚕' },
  { s: ['sa', 'la', 'de'], e: '🥗' }, { s: ['ca', 'ba', 'ne'], e: '🛖' }, { s: ['pi', 'a', 'no'], e: '🎹' },
  { s: ['la', 'ma'], e: '🦙' }, { s: ['ju', 'do'], e: '🥋' }, { s: ['a', 'na', 'na(s)'], e: '🍍' }
];

// Étape 5 : petites phrases. Les mots outils (le, la, un, une, a, est, va) s'apprennent en lisant.
const READ_SENTENCES = [
  { t: 'Léo a une moto.', e: '🏍️' }, { t: 'Lili a un vélo.', e: '🚲' }, { t: 'Mila a une valise.', e: '🧳' },
  { t: 'Tom a une tomate.', e: '🍅' }, { t: 'Papa a une radio.', e: '📻' }, { t: 'La lune est là.', e: '🌙' },
  { t: 'Le robot va vite.', e: '🤖' }, { t: 'Nina a une robe.', e: '👗' }, { t: 'Sami a une banane.', e: '🍌' },
  { t: 'Lola a un piano.', e: '🎹' }, { t: 'Ali a un taxi.', e: '🚕' }, { t: 'Lina a une tulipe.', e: '🌷' },
  { t: 'Le lama a vu Léo.', e: '🦙' }, { t: 'Le bébé a un ananas.', e: '🍍' }
];

let readCorrect = '';
let readFirstTry = true;
let readWrongCount = 0;
let readHelpText = '';   // read aloud after a mistake
let readRewardText = ''; // read aloud after the right answer

function readProgress() {
  const p = currentProfile();
  return (p && p.readSteps) || {};
}
function readStepUnlocked(n) {
  if (n === 1) return true;
  return (readProgress()[n - 1] || 0) >= READ_GOAL;
}
function readShuffle(arr) { return [...arr].sort(() => Math.random() - 0.5); }
function readPickOthers(pool, exclude, n) {
  return readShuffle(pool.filter(x => !exclude.includes(x))).slice(0, n);
}
function readSay(t) { return t.replace(/\(|\)/g, ''); }
function readSyl(t) { return t.replace(/\((.*?)\)/g, '').replace(/[()]/g, ''); }
function readSylHtml(t) { return t.replace(/\((.*?)\)/g, '<span class="muet">$1</span>'); }
function readJs(t) { return t.replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }

function renderReadPath() {
  setTimeout(() => speakText("Apprendre à lire ! Choisis une étape."), 400);
  const prog = readProgress();
  return `
    <div class="slide">
      <h2 style="display:flex; align-items:center; justify-content:center;">📚 Apprendre à lire ${getAudioButtonHtml("Apprendre à lire ! Choisis une étape.")}</h2>
      <div class="read-path">
        ${READ_STEPS.map(st => {
          const open = readStepUnlocked(st.n);
          const done = Math.min(prog[st.n] || 0, READ_GOAL);
          const pct = Math.round(done / READ_GOAL * 100);
          return `
            <div class="choice-card read-step ${open ? '' : 'locked'}" onclick="${open ? `openReadStep(${st.n})` : `speakText('Termine d\\'abord l\\'étape ${st.n - 1} !', true)`}">
              <div class="read-step-num">${open ? st.n : '🔒'}</div>
              <div class="choice-icon" style="font-size:2.6rem; margin:0;">${st.icon}</div>
              <div style="flex:1; text-align:left;">
                <div class="choice-title" style="font-size:1.3rem;">${st.title}</div>
                <div class="read-hint">${st.hint}</div>
                <div class="read-bar"><div style="width:${pct}%"></div></div>
              </div>
              <div class="read-stars">${done >= READ_GOAL ? '✅' : `⭐ ${done}/${READ_GOAL}`}</div>
            </div>`;
        }).join('')}
      </div>
    </div>
  `;
}

function openReadStep(n) {
  state.readStep = n;
  renderScreen('game');
}

function renderReadStep() {
  readFirstTry = true;
  readWrongCount = 0;
  readHelpText = '';
  readRewardText = '';
  const n = state.readStep;
  let instruction = '', spoken = '', top = '', options = [], optClass = 'read-opt-letter';

  if (n === 1 && Math.random() < 0.4) {
    // Variante : même voyelle en majuscule → minuscule
    const vowels = ['a', 'e', 'i', 'o', 'u', 'é'];
    readCorrect = vowels[getNextIndex('readVowelCase', vowels.length)];
    const up = readCorrect === 'é' ? 'É' : readCorrect.toUpperCase();
    options = readShuffle([readCorrect, ...readPickOthers(vowels, [readCorrect], 3)]);
    spoken = `Trouve la même lettre en minuscule`;
    instruction = `Trouve la même lettre en minuscule`;
    top = `<div class="big-letter read-text">${up}</div>`;
    readHelpText = READ_VOWELS[readCorrect];
    readRewardText = `Oui ! ${READ_VOWELS[readCorrect]}`;
  } else if (n === 1) {
    const letters = Object.keys(READ_VOWELS);
    readCorrect = letters[getNextIndex('readVowels', letters.length)];
    options = readShuffle([readCorrect, ...readPickOthers(letters, [readCorrect], 3)]);
    spoken = `Trouve la lettre qui fait : ${READ_VOWELS[readCorrect]}`;
    instruction = `Trouve la lettre qui fait le son…`;
    top = `<button class="btn read-listen" onclick="speakText('${readJs(READ_VOWELS[readCorrect])}', true, 0.7)">🔊 Écouter le son</button>`;
    readHelpText = READ_VOWELS[readCorrect];
    readRewardText = `Oui ! ${READ_VOWELS[readCorrect]}`;
  } else if (n === 2) {
    const item = READ_FIRST_SOUND[getNextIndex('readFirstSound', READ_FIRST_SOUND.length)];
    readCorrect = item.l;
    options = readShuffle([item.l, ...readPickOthers(READ_LETTERS, [item.l], 3)]);
    spoken = `${item.w}. Par quelle lettre commence le mot ${item.w} ?`;
    instruction = `Par quelle lettre commence ce mot ?`;
    top = `<div class="read-picture" onclick="speakText('${readJs(item.w)}', true, 0.7)">${item.e}</div>
           <button class="btn read-listen" onclick="speakText('${readJs(item.w)}', true, 0.7)">🔊 Écouter le mot</button>`;
    readHelpText = item.w;
    readRewardText = `Oui ! ${item.w} commence par ${item.l}`;
  } else if (n === 3) {
    const combo = getNextIndex('readSyllables', READ_CONS.length * READ_SYL_VOWELS.length);
    const c = READ_CONS[Math.floor(combo / READ_SYL_VOWELS.length)];
    const v = READ_SYL_VOWELS[combo % READ_SYL_VOWELS.length];
    readCorrect = c + v;
    const sameCons = readPickOthers(READ_SYL_VOWELS, [v], 2).map(x => c + x);
    const sameVowel = readPickOthers(READ_CONS, [c], 1).map(x => x + v);
    options = readShuffle([readCorrect, ...sameCons, ...sameVowel]);
    spoken = `Écoute bien : ${readCorrect}`;
    instruction = `Écoute et trouve la syllabe`;
    top = `<button class="btn read-listen" onclick="speakText('${readCorrect}', true, 0.6)">🔊 Écouter</button>`;
    readHelpText = `${c}, ${v} : ${readCorrect}`;
    readRewardText = `Oui ! ${readCorrect}`;
    state.readLastFusion = `${c} + ${v} = ${readCorrect}`;
  } else if (n === 4) {
    const item = READ_WORDS[getNextIndex('readWords', READ_WORDS.length)];
    const word = item.s.map(readSyl).join('');
    readCorrect = item.e;
    optClass = 'read-opt-picture';
    options = readShuffle([item.e, ...readPickOthers(READ_WORDS.map(w => w.e), [item.e], 3)]);
    spoken = `Lis le mot, puis trouve la bonne image.`;
    instruction = `Lis le mot, puis trouve l'image`;
    top = `<div class="read-syllables">${item.s.map(sy =>
            `<span class="syllable-chip read-text" onclick="speakText('${readJs(readSyl(sy))}', true, 0.6)">${readSylHtml(sy)}</span>`).join('')}</div>
           <div class="read-tip">Touche une syllabe pour l'entendre</div>`;
    readHelpText = word;
    readRewardText = `Bravo ! Tu as lu : ${word}`;
  } else {
    // Half fixed sentences, half generated ones ("Zoé a vu un lama.") so they rarely repeat
    const item = (typeof makeReadSentence === 'function' && Math.random() < 0.6)
      ? makeReadSentence()
      : READ_SENTENCES[getNextIndex('readSentences', READ_SENTENCES.length)];
    readCorrect = item.e;
    optClass = 'read-opt-picture';
    const inSentence = READ_WORDS.filter(w => item.t.toLowerCase().includes(w.s.map(readSyl).join(''))).map(w => w.e);
    const pool = [...new Set([...READ_SENTENCES.map(s => s.e), ...(typeof READ_OBJECTS !== 'undefined' ? READ_OBJECTS.map(o => o[2]) : [])])];
    options = readShuffle([item.e, ...readPickOthers(pool, [item.e, ...inSentence], 3)]);
    spoken = `Lis la phrase, puis trouve la bonne image.`;
    instruction = `Lis la phrase, puis trouve l'image`;
    top = `<div class="read-sentence read-text">${item.t.split(' ').map(w =>
            `<span class="read-word" onclick="speakText('${readJs(w.replace(/[.!?]/g, ''))}', true, 0.7)">${w}</span>`).join(' ')}</div>
           <div class="read-tip">Touche un mot pour l'entendre</div>`;
    readHelpText = item.t;
    readRewardText = `Bravo ! Tu as lu : ${item.t}`;
  }

  setTimeout(() => speakText(spoken, false, 0.8), 400);
  const done = Math.min(readProgress()[n] || 0, READ_GOAL);
  const st = READ_STEPS[n - 1];

  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="read-step-badge">${st.icon} Étape ${n} · ${st.title} · ${done >= READ_GOAL ? '✅' : `⭐ ${done}/${READ_GOAL}`}</div>
        <div class="question-text" style="display:flex; align-items:center; font-size:1.7rem;">
          ${instruction} ${getAudioButtonHtml(spoken)}
        </div>
        ${top}
        <div id="readFeedback" class="read-feedback"></div>
        <div class="answers-grid">
          ${options.map(o => `<button class="btn btn-primary answer-btn read-text ${optClass}" onclick="checkRead(this, '${readJs(o)}')">${o}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}

window.checkRead = function(btn, answer) {
  const fb = document.getElementById('readFeedback');
  if (answer === readCorrect) {
    highlightAnswer(btn, true);
    handleCorrectAnswer();
    const n = state.readStep;
    const prog = Object.assign({}, readProgress());
    const before = prog[n] || 0;
    if (readFirstTry) prog[n] = before + 1;
    updateCurrentProfile({ readSteps: prog });
    if (fb && n === 3 && state.readLastFusion) fb.innerHTML = state.readLastFusion;
    const unlocked = readFirstTry && before + 1 === READ_GOAL && n < READ_STEPS.length;
    const finishedAll = readFirstTry && before + 1 === READ_GOAL && n === READ_STEPS.length;
    setTimeout(() => {
      speakText(readRewardText, true, 0.8);
      if (unlocked) setTimeout(() => speakText(`Bravo ! Tu as débloqué l'étape ${n + 1} !`, true), 2200);
      if (finishedAll) setTimeout(() => speakText(`Bravo ! Tu sais lire des phrases !`, true), 2200);
    }, 700);
    if (unlocked || finishedAll) {
      if (fb) fb.innerHTML += `<div style="margin-top:.5rem;">🎉 ${unlocked ? `Étape ${n + 1} débloquée !` : 'Toutes les étapes réussies !'}</div>`;
      setTimeout(() => playConfetti(), 900);
      setTimeout(() => { state.readStep = null; renderScreen('game'); }, 5000);
    } else {
      setTimeout(() => renderScreen('game'), 3000);
    }
  } else {
    readFirstTry = false;
    readWrongCount++;
    highlightAnswer(btn, false);
    handleWrongAnswer();
    if (readWrongCount >= 2) {
      // Help: now the voice reads it for her
      speakText(`Écoute : ${readHelpText}`, true, 0.7);
      if (fb) fb.innerHTML = `🔊 ${readHelpText}`;
    } else {
      speakText("Essaie encore !");
    }
  }
}

let shapes5CorrectAnswer = '';
function game5MathShapes() {
  const items = [
    { word: '🔴', spoken: 'Trouve le cercle rouge' },
    { word: '🟠', spoken: 'Trouve le cercle orange' },
    { word: '🟡', spoken: 'Trouve le cercle jaune' },
    { word: '🟢', spoken: 'Trouve le cercle vert' },
    { word: '🔵', spoken: 'Trouve le cercle bleu' },
    { word: '🟣', spoken: 'Trouve le cercle violet' },
    { word: '🟤', spoken: 'Trouve le cercle brun' },
    { word: '⚫', spoken: 'Trouve le cercle noir' },
    { word: '⚪', spoken: 'Trouve le cercle blanc' },
    { word: '🟥', spoken: 'Trouve le carré rouge' },
    { word: '🟧', spoken: 'Trouve le carré orange' },
    { word: '🟨', spoken: 'Trouve le carré jaune' },
    { word: '🟩', spoken: 'Trouve le carré vert' },
    { word: '🟦', spoken: 'Trouve le carré bleu' },
    { word: '🟪', spoken: 'Trouve le carré violet' },
    { word: '🟫', spoken: 'Trouve le carré brun' },
    { word: '⬛', spoken: 'Trouve le carré noir' },
    { word: '⬜', spoken: 'Trouve le carré blanc' },
    { word: '🔺', spoken: 'Trouve le triangle qui pointe vers le haut' },
    { word: '🔻', spoken: 'Trouve le triangle qui pointe vers le bas' },
    { word: '🔶', spoken: 'Trouve le losange orange' },
    { word: '🔷', spoken: 'Trouve le losange bleu' },
    { word: '🔸', spoken: 'Trouve le petit losange orange' },
    { word: '🔹', spoken: 'Trouve le petit losange bleu' },
    { word: '⭐', spoken: "Trouve l'étoile" },
    { word: '🌟', spoken: "Trouve l'étoile brillante" },
    { word: '❤️', spoken: 'Trouve le cœur rouge' },
    { word: '🧡', spoken: 'Trouve le cœur orange' },
    { word: '💛', spoken: 'Trouve le cœur jaune' },
    { word: '💚', spoken: 'Trouve le cœur vert' },
    { word: '💙', spoken: 'Trouve le cœur bleu' },
    { word: '💜', spoken: 'Trouve le cœur violet' },
    { word: '🖤', spoken: 'Trouve le cœur noir' },
    { word: '🤍', spoken: 'Trouve le cœur blanc' },
    { word: '🤎', spoken: 'Trouve le cœur brun' }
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
const FRENCH_SUB9_VERBS_SG = ['mange', 'chante', 'joue', 'marche', 'saute', 'dessine', 'danse', 'parle', 'court', 'dort', 'rit', 'nage', 'lit', 'travaille', 'arrive', 'tombe'];
const FRENCH_SUB9_VERBS_NOUS = ['mangeons', 'chantons', 'jouons', 'marchons', 'sautons', 'dessinons', 'dansons', 'parlons', 'courons', 'dormons', 'rions', 'nageons', 'lisons', 'travaillons', 'arrivons', 'tombons'];
const FRENCH_SUB9_VERBS_PL = ['mangent', 'chantent', 'jouent', 'marchent', 'sautent', 'dessinent', 'dansent', 'parlent', 'courent', 'dorment', 'rient', 'nagent', 'lisent', 'travaillent', 'arrivent', 'tombent'];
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
  { phrase: 'La vieille voiture', adj: 'vieille', noun: 'voiture' },
  { phrase: 'Le nouveau robot', adj: 'nouveau', noun: 'robot' },
  { phrase: 'La longue rivière', adj: 'longue', noun: 'rivière' }
];
const FRENCH_SUB9_TAILS = ['dans le jardin', 'très vite', 'chaque matin', 'avec ses amis', 'dans la classe', 'avec joie', 'silencieusement', 'tous les jours', 'près de la fenêtre', 'dans la cour', 'avec bonheur', 'doucement', 'dans la forêt', 'au parc', 'à la maison', 'sur le tapis', 'derrière la porte', 'sous un arbre'];

// Nouns that appear in FRENCH_SUB9_TAILS / subjects: never use them as "wrong" options
// on noun questions, otherwise two answers are correct.
const FRENCH_SUB9_EXTRA_NOUNS = ['jardin', 'matin', 'amis', 'classe', 'joie', 'fenêtre', 'cour', 'bonheur', 'forêt', 'parc', 'maison', 'tapis', 'porte', 'arbre', 'frère', 'sœur', 'enfants', 'chats', 'oiseaux', 'élèves', 'cousins'];
// Words that are pronouns, so they are never "wrong" on pronoun questions
const FRENCH_SUB9_ALL_PRONOUNS = ['Il', 'Elle', 'Je', "J'", 'Nous', 'Ils', 'Elles'];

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

  // "Je" + vowel → "J'" (J'arrive, not "Je arrive")
  let sentence = `${subject} ${verb} ${tail}`;
  if (subject === 'Je' && /^[aeiouéèêh]/i.test(verb)) {
    sentence = `J'${verb} ${tail}`;
    if (answer === 'Je') answer = "J'";
  }
  const isNounQ = question.includes('le nom');
  const isPronounQ = question.includes('pronom');
  const words = [...new Set(sentence.replace(/^J'/, "J' ").split(' '))].filter(w =>
    w && w !== answer &&
    !(isNounQ && FRENCH_SUB9_EXTRA_NOUNS.includes(w)) &&
    !(isPronounQ && FRENCH_SUB9_ALL_PRONOUNS.includes(w)));
  const distractors = fsPickN(words, 3);
  // Short sentences ("Il rit doucement.") don't have 3 other words: pad with
  // little words that are never a noun, verb, pronoun or adjective.
  const fillers = fsPickN(['avec', 'très', 'dans', 'sur', 'vite', 'et', 'souvent'], 7);
  while (distractors.length < 3 && fillers.length) {
    const f = fillers.pop();
    if (f !== answer && !distractors.includes(f)) distractors.push(f);
  }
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
    {"q":"Vers l'an 1500, les Iroquoiens vivaient dans de grandes maisons en bois recouvertes d'écorce, où plusieurs familles habitaient ensemble. Comment appelle-t-on cette habitation ?","a":"La maison longue","options":["La maison longue","Le wigwam","Le tipi","La cabane à sucre"]},
    {"q":"Les Iroquoiens cultivaient trois plantes ensemble dans leurs champs parce qu'elles s'aidaient à pousser : le maïs, la courge et le haricot. Comment appelle-t-on ce trio de plantes ?","a":"Les trois sœurs","options":["Les trois sœurs","Les trois frères","Les trois cousines","Les trois amies"]},
    {"q":"Pour se protéger des attaques ennemies, les villages iroquoiens étaient entourés d'une clôture de pieux de bois pointus. Comment appelle-t-on cette clôture ?","a":"Une palissade","options":["Une palissade","Une clairière","Une écluse","Une tranchée"]},
    {"q":"Les Iroquoiens restaient au même endroit pendant plusieurs années avant de déménager leur village. Comment qualifie-t-on ce mode de vie où l'on reste longtemps au même endroit ?","a":"Sédentaire","options":["Sédentaire","Nomade","Itinérant","Voyageur"]},
    {"q":"Chez les Iroquoiens, la famille et les biens se transmettaient par la mère plutôt que par le père. Comment appelle-t-on cette organisation sociale ?","a":"Le système matrilinéaire","options":["Le système matrilinéaire","Le système patrilinéaire","Le système monarchique","Le système féodal"]},
    {"q":"Chez les Iroquoiens, ce sont surtout elles qui cultivaient le maïs, la courge et le haricot pendant que les hommes chassaient et pêchaient. Qui s'occupait principalement des champs ?","a":"Les femmes","options":["Les femmes","Les hommes","Les enfants seulement","Les aînés seulement"]},
    {"q":"Les Iroquoiens défrichaient leurs champs en brûlant les arbres pour rendre la terre fertile. Que devaient-ils faire lorsque la terre s'épuisait après plusieurs années de culture ?","a":"Déménager le village","options":["Déménager le village","Arroser deux fois plus","Construire une nouvelle palissade","Chasser davantage"]},
    {"q":"Pour conserver le maïs récolté durant l'hiver, les Iroquoiennes le faisaient d'abord sécher. Que faisaient-elles ensuite avec les grains secs pour en faire de la farine ?","a":"Elles les broyaient avec un pilon","options":["Elles les broyaient avec un pilon","Elles les faisaient bouillir dans l'eau salée","Elles les congelaient dans la neige","Elles les brûlaient dans le feu"]},
    {"q":"La maison longue des Iroquoiens était construite avec une structure de bois recouverte d'écorce. De quel arbre provenait souvent cette écorce ?","a":"L'orme","options":["L'orme","Le sapin","L'érable","Le chêne"]},
    {"q":"Dans un village iroquoien, plusieurs maisons longues étaient regroupées derrière une palissade. Qui vivait généralement ensemble dans une même maison longue ?","a":"Plusieurs familles de la même lignée","options":["Plusieurs familles de la même lignée","Une seule personne","Seulement les chasseurs","Seulement les enfants du village"]},
    {"q":"Chez les Iroquoiens, on tenait des conseils pour prendre les décisions importantes du village. Qui avait un rôle important dans le choix des chefs ?","a":"Les femmes aînées (mères de clan)","options":["Les femmes aînées (mères de clan)","Les enfants du village","Les commerçants français","Les soldats seulement"]},
    {"q":"Les Iroquoiens entreposaient leur maïs séché dans de grands paniers à l'intérieur de la maison longue. Pourquoi conservaient-ils autant de nourriture ?","a":"Pour avoir assez à manger durant l'hiver","options":["Pour avoir assez à manger durant l'hiver","Pour la vendre aux Français dès l'été","Pour nourrir seulement les chefs","Parce que le maïs ne pousse qu'une fois par siècle"]},
    {"q":"Contrairement aux Iroquoiens, les peuples algonquiens comme les Innus se déplaçaient souvent pour suivre le gibier. Comment appelle-t-on ce mode de vie ?","a":"Nomade","options":["Nomade","Sédentaire","Urbain","Agricole"]},
    {"q":"Les familles algonquiennes vivaient dans une habitation légère faite d'une armature de perches recouverte d'écorce ou de peaux, facile à démonter. Comment s'appelle cette habitation ?","a":"Le wigwam","options":["Le wigwam","La maison longue","Le château fort","Le manoir seigneurial"]},
    {"q":"Les peuples algonquiens se nourrissaient surtout de gibier comme l'orignal et le caribou. Quelle activité leur permettait d'obtenir cette viande ?","a":"La chasse","options":["La chasse","L'élevage de bétail","La culture du blé","Le commerce du sucre"]},
    {"q":"En plus de la chasse, les Algonquiens pêchaient dans les rivières et les lacs. Quel autre aliment important récoltaient-ils dans la forêt ?","a":"Des petits fruits et des plantes sauvages","options":["Des petits fruits et des plantes sauvages","Du blé cultivé en champ","Des olives","Du riz cultivé en rizière"]},
    {"q":"Pour voyager rapidement sur les rivières durant l'été, les Algonquiens fabriquaient une embarcation légère avec l'écorce d'un arbre. De quel arbre provenait cette écorce ?","a":"Le bouleau","options":["Le bouleau","Le chêne","Le pin gris","L'if"]},
    {"q":"En hiver, pour éviter de s'enfoncer dans la neige épaisse en marchant dans la forêt, les Algonquiens portaient un objet attaché sous leurs pieds. Comment s'appelle cet objet ?","a":"Des raquettes","options":["Des raquettes","Des patins","Des sabots","Des bottes de pluie"]},
    {"q":"Pour transporter de lourdes charges sur la neige en hiver, les Algonquiens utilisaient un traîneau plat sans roues, tiré à la main ou par des chiens. Comment appelle-t-on ce traîneau ?","a":"Un toboggan","options":["Un toboggan","Un chariot","Une charrette","Une brouette"]},
    {"q":"Les vêtements des peuples algonquiens étaient fabriqués à partir de matériaux trouvés dans la forêt. En quoi étaient-ils souvent confectionnés ?","a":"En peaux d'animaux","options":["En peaux d'animaux","En coton importé","En laine de mouton","En soie"]},
    {"q":"Plutôt que de vivre dans un grand village permanent, les Algonquiens voyageaient en petits groupes formés de quelques familles. Comment appelle-t-on ce petit groupe ?","a":"Une bande","options":["Une bande","Une seigneurie","Un royaume","Une paroisse"]},
    {"q":"Les Algonquiens installaient un nouveau campement à chaque saison, selon les ressources disponibles. Pourquoi changeaient-ils souvent d'endroit ?","a":"Pour suivre le gibier et les ressources selon les saisons","options":["Pour suivre le gibier et les ressources selon les saisons","Pour éviter de payer un loyer au seigneur","Pour être plus près de l'école","Pour fuir la pluie uniquement"]},
    {"q":"Avant l'arrivée des outils en métal apportés par les Européens, avec quels matériaux les Algonquiens fabriquaient-ils leurs outils ?","a":"La pierre, l'os et le bois","options":["La pierre, l'os et le bois","Le plastique et le verre","L'acier et le cuivre","Le béton et la brique"]},
    {"q":"Même avant l'arrivée des Européens, les peuples nomades algonquiens et les peuples sédentaires iroquoiens échangeaient déjà entre eux certains produits. Que pouvaient obtenir les Algonquiens en échange de fourrures et de viande ?","a":"Du maïs cultivé par les Iroquoiens","options":["Du maïs cultivé par les Iroquoiens","Des outils venus d'Europe","Du sucre importé d'Asie","Des chevaux"]},
    {"q":"Au 17e siècle, la fourrure d'un animal était très recherchée en Europe pour fabriquer des chapeaux. Quel animal était au cœur du commerce des fourrures en Nouvelle-France ?","a":"Le castor","options":["Le castor","Le raton laveur","Le lynx","La mouffette"]},
    {"q":"Certains jeunes hommes de la colonie partaient dans les bois pendant des mois pour échanger des fourrures avec les Premières Nations, souvent sans permission officielle. Comment les appelait-on ?","a":"Les coureurs des bois","options":["Les coureurs des bois","Les Filles du roi","Les censitaires","Les intendants"]},
    {"q":"En Nouvelle-France, le roi accordait de grandes terres à certaines personnes chargées de les faire développer. Comment appelle-t-on cette personne qui recevait une terre du roi ?","a":"Un seigneur","options":["Un seigneur","Un censitaire","Un coureur des bois","Un missionnaire"]},
    {"q":"Le seigneur divisait sa terre en plus petites parcelles qu'il louait à des familles venues s'y installer et cultiver. Comment appelle-t-on cette famille qui habite et cultive la terre du seigneur ?","a":"Un censitaire (habitant)","options":["Un censitaire (habitant)","Un gouverneur","Un intendant","Un évêque"]},
    {"q":"Pour que chaque famille ait accès à l'eau, les terres de la Nouvelle-France étaient découpées en longues bandes étroites perpendiculaires à la rivière. Comment appelle-t-on ces longues bandes de terre ?","a":"Des rangs","options":["Des rangs","Des paroisses","Des seigneuries entières","Des cantons"]},
    {"q":"La famille d'un habitant de la Nouvelle-France devait accomplir presque toutes les tâches elle-même : cultiver, se loger, se vêtir. Comment appelle-t-on ce mode de vie où l'on produit soi-même presque tout ce dont on a besoin ?","a":"L'autosuffisance","options":["L'autosuffisance","Le commerce international","L'industrialisation","Le nomadisme"]},
    {"q":"Des religieuses venues de France ont fondé une école pour instruire les jeunes filles de la colonie, dont certaines filles des Premières Nations. Comment se nomme cette communauté religieuse enseignante ?","a":"Les Ursulines","options":["Les Ursulines","Les coureurs des bois","Les Filles du roi","Les censitaires"]},
    {"q":"Lorsqu'un habitant de la Nouvelle-France tombait gravement malade, il pouvait être soigné par des religieuses dans un établissement fondé pour cette raison. Comment appelle-t-on cet établissement ?","a":"L'Hôtel-Dieu","options":["L'Hôtel-Dieu","Le moulin banal","La palissade","Le Conseil souverain"]},
    {"q":"Des religieux venus de France s'installaient parmi les Premières Nations pour apprendre leur langue et leur enseigner la religion catholique. Comment appelle-t-on ces religieux missionnaires ?","a":"Les Jésuites","options":["Les Jésuites","Les censitaires","Les intendants","Les coureurs des bois"]},
    {"q":"Marguerite Bourgeoys a fondé une communauté religieuse pour enseigner aux enfants de Ville-Marie (Montréal). Quel était le but principal de cette communauté ?","a":"Enseigner aux enfants de la colonie","options":["Enseigner aux enfants de la colonie","Défendre le fort contre les attaques","Cultiver le tabac pour l'exporter","Fabriquer des armes"]},
    {"q":"Jeanne Mance a joué un rôle important dans la fondation de Montréal en s'occupant particulièrement d'un domaine essentiel à la survie des habitants. De quoi s'occupait-elle surtout ?","a":"Des soins de santé (elle a fondé l'Hôtel-Dieu de Montréal)","options":["Des soins de santé (elle a fondé l'Hôtel-Dieu de Montréal)","Du commerce des fourrures avec l'Europe","De la construction des routes","De l'entraînement des soldats"]},
    {"q":"La Nouvelle-France était une colonie appartenant à un pays d'Europe, qui envoyait des lois, de l'argent et des colons. De quel pays la Nouvelle-France était-elle une colonie ?","a":"La France","options":["La France","L'Angleterre","L'Espagne","Le Portugal"]},
    {"q":"Pour peupler la colonie où il y avait beaucoup plus d'hommes que de femmes, le roi de France a payé le voyage de centaines de jeunes femmes vers la Nouvelle-France afin qu'elles s'y marient. Comment les appelait-on ?","a":"Les Filles du roi","options":["Les Filles du roi","Les Ursulines","Les intendantes","Les seigneuresses"]},
    {"q":"L'hiver était une saison très difficile pour les habitants de la Nouvelle-France, qui devaient s'y préparer dès l'automne. Que devaient-ils accumuler avant les froids pour survivre à l'hiver ?","a":"De la nourriture et du bois de chauffage","options":["De la nourriture et du bois de chauffage","Des fleurs séchées","Des jouets pour les enfants","Des livres seulement"]},
    {"q":"Le long des rivières, un endroit précis servait de lieu de rencontre entre les commerçants français et les Premières Nations pour échanger des marchandises. Comment appelle-t-on ce lieu ?","a":"Un poste de traite","options":["Un poste de traite","Un Conseil souverain","Un séminaire","Un rang"]},
    {"q":"Dans un village de la Nouvelle-France, certains habitants avaient un métier spécialisé plutôt que de cultiver la terre, comme fabriquer des outils en fer. Comment appelle-t-on cet artisan qui travaille le métal ?","a":"Un forgeron","options":["Un forgeron","Un intendant","Un gouverneur","Un missionnaire"]},
    {"q":"Le seigneur devait faire construire un bâtiment où les censitaires étaient obligés d'apporter leur grain pour le transformer en farine. Comment s'appelle ce bâtiment ?","a":"Le moulin","options":["Le moulin","Le fort","Le couvent","Le quai"]},
    {"q":"Chaque dimanche, une cloche annonçait aux habitants d'un village de la Nouvelle-France qu'il était temps de se rassembler. D'où venait généralement le son de cette cloche ?","a":"Du clocher de l'église","options":["Du clocher de l'église","Du moulin à farine","Du fort militaire","Du quai du port"]},
    {"q":"La Nouvelle-France était divisée en petits territoires organisés autour d'une église, où les habitants se rencontraient et pratiquaient leur religion. Comment appelle-t-on ce territoire ?","a":"Une paroisse","options":["Une paroisse","Une seigneurie royale","Un rang agricole","Un poste de traite"]},
    {"q":"Pour se protéger du froid pendant l'hiver, les habitants de la Nouvelle-France portaient un long manteau chaud fait de laine tissée à la maison. Comment appelait-on ce manteau d'hiver traditionnel ?","a":"Un capot","options":["Un capot","Un kimono","Un poncho","Un smoking"]},
    {"q":"En 1534, un explorateur français a traversé l'Atlantique et a planté une croix en Gaspésie, prenant possession du territoire au nom du roi de France. Qui était cet explorateur ?","a":"Jacques Cartier","options":["Jacques Cartier","Samuel de Champlain","Paul de Maisonneuve","Jean Talon"]},
    {"q":"Le nom « Canada » viendrait d'un mot iroquoien entendu par Jacques Cartier lors de ses voyages. Que voulait dire ce mot dans la langue des Iroquoiens ?","a":"Village","options":["Village","Rivière","Montagne","Hiver"]},
    {"q":"En 1608, un explorateur français a fondé une ville qui deviendra plus tard la capitale du Québec. Qui a fondé cette ville ?","a":"Samuel de Champlain","options":["Samuel de Champlain","Jacques Cartier","Jeanne Mance","Louis Hébert"]},
    {"q":"Pour développer le commerce des fourrures, Samuel de Champlain a formé des alliances avec plusieurs nations autochtones. Avec quelles nations s'est-il principalement allié ?","a":"Les Hurons-Wendat, les Algonquins et les Innus","options":["Les Hurons-Wendat, les Algonquins et les Innus","Les Espagnols et les Portugais","Les Vikings et les Anglais","Les Aztèques et les Mayas"]},
    {"q":"En 1642, un groupe de colons français a fondé une petite ville nommée Ville-Marie, qui deviendra plus tard une grande ville. Qui a dirigé la fondation de Ville-Marie ?","a":"Paul de Chomedey de Maisonneuve","options":["Paul de Chomedey de Maisonneuve","Jacques Cartier","Jean Talon","François de Laval"]},
    {"q":"Ville-Marie, fondée en 1642 sur les rives du Saint-Laurent, porte aujourd'hui un autre nom bien connu. Quel est ce nom ?","a":"Montréal","options":["Montréal","Québec","Trois-Rivières","Gaspé"]},
    {"q":"En 1634, une troisième ville importante de la Nouvelle-France a été fondée à l'endroit où trois chenaux rencontrent le fleuve. Quelle est cette ville ?","a":"Trois-Rivières","options":["Trois-Rivières","Tadoussac","Louisbourg","Chicoutimi"]},
    {"q":"Grâce aux alliances formées par Champlain avec les Premières Nations, une activité économique très importante a pu se développer en Nouvelle-France. Laquelle ?","a":"Le commerce des fourrures","options":["Le commerce des fourrures","La culture du café","L'exportation de bananes","La pêche à la baleine dans le Pacifique"]},
    {"q":"Pendant plusieurs années, des tensions et des conflits sont survenus entre les colons français et une confédération de nations, notamment à cause du contrôle des routes de fourrure. Comment appelle-t-on ces nations avec lesquelles les relations étaient parfois tendues ?","a":"Les Iroquois (Haudenosaunee)","options":["Les Iroquois (Haudenosaunee)","Les Hurons-Wendat","Les Innus","Les Algonquins"]},
    {"q":"Alliés des Français dès le début de la colonie, les Hurons-Wendat vivaient à l'origine près d'un grand lac avant de s'établir aussi près de Québec. Près de quel endroit vivaient-ils au départ ?","a":"La baie Georgienne","options":["La baie Georgienne","La baie d'Hudson","Le golfe du Mexique","L'océan Pacifique"]},
    {"q":"En 1701, une grande cérémonie a réuni à Montréal les représentants de la Nouvelle-France et de dizaines de nations autochtones pour mettre fin à des conflits. Comment appelle-t-on cet événement ?","a":"La Grande Paix de Montréal","options":["La Grande Paix de Montréal","La Conquête de Québec","Le Grand Conseil de Trois-Rivières","La Fête des Récoltes"]},
    {"q":"Lors de son deuxième voyage, Jacques Cartier a visité un grand village iroquoien situé à l'endroit où se trouve aujourd'hui Montréal. Comment se nommait ce village ?","a":"Hochelaga","options":["Hochelaga","Stadacona","Ville-Marie","Tadoussac"]},
    {"q":"Lors du même voyage, Jacques Cartier a aussi visité un village iroquoien situé près de l'actuelle ville de Québec. Comment se nommait ce village ?","a":"Stadacona","options":["Stadacona","Hochelaga","Louisbourg","Chambly"]},
    {"q":"Parce qu'il a fondé Québec et développé plusieurs alliances essentielles à la colonie, Samuel de Champlain a reçu un surnom encore utilisé aujourd'hui. Quel est ce surnom ?","a":"Le père de la Nouvelle-France","options":["Le père de la Nouvelle-France","Le roi du Canada","Le conquérant des mers","Le seigneur de Québec"]},
    {"q":"Pendant longtemps, la population de la Nouvelle-France a augmenté très lentement. Qu'est-ce qui a aidé à faire croître la population après 1663 ?","a":"L'arrivée des Filles du roi et les efforts de l'intendant Talon","options":["L'arrivée des Filles du roi et les efforts de l'intendant Talon","La construction de nouvelles routes seulement","L'interdiction de se marier","La fermeture des ports"]},
    {"q":"Dans les premières années de la colonie, l'argent monnayé était rare. Comment les habitants et les Premières Nations échangeaient-ils souvent des biens entre eux ?","a":"En troquant directement des marchandises (le troc)","options":["En troquant directement des marchandises (le troc)","En utilisant des cartes de crédit","En empruntant à la banque royale","En payant uniquement par chèque"]},
    {"q":"En hiver, lorsque les rivières étaient gelées, un autre moyen de transport que le canot devenait nécessaire pour se déplacer dans la neige. Lequel ?","a":"Les raquettes ou le toboggan","options":["Les raquettes ou le toboggan","Le canot d'écorce","Le train à vapeur","La bicyclette"]},
    {"q":"Lors des échanges commerciaux entre Européens et Premières Nations, les Français offraient souvent des objets en métal fabriqués en Europe. Que recevaient-ils le plus souvent en retour ?","a":"Des fourrures","options":["Des fourrures","Du pétrole","Des épices exotiques","De l'or"]},
    {"q":"Les Premières Nations ont partagé plusieurs de leurs connaissances avec les nouveaux arrivants français pour les aider à survivre dans ce territoire inconnu. Que leur ont-elles notamment enseigné ?","a":"La culture du maïs et l'usage des raquettes et du canot","options":["La culture du maïs et l'usage des raquettes et du canot","La fabrication du fromage européen","La construction de châteaux de pierre","L'usage de la boussole"]},
    {"q":"Les vêtements traditionnels des Iroquoiens étaient fabriqués avec la peau d'un animal souvent chassé en forêt. De quel animal provenait principalement cette peau ?","a":"Le cerf (chevreuil)","options":["Le cerf (chevreuil)","Le mouton","Le cochon","La vache"]},
    {"q":"Une maison d'habitant en Nouvelle-France était construite en bois ou en pierre et possédait un élément essentiel pour se chauffer durant l'hiver. Quel était cet élément ?","a":"Un foyer (une cheminée)","options":["Un foyer (une cheminée)","Un climatiseur","Un chauffage électrique","Un puits creusé au centre"]},
    {"q":"Avant l'arrivée des Européens, les Premières Nations fabriquaient leurs outils avec des matériaux naturels. Après le début du commerce avec les Français, quel nouveau matériau ont-elles commencé à utiliser pour leurs outils ?","a":"Le métal","options":["Le métal","Le plastique","Le verre trempé","Le béton"]},
    {"q":"Pour conserver la viande et le poisson longtemps sans réfrigérateur, les Premières Nations et les habitants utilisaient une technique de conservation basée sur la chaleur et la fumée. Comment s'appelle cette technique ?","a":"Le fumage","options":["Le fumage","La congélation","La mise en conserve","La pasteurisation"]},
    {"q":"Dans une maison d'habitant en Nouvelle-France, les repas étaient souvent simples et comprenaient du pain, de la soupe et du porc salé. D'où provenaient la plupart de ces aliments ?","a":"Du jardin et de la ferme de la famille","options":["Du jardin et de la ferme de la famille","D'un supermarché du village","De l'importation depuis l'Asie","D'un restaurant local"]},
    {"q":"Un plat traditionnel à base de maïs, souvent cuisiné en bouillie ou en soupe, faisait partie de l'alimentation de plusieurs Premières Nations. Comment s'appelle ce plat ?","a":"La sagamité","options":["La sagamité","La poutine","La tourtière","Le pâté chinois"]},
    {"q":"Le mode de vie des peuples autochtones était fortement organisé selon les saisons. Que faisaient-ils généralement au printemps, une fois la neige fondue ?","a":"Ils plantaient ou pêchaient selon leur mode de vie","options":["Ils plantaient ou pêchaient selon leur mode de vie","Ils restaient enfermés tout le temps","Ils célébraient Noël","Ils construisaient des igloos uniquement"]},
    {"q":"Bien avant l'arrivée des Européens, les Premières Nations récoltaient la sève sucrée d'un arbre au printemps pour la faire bouillir. Quel arbre récoltaient-elles ainsi ?","a":"L'érable","options":["L'érable","Le bouleau","Le sapin","Le chêne"]},
    {"q":"Contrairement aux habitants de la Nouvelle-France qui portaient des vêtements tissés en laine, plusieurs peuples autochtones fabriquaient leurs vêtements avec un autre matériau. Lequel ?","a":"Des peaux d'animaux tannées","options":["Des peaux d'animaux tannées","Du coton égyptien","De la soie chinoise","Du nylon"]},
    {"q":"Certaines Premières Nations utilisaient de petites perles violettes et blanches fabriquées à partir de coquillages pour sceller des ententes importantes ou raconter leur histoire. Comment appelle-t-on ces perles ?","a":"Le wampum","options":["Le wampum","Le capot","Le cens","La corvée"]},
    {"q":"La forme allongée et large des raquettes permettait aux marcheurs de faire quelque chose de précis en hiver. Que permettaient-elles surtout d'éviter ?","a":"De s'enfoncer dans la neige","options":["De s'enfoncer dans la neige","De glisser sur la glace","D'avoir froid aux mains","De se perdre en forêt"]},
    {"q":"Le toboggan était un outil de transport très utile en hiver pour déplacer de lourdes charges sur la neige. Comment était-il généralement tiré ?","a":"À la main ou par des chiens","options":["À la main ou par des chiens","Par un moteur à essence","Par un cheval de trait uniquement","Par un tracteur"]},
    {"q":"Pour attraper le poisson dans les rivières, les Premières Nations utilisaient plusieurs techniques différentes. Lesquelles employaient-elles le plus souvent ?","a":"Des filets, des harpons et des barrages de pêche","options":["Des filets, des harpons et des barrages de pêche","Des lignes à moteur électrique","Des filets en plastique importés","Des cannes à pêche modernes en carbone"]},
    {"q":"Durant l'hiver 1535-1536, l'équipage de Jacques Cartier souffrait d'une grave maladie causée par un manque de vitamine C. Que lui ont enseigné les Iroquoiens de Stadacona pour le guérir ?","a":"Boire une tisane faite d'écorce de cèdre blanc","options":["Boire une tisane faite d'écorce de cèdre blanc","Manger seulement de la viande crue","Rester au lit sans bouger","Boire de l'eau de mer"]},
    {"q":"Une famille d'habitants en Nouvelle-France devait accomplir plusieurs tâches sans aide extérieure pour subvenir à ses besoins. Que devait-elle notamment faire elle-même ?","a":"Cultiver sa nourriture, fabriquer ses vêtements et construire sa maison","options":["Cultiver sa nourriture, fabriquer ses vêtements et construire sa maison","Acheter tout dans un grand centre commercial","Importer sa nourriture de France chaque semaine","Payer quelqu'un d'autre pour tout faire"]},
    {"q":"La maison longue iroquoienne et le wigwam algonquien n'étaient pas construits pour le même nombre de personnes. Quelle était la principale différence entre les deux habitations ?","a":"La maison longue abritait plusieurs familles, le wigwam une seule","options":["La maison longue abritait plusieurs familles, le wigwam une seule","Le wigwam était plus grand que la maison longue","Les deux étaient faites de pierre","Les deux logeaient des centaines de personnes"]},
    {"q":"Le roi de France nommait un représentant en Nouvelle-France chargé des questions militaires et des relations avec les nations autochtones et les colonies voisines. Comment appelle-t-on ce représentant ?","a":"Le gouverneur","options":["Le gouverneur","L'intendant","L'évêque","Le censitaire"]},
    {"q":"Un autre représentant du roi s'occupait plutôt de la justice, des finances et du développement économique de la colonie. Comment appelle-t-on ce représentant ?","a":"L'intendant","options":["L'intendant","Le gouverneur","Le seigneur","Le missionnaire"]},
    {"q":"Une troisième personne importante dirigeait les affaires religieuses de toute la Nouvelle-France. Quel est le titre de cette personne ?","a":"L'évêque","options":["L'évêque","Le censitaire","Le coureur des bois","Le forgeron"]},
    {"q":"Le gouverneur, l'intendant et l'évêque siégeaient ensemble pour gouverner la colonie et prendre des décisions importantes. Comment appelle-t-on cette assemblée ?","a":"Le Conseil souverain","options":["Le Conseil souverain","La Grande Paix","Le Rang royal","La Corvée"]},
    {"q":"Dans la colonie, l'Église jouait un rôle essentiel dans des domaines que l'État ne gérait pas directement à cette époque, notamment avec les écoles et les hôpitaux. De quels domaines s'agissait-il surtout ?","a":"L'éducation et la santé","options":["L'éducation et la santé","Le commerce des fourrures","La construction des routes","L'armée royale"]},
    {"q":"Au début de la colonie, une activité économique dominait largement toutes les autres en Nouvelle-France. Laquelle ?","a":"Le commerce des fourrures","options":["Le commerce des fourrures","La pêche aux crevettes","L'extraction de pétrole","Le tourisme"]},
    {"q":"Avec le temps, une autre activité économique a pris de plus en plus d'importance en Nouvelle-France, notamment la culture du blé. Comment appelle-t-on cette activité ?","a":"L'agriculture","options":["L'agriculture","La pêche à la baleine","L'exploitation minière","L'industrie du jouet"]},
    {"q":"En 1666, l'intendant Jean Talon a fait compter tous les habitants de la Nouvelle-France, un peu comme on le fait encore aujourd'hui. Comment appelle-t-on ce dénombrement de la population ?","a":"Un recensement","options":["Un recensement","Une élection","Une corvée","Une paroisse"]},
    {"q":"En échange de sa terre, le seigneur avait plusieurs responsabilités envers ses censitaires, comme construire un moulin. Quelle autre construction devait-il souvent offrir sur ses terres ?","a":"Un manoir et parfois une église","options":["Un manoir et parfois une église","Un aéroport","Un chemin de fer","Une usine d'automobiles"]},
    {"q":"En retour de sa terre, le censitaire devait remplir certaines obligations envers le seigneur, comme travailler quelques jours par année sur les terres du seigneur. Comment appelle-t-on ce travail obligatoire ?","a":"La corvée","options":["La corvée","Le recensement","La palissade","La sagamité"]},
    {"q":"Pour se protéger contre d'éventuelles attaques, plusieurs villages et villes de la Nouvelle-France ont fait construire une structure défensive en bois ou en pierre. Comment appelle-t-on cette structure ?","a":"Un fort","options":["Un fort","Un moulin","Un couvent","Un quai"]},
    {"q":"Au début de la colonie, une compagnie privée détenait souvent le droit exclusif d'acheter et de vendre les fourrures. Comment appelle-t-on ce droit exclusif accordé à une seule compagnie ?","a":"Un monopole","options":["Un monopole","Un recensement","Une corvée","Une paroisse"]},
    {"q":"La plupart des colons venus s'installer en Nouvelle-France provenaient d'une région précise de la France. De quelle partie de la France venaient la majorité des colons ?","a":"L'ouest de la France (comme la Normandie)","options":["L'ouest de la France (comme la Normandie)","Le sud de l'Italie","Le nord de l'Espagne","L'est de l'Allemagne"]},
    {"q":"François de Laval a occupé un rôle religieux très important en Nouvelle-France et a aussi fondé un établissement pour former de futurs prêtres. Quel était son titre ?","a":"Le premier évêque de la Nouvelle-France","options":["Le premier évêque de la Nouvelle-France","Le premier gouverneur de Montréal","Le premier coureur des bois","Le premier roi du Canada"]},
    {"q":"Jean Talon a occupé un poste administratif important et a encouragé les mariages, l'agriculture et l'industrie dans la colonie. Quel était son titre ?","a":"Intendant","options":["Intendant","Gouverneur","Évêque","Seigneur"]},
    {"q":"Le territoire du Québec compte quatre saisons très différentes les unes des autres. Après l'hiver, quelle saison amène la fonte des neiges et le début des semences ?","a":"Le printemps","options":["Le printemps","L'été","L'automne","Une deuxième saison d'hiver"]},
    {"q":"Avant la construction des routes, les cours d'eau jouaient un rôle essentiel pour les déplacements en Nouvelle-France. Pourquoi les rivières et le fleuve étaient-ils si importants ?","a":"Ils servaient de principales voies de transport","options":["Ils servaient de principales voies de transport","Ils empêchaient tout déplacement","Ils n'avaient aucune utilité","Ils servaient seulement à la baignade"]},
    {"q":"À l'époque de la Nouvelle-France, la majeure partie du territoire était recouverte d'un même type de paysage naturel qui fournissait bois, gibier et abri. De quel paysage s'agit-il ?","a":"La forêt","options":["La forêt","Le désert","La toundra polaire","La savane"]},
    {"q":"La plupart des villages et des villes de la Nouvelle-France, comme Québec, Montréal et Trois-Rivières, ont été construits près d'un même élément géographique. Lequel ?","a":"Le fleuve Saint-Laurent ou ses affluents","options":["Le fleuve Saint-Laurent ou ses affluents","Un désert de sable","Une chaîne de montagnes isolée","L'océan Pacifique"]},
    {"q":"Aujourd'hui, certains lieux historiques permettent aux enfants de visiter des reconstitutions de villages iroquoiens ou de forts de la Nouvelle-France. À quoi servent principalement ces lieux ?","a":"À faire connaître et à préserver l'histoire","options":["À faire connaître et à préserver l'histoire","À cultiver du maïs pour le vendre","À loger les touristes en permanence","À remplacer les écoles"]},
    {"q":"Entre l'an 1500 et l'année 1745, le territoire s'est beaucoup transformé, passant de simples villages et postes de traite à quelque chose de plus grand. Qu'est-il devenu vers 1745 ?","a":"Une colonie plus peuplée, avec des villes et des seigneuries organisées","options":["Une colonie plus peuplée, avec des villes et des seigneuries organisées","Un territoire resté exactement pareil, sans aucun changement","Un territoire complètement abandonné","Un désert sans habitants"]}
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

// --- Relax Zone (Détente): free-play, no scoring, no pressure ---

let relaxAudioCtx = null;
function playPopSound(freq, duration) {
  try {
    if (!relaxAudioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      relaxAudioCtx = new AC();
    }
    const ctx = relaxAudioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (e) { /* Web Audio unavailable — silently skip the sound */ }
}

function renderRelax() {
  return `
    <div class="slide">
      <h2 style="display:flex; align-items:center; justify-content:center; gap:0.5rem;">🧘 Zone de détente</h2>
      <p style="margin-top:-1rem;">Prends une pause et amuse-toi, sans pression !</p>
      <div class="relax-tabs">
        <button class="relax-tab ${state.relaxMode === 'blocks' ? 'active' : ''}" onclick="switchRelaxMode('blocks')">🧱 Blocs</button>
        <button class="relax-tab ${state.relaxMode === 'bubbles' ? 'active' : ''}" onclick="switchRelaxMode('bubbles')">🫧 Bulles</button>
      </div>
      <div class="glass-card" style="width:100%; padding: 1.5rem;">
        ${state.relaxMode === 'bubbles' ? renderRelaxBubbles() : renderRelaxBlocks()}
      </div>
    </div>
  `;
}

function switchRelaxMode(mode) {
  stopBubbles();
  state.relaxMode = mode;
  renderScreen('relax');
}

// --- Building blocks ---
// Stacking uses a fine-grained column heightmap (in UNITs) so pieces of
// different footprints (a wide rectangle spans more columns than a square)
// can rest level on top of whatever is tallest beneath their footprint,
// like real building blocks rather than a single-width grid.
const BLOCK_UNIT = 20;
const BLOCK_COLORS = ['#FF6B6B', '#FFA94D', '#FFD43B', '#69DB7C', '#4ECDC4', '#4DABF7', '#9775FA', '#F783AC', '#8D6E63'];
const BLOCK_SHAPES = [
  { id: 'square', wUnits: 2, hUnits: 2 },
  { id: 'wide', wUnits: 4, hUnits: 2 },
  { id: 'triangle', wUnits: 2, hUnits: 2 },
  { id: 'circle', wUnits: 2, hUnits: 2 },
  { id: 'arch', wUnits: 2, hUnits: 2 }
];
let selectedBlockColor = BLOCK_COLORS[0];
let selectedBlockShapeId = BLOCK_SHAPES[0].id;
let blockHeightMap = [];
let blockGridColumns = 0;

function renderRelaxBlocks() {
  return `
    <div style="text-align:center;">
      <p style="font-size:1.1rem; margin-bottom:1rem;">Choisis une forme et une couleur, puis clique dans la zone pour empiler des blocs. Reclique sur un bloc du dessus pour l'enlever !</p>
      <div class="shape-palette">
        ${BLOCK_SHAPES.map(s => `<button class="shape-swatch ${s.id === selectedBlockShapeId ? 'active' : ''}" onclick="selectBlockShape('${s.id}', this)"><span class="shape-preview shape-${s.id}"></span></button>`).join('')}
      </div>
      <div class="color-palette">
        ${BLOCK_COLORS.map(c => `<button class="color-swatch ${c === selectedBlockColor ? 'active' : ''}" style="background:${c};" onclick="selectBlockColor('${c}', this)"></button>`).join('')}
      </div>
      <div id="blocksCanvas" class="blocks-canvas" onclick="handleBlocksCanvasClick(event)"></div>
      <button class="btn btn-secondary" style="margin-top:1.5rem;" onclick="clearBlocks()">🧹 Effacer tout</button>
    </div>
  `;
}

function selectBlockColor(color, btn) {
  selectedBlockColor = color;
  document.querySelectorAll('.color-swatch').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function selectBlockShape(shapeId, btn) {
  selectedBlockShapeId = shapeId;
  document.querySelectorAll('.shape-swatch').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function initBlocksCanvas() {
  const canvas = document.getElementById('blocksCanvas');
  if (!canvas) return;
  const width = canvas.clientWidth || 300;
  blockGridColumns = Math.max(1, Math.floor(width / BLOCK_UNIT));
  blockHeightMap = new Array(blockGridColumns).fill(0);
  canvas.innerHTML = '';
}

function handleBlocksCanvasClick(evt) {
  const canvas = document.getElementById('blocksCanvas');
  if (!canvas) return;
  const shape = BLOCK_SHAPES.find(s => s.id === selectedBlockShapeId) || BLOCK_SHAPES[0];
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  let startCol = Math.round(x / BLOCK_UNIT - shape.wUnits / 2);
  startCol = Math.max(0, Math.min(blockGridColumns - shape.wUnits, startCol));
  placeBlock(shape, startCol);
}

function placeBlock(shape, startCol) {
  const canvas = document.getElementById('blocksCanvas');
  if (!canvas) return;
  const maxRowUnits = Math.max(shape.hUnits, Math.floor(canvas.clientHeight / BLOCK_UNIT));

  let landingRow = 0;
  for (let c = startCol; c < startCol + shape.wUnits; c++) {
    landingRow = Math.max(landingRow, blockHeightMap[c] || 0);
  }
  if (landingRow + shape.hUnits > maxRowUnits) return; // that spot is full, ignore politely

  for (let c = startCol; c < startCol + shape.wUnits; c++) {
    blockHeightMap[c] = landingRow + shape.hUnits;
  }

  const block = document.createElement('div');
  block.className = 'block-item shape-' + shape.id;
  block.style.left = (startCol * BLOCK_UNIT) + 'px';
  block.style.bottom = (landingRow * BLOCK_UNIT) + 'px';
  block.style.width = (shape.wUnits * BLOCK_UNIT - 4) + 'px';
  block.style.height = (shape.hUnits * BLOCK_UNIT - 4) + 'px';
  block.style.background = selectedBlockColor;
  block.style.setProperty('--wiggle', (Math.random() * 6 - 3) + 'deg');
  block.dataset.startCol = startCol;
  block.dataset.span = shape.wUnits;
  block.dataset.row = landingRow;
  block.dataset.hUnits = shape.hUnits;
  block.onclick = function(e) {
    e.stopPropagation();
    removeBlock(block);
  };
  canvas.appendChild(block);
  playPopSound(300 + landingRow * 8, 0.15);
}

function removeBlock(block) {
  const startCol = parseInt(block.dataset.startCol, 10);
  const span = parseInt(block.dataset.span, 10);
  const row = parseInt(block.dataset.row, 10);
  const hUnits = parseInt(block.dataset.hUnits, 10);
  // Only removable if nothing rests on top of it anywhere in its footprint.
  for (let c = startCol; c < startCol + span; c++) {
    if (blockHeightMap[c] !== row + hUnits) return;
  }
  for (let c = startCol; c < startCol + span; c++) {
    blockHeightMap[c] = row;
  }
  block.classList.add('block-pop-out');
  playPopSound(220, 0.12);
  setTimeout(() => block.remove(), 150);
}

function clearBlocks() {
  const canvas = document.getElementById('blocksCanvas');
  if (canvas) canvas.innerHTML = '';
  blockHeightMap = new Array(blockGridColumns).fill(0);
}

// --- Bubble pop: bubbles fall from the top, tap to shoot them before they
// reach the ground. No fail state — missing one just makes a soft splash,
// this stays a no-pressure break, just with something to aim for.
const BUBBLE_COLORS = ['#FFADAD', '#FFD6A5', '#FDFFB6', '#CAFFBF', '#9BF6FF', '#A0C4FF', '#BDB2FF', '#FFC6FF'];
let bubbleSpawnTimers = [];
let fallingBubbles = [];
let bubbleRAF = null;
let bubbleLastTick = null;
let bubblesPopped = 0;
let bubblesMissed = 0;

function renderRelaxBubbles() {
  return `
    <div style="text-align:center;">
      <p style="font-size:1.1rem; margin-bottom:1rem;">Vise les bulles qui tombent et fais-les éclater avant qu'elles touchent le sol !</p>
      <div class="bubble-stats">🎯 Attrapées : <span id="bubblesPoppedCount">0</span> &nbsp; 💧 Tombées : <span id="bubblesMissedCount">0</span></div>
      <div id="bubblesCanvas" class="bubbles-canvas">
        <div class="bubbles-ground"></div>
        <div class="bubble-shooter">🪄</div>
      </div>
    </div>
  `;
}

function updateBubbleStats() {
  const p = document.getElementById('bubblesPoppedCount');
  const m = document.getElementById('bubblesMissedCount');
  if (p) p.innerText = bubblesPopped;
  if (m) m.innerText = bubblesMissed;
}

function stopBubbles() {
  if (bubbleRAF) { cancelAnimationFrame(bubbleRAF); bubbleRAF = null; }
  bubbleSpawnTimers.forEach(t => clearTimeout(t));
  bubbleSpawnTimers = [];
  bubbleLastTick = null;
  fallingBubbles = [];
}

function initBubbles() {
  const canvas = document.getElementById('bubblesCanvas');
  if (!canvas) return;
  stopBubbles();
  bubblesPopped = 0;
  bubblesMissed = 0;
  updateBubbleStats();
  const count = 8;
  for (let i = 0; i < count; i++) {
    const t = setTimeout(() => spawnFallingBubble(canvas), i * 700);
    bubbleSpawnTimers.push(t);
  }
  bubbleRAF = requestAnimationFrame(bubbleTick);
}

function spawnFallingBubble(canvas) {
  if (!canvas || !document.body.contains(canvas)) return;
  const size = 32 + Math.random() * 34;
  const x = Math.random() * Math.max(0, canvas.clientWidth - size);
  const el = document.createElement('div');
  el.className = 'bubble-item';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  el.style.left = x + 'px';
  el.style.top = -size + 'px';
  el.style.background = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)];
  const bubbleObj = { el, x, y: -size, size, speed: 22 + Math.random() * 30, popped: false };
  el.onclick = function() { shootBubble(bubbleObj, canvas); };
  canvas.insertBefore(el, canvas.firstChild);
  fallingBubbles.push(bubbleObj);
}

function bubbleTick(ts) {
  const canvas = document.getElementById('bubblesCanvas');
  if (!canvas) { bubbleRAF = null; bubbleLastTick = null; return; } // left the bubbles screen
  if (!bubbleLastTick) bubbleLastTick = ts;
  const dt = Math.min((ts - bubbleLastTick) / 1000, 0.1);
  bubbleLastTick = ts;

  const groundY = canvas.clientHeight - 14; // 14px ground strip
  fallingBubbles.forEach(b => {
    if (b.popped) return;
    b.y += b.speed * dt;
    b.el.style.top = b.y + 'px';
    if (b.y + b.size >= groundY) landBubble(b, canvas);
  });
  fallingBubbles = fallingBubbles.filter(b => !b.popped);
  bubbleRAF = requestAnimationFrame(bubbleTick);
}

function respawnSoon(canvas) {
  const delay = 300 + Math.random() * 900;
  const t = setTimeout(() => spawnFallingBubble(canvas), delay);
  bubbleSpawnTimers.push(t);
}

function shootBubble(b, canvas) {
  if (b.popped) return;
  b.popped = true;
  bubblesPopped++;
  updateBubbleStats();
  playPopSound(550 + Math.random() * 300, 0.18);
  spawnProjectile(canvas, b.x + b.size / 2, b.y + b.size / 2);
  b.el.classList.add('popping');
  setTimeout(() => b.el.remove(), 200);
  respawnSoon(canvas);
}

function landBubble(b, canvas) {
  if (b.popped) return;
  b.popped = true;
  bubblesMissed++;
  updateBubbleStats();
  b.el.classList.add('splash');
  setTimeout(() => b.el.remove(), 250);
  respawnSoon(canvas);
}

function spawnProjectile(canvas, targetX, targetY) {
  const shooter = canvas.querySelector('.bubble-shooter');
  const startX = shooter ? shooter.offsetLeft + shooter.offsetWidth / 2 : canvas.clientWidth / 2;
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
