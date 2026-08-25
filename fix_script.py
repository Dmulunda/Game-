import os

with open('script.js', 'r') as f:
    lines = f.readlines()

# Line numbers in view_file were 1-indexed. lines[:777] should be lines 1-777.
# Line 777 in current broken file is: 777:           ${makeHTMLWordsClickable(story.text)}
# We want to keep this line and complete it.
part1 = "".join(lines[:777])

part2 = """
        <div class="question-text" style="font-size: 2rem; margin-top: 1rem;">
          ${makeHTMLWordsClickable(story.question)}
        </div>
        <div class="choice-grid" style="grid-template-columns: 1fr 1fr;">
          ${shuffledOptions.map(opt => 
            `<button class="btn btn-primary" style="padding: 1rem; font-size: 1.2rem;" onclick="checkReading9(this, '${opt.replace(/'/g, "\\\\'")}')">${opt}</button>`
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
    handleCorrectAnswer();
    setTimeout(() => renderScreen('game'), 2500);
  } else {
    handleWrongAnswer();
  }
}

// --- Common Game Handlers ---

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

function renderSettings() {
  return `
    <div class="glass-card slide" style="max-width: 600px; margin: 0 auto;">
      <h2 style="text-align:center;">⚙️ Paramètres IA</h2>
      <p style="text-align: left; margin-bottom: 1rem; font-size: 1.1rem;">
        Entrez une clé API <a href="https://aistudio.google.com/" target="_blank" style="color:var(--secondary);">Google Gemini</a> pour générer des questions à l'infini.<br><br>Si vous laissez ce champ vide, le jeu utilisera son intelligence classique de base intégrée.
      </p>
      <input type="password" id="apiKeyInput" class="input-field" placeholder="Votre clé API Gemini (AIzaSy...)" value="${state.apiKey}" style="max-width: 100%; margin-bottom: 2rem; font-size: 1rem;">
      <div style="display:flex; gap:1rem; justify-content:center;">
        <button class="btn btn-primary" onclick="saveSettings()">Enregistrer</button>
        <button class="btn btn-secondary" onclick="renderScreen('welcome')">Retour</button>
      </div>
    </div>
  `;
}

window.saveSettings = function() {
  const val = document.getElementById('apiKeyInput').value.trim();
  state.apiKey = val;
  localStorage.setItem('educajeux_api_key', val);
  renderScreen('welcome');
}

function buildAIPrompt(age, subject) {
  let instructions = "Tu es un créateur de jeux pour enfants québécois. ";
  
  let subjDesc = subject;
  if (state.subSubject) {
    if (state.subSubject === 'counting') subjDesc = "mathématiques (apprendre à compter)";
    if (state.subSubject === 'shapes') subjDesc = "mathématiques (reconnaître les formes ou couleurs)";
    if (state.subSubject === 'alphabet') subjDesc = "français (apprendre les lettres de l'alphabet)";
    if (state.subSubject === 'vocab') subjDesc = "français (vocabulaire et association image-mot)";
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

    if (!response.ok) throw new Error("Clé API invalide ou refusée.");
    
    const jsonStr = await response.json();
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
          `<button class="btn btn-primary answer-btn" style="padding: 1rem; ${state.age === '5' ? 'font-size: 4rem;' : 'font-size: 1.2rem;'}" onclick="checkAIArea(this, '${opt.toString().replace(/'/g, "\\\\'")}')">${opt}</button>`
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
    handleCorrectAnswer();
    setTimeout(() => renderScreen('game'), 2500);
  } else {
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
    { word: '🌙', spoken: 'Trouve la lune' }
  ];
  const item = items[Math.floor(Math.random() * items.length)];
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
          ${shuffledOptions.map(opt => `<button class="btn btn-primary answer-btn" style="font-size:4rem;" onclick="checkVocab5('${opt}')">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
window.checkVocab5 = function(answer) {
  if (answer === vocab5CorrectAnswer) {
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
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
    { word: '🔵', spoken: 'Trouve le cercle bleu' }
  ];
  const item = items[Math.floor(Math.random() * items.length)];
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
          ${shuffledOptions.map(opt => `<button class="btn btn-primary answer-btn" style="font-size:4rem;" onclick="checkShapes5('${opt}')">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
window.checkShapes5 = function(answer) {
  if (answer === shapes5CorrectAnswer) {
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    handleWrongAnswer(); speakText("Essaie encore !");
  }
}

let logic9CorrectAnswer = '';
function game9MathLogic() {
  const q1 = { q: 'J\\'ai 12 pommes. J\\'en mange 3 et j\\'en donne 2 à mon frère. Combien m\\'en reste-t-il ?', a: 7 };
  const q2 = { q: 'Un livre coûte 15$. J\\'ai un billet de 20$. Combien va-t-on me rendre ?', a: 5 };
  const q3 = { q: 'Il y a 3 boîtes. Chaque boîte contient 5 crayons. Combien y a-t-il de crayons au total ?', a: 15 };
  const arr = [q1, q2, q3];
  const item = arr[Math.floor(Math.random() * arr.length)];
  logic9CorrectAnswer = item.a;
  let options = new Set([item.a]);
  while(options.size < 4) {
    options.add(item.a + Math.floor(Math.random() * 10) - 4);
  }
  const shuffledOptions = Array.from(options).sort(() => Math.random() - 0.5);
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="story-text">${item.q}</div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => `<button class="btn btn-primary answer-btn" onclick="checkLogic9(${opt})">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
window.checkLogic9 = function(answer) {
  if (answer === logic9CorrectAnswer) {
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    handleWrongAnswer();
  }
}

function buildFrenchSub9(type) {
  const db = {
    verbs: [
      { text: 'Le petit chien court très vite dans le jardin.', q: 'Quel est le verbe conjugué ?', a: 'court', options: ['petit', 'chien', 'court', 'jardin'] },
      { text: 'Nous mangeons une grosse pomme rouge.', q: 'Quel est le verbe conjugué ?', a: 'mangeons', options: ['Nous', 'mangeons', 'grosse', 'rouge'] }
    ],
    grammar: [
      { text: 'Elle regarde la magnifique fleur jaune.', q: 'Quel est le pronom dans la phrase ?', a: 'Elle', options: ['regarde', 'Elle', 'magnifique', 'jaune'] },
      { text: 'Le grand garçon joue au ballon.', q: 'Trouve l\\'adjectif dans cette phrase.', a: 'grand', options: ['garçon', 'joue', 'ballon', 'grand'] }
    ]
  };
  const arr = db[type] || db.verbs;
  const item = arr[Math.floor(Math.random() * arr.length)];
  let localAnswer = item.a;
  const shuffledOptions = [...item.options].sort(() => Math.random() - 0.5);
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="story-text">${makeHTMLWordsClickable(item.text)}</div>
        <div class="question-text" style="font-size: 2rem;">${makeHTMLWordsClickable(item.q)} ${getAudioButtonHtml(item.q)}</div>
        <div class="answers-grid" style="grid-template-columns: 1fr 1fr;">
          ${shuffledOptions.map(opt => `<button class="btn btn-primary" style="padding:1rem; font-size:1.5rem;" onclick="checkFrenchSub9('${opt}', '${localAnswer}')">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
function game9FrenchVerbs() { return buildFrenchSub9('verbs'); }
function game9FrenchGrammar() { return buildFrenchSub9('grammar'); }
window.checkFrenchSub9 = function(answer, correct) {
  if (answer === correct) {
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    handleWrongAnswer();
  }
}

let universSocial9CorrectAnswer = '';
function game9UniversSocial() {
  const q1 = { q: "L'agriculture au Québec a beaucoup changé depuis l'époque des Seigneurs. Quelle machine aide aujourd'hui à récolter le blé ?", a: "La moissonneuse-batteuse", options: ["La charrue à bœufs", "La moissonneuse-batteuse", "La pelle", "Le râteau"] };
  const q2 = { q: "Le Québec est situé sur quel continent ?", a: "Amérique du Nord", options: ["Europe", "Afrique", "Amérique du Nord", "Asie"] };
  const q3 = { q: "Quel fleuve important traverse le Québec ?", a: "Le Saint-Laurent", options: ["Le Nil", "L'Amazone", "Le Saint-Laurent", "Le Mississippi"] };
  const arr = [q1, q2, q3];
  const item = arr[Math.floor(Math.random() * arr.length)];
  universSocial9CorrectAnswer = item.a;
  const shuffledOptions = [...item.options].sort(() => Math.random() - 0.5);
  return `
    <div class="glass-card slide" id="gameCard">
      <div class="game-area">
        <div class="story-text">${item.q}</div>
        <div class="answers-grid">
          ${shuffledOptions.map(opt => `<button class="btn btn-primary answer-btn" onclick="checkUniversSocial9('${opt}')">${opt}</button>`).join('')}
        </div>
        <button class="btn btn-secondary" onclick="renderScreen('game')" style="margin-top:2rem;">Autre question ➔</button>
      </div>
    </div>
  `;
}
window.checkUniversSocial9 = function(answer) {
  if (answer === universSocial9CorrectAnswer) {
    handleCorrectAnswer(); setTimeout(() => renderScreen('game'), 2000);
  } else {
    handleWrongAnswer();
  }
}
"""

with open('script.js', 'w') as f:
    f.write(part1 + part2)
