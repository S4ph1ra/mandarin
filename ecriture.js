// =====================================================
// ECRITURE.JS : TOUT LE TRACÉ DES CARACTÈRES, DANS UNE SEULE PAGE
// =====================================================
// La page « Écriture » a trois onglets :
//   1. Animation   : voir l'ordre des traits, puis s'entraîner
//   2. Tracé libre : écrire au doigt sur une feuille, avec ou sans modèle
//   3. Tracé guidé : entraînement en 3 étapes, avec vérification des traits
//
// Utilise la bibliothèque Hanzi Writer (chargée dans index.html).
// Les textes et réglages sont juste en dessous.

import { state, onStateChange } from "./state.js";
import { el } from "./ui.js";

// =====================================================
// TEXTES ET RÉGLAGES (modifie ici)
// =====================================================

// ---------- LA PAGE ET SES ONGLETS ----------
const ECRITURE = {
    pageId: "page-ecriture",
    title: "Écriture",

    modes: [
        {
            id: "animation",
            label: "▶ Animation",
            description: "Apprends l'ordre des traits et entraîne-toi à tracer chaque caractère."
        },
        {
            id: "libre",
            label: "✍ Tracé libre",
            description: "Entraîne-toi à écrire un caractère au doigt, avec ou sans modèle. Le site ne corrige pas ton tracé : compare-le toi-même."
        },
        {
            id: "guide",
            label: "🎯 Tracé guidé",
            description: "Pour chaque caractère : 1. regarde l'animation, 2. trace par-dessus le modèle, 3. trace sans modèle. Tant que tu ne le connais pas, on recommence."
        }
    ],

    modeError: "Cette partie n'a pas pu se charger. Recharge la page.",

    // Messages communs
    loadError: "Impossible de charger l'outil de tracé. Vérifie ta connexion.",
    charError: "Ce caractère n'est pas disponible.",
    noWords: "Ajoute d'abord des mots dans ton vocabulaire pour pouvoir t'entraîner.",

    // Apparence commune (Animation et Tracé guidé)
    strokeColor: "#741E29",         // couleur du caractère
    outlineColor: "#E8DED5",        // couleur du contour
    drawingColor: "#A92732",        // couleur de ton tracé
    highlightColor: "#A92732",      // couleur du trait suggéré
    animationSpeed: 1,              // 1 = normal, 2 = deux fois plus vite
    delayBetweenStrokes: 300        // pause entre les traits (ms)
};

// ---------- ONGLET 1 : ANIMATION ----------
const ANIMATION = {
    categoryLabel: "Catégorie",
    wordLabel: "Mot",
    chooseCategory: "Choisis une catégorie",
    chooseWord: "Choisis un mot",

    animateButton: "▶ Animation",
    practiceButton: "✍ S'entraîner",
    animateAllButton: "▶ Animer tout le mot",

    practiceHint: "Trace le caractère avec ton doigt, trait par trait.",
    practiceDone: "Bravo, caractère terminé !",
    noHanzi: "Ce mot ne contient aucun caractère chinois.",

    size: 160,                      // taille d'un caractère en pixels
    showHintAfterMisses: 2          // aide après N erreurs
};

// ---------- ONGLET 2 : TRACÉ LIBRE ----------
const LIBRE = {
    categoryLabel: "Catégorie (facultatif)",
    wordLabel: "Mot",
    noCategory: "Feuille libre (sans modèle)",
    chooseWord: "Choisis un mot",
    characterLabel: "Caractère à écrire",

    modelOn: "👁 Modèle affiché",
    modelOff: "🙈 Modèle caché",
    undo: "↩ Annuler le trait",
    clear: "🗑 Effacer",
    strokes: (count) => "Traits : " + count,

    maxSize: 340,                          // taille maximale de la feuille (pixels)
    ink: "#741E29",                        // couleur de ton tracé
    inkWidth: 9,                           // épaisseur du trait
    modelColor: "rgba(130, 118, 111, 0.30)",   // couleur du modèle
    gridColor: "#DCD1C8",                  // couleur du quadrillage
    paperColor: "#FFFFFF"
};

// ---------- ONGLET 3 : TRACÉ GUIDÉ ----------
const GUIDE = {
    sourceLabel: "Vocabulaire",
    allVocabulary: "Tout mon vocabulaire",
    countLabel: "Nombre de caractères",
    countAll: "Tous",
    counts: [5, 10, 20, 0],          // 0 = tous
    start: "Commencer l'entraînement",
    skipChar: "Passer ce caractère →",

    progress: (index, total) => "Caractère " + index + " / " + total,
    attempt: (number) => "Essai n° " + number,

    steps: [
        { title: "Étape 1 sur 3 : regarde", help: "Observe l'ordre et le sens des traits." },
        { title: "Étape 2 sur 3 : trace par-dessus le modèle", help: "Suis le modèle avec ton doigt, trait par trait." },
        { title: "Étape 3 sur 3 : trace sans modèle", help: "Écris le caractère de mémoire." }
    ],

    replay: "▶ Revoir l'animation",
    goStep2: "J'ai compris, étape 2 →",
    step2Done: "Bien joué ! Passe à l'étape suivante.",
    goStep3: "Étape 3 →",
    step3Done: "Terminé !",

    knowTitle: "Tu connais ce caractère ?",
    yes: "✅ Oui",
    no: "❌ Non, je recommence",

    endTitle: "Entraînement terminé 🎉",
    endText: (count) => count + (count > 1 ? " caractères appris." : " caractère appris."),
    endRetries: (count) => "Caractères à refaire au moins une fois : " + count + ".",
    again: "Recommencer",
    changeSettings: "Changer les réglages",
    quit: "Quitter",

    size: 250,                      // taille du caractère (pixels)
    leniency: 1.3,                  // tolérance du tracé (1 = strict, 1.5 = souple)
    hintAfterMissesStep2: 1,        // aide après N erreurs (étape 2)
    hintAfterMissesStep3: 3         // aide après N erreurs (étape 3)
};

// =====================================================
// OUTILS COMMUNS
// =====================================================

// Seulement les caractères chinois (on ignore ponctuation, lettres...)
function hanCharacters(text) {
    return Array.from(text || "").filter(char => /\p{Script=Han}/u.test(char));
}

function button(label, className, onClick) {
    const element = el("button", className, label);
    element.type = "button";
    element.addEventListener("click", onClick);
    return element;
}

function hasOption(select, value) {
    return Array.from(select.options).some(option => option.value === value);
}

function findCategory(id) {
    return state.categories.find(category => category.id === id);
}

function shuffle(list) {
    const copy = list.slice();

    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = copy[i];
        copy[i] = copy[j];
        copy[j] = temp;
    }

    return copy;
}

// Les caractères (sans doublon) des mots choisis, avec le mot d'où ils viennent
export function collectCharacters(categories, source) {
    const seen = {};
    const list = [];

    categories.forEach(category => {
        if (source !== "all" && category.id !== source) return;

        category.words.forEach(word => {
            hanCharacters(word.chinese).forEach(char => {
                if (seen[char]) return;
                seen[char] = true;

                list.push({
                    char: char,
                    chinese: word.chinese,
                    pinyin: word.pinyin || "",
                    translation: word.translation || ""
                });
            });
        });
    });

    return list;
}

// Une liste déroulante avec son titre
function field(label, select) {
    const wrapper = el("div", "writing-field");
    wrapper.appendChild(el("label", "", label));
    wrapper.appendChild(select);
    return wrapper;
}

// =====================================================
// ONGLET 1 : ANIMATION
// =====================================================

function buildAnimationMode() {
    const panel = el("div");

    const controls = el("div", "writing-controls");
    const categorySelect = el("select");
    const wordSelect = el("select");
    controls.appendChild(field(ANIMATION.categoryLabel, categorySelect));
    controls.appendChild(field(ANIMATION.wordLabel, wordSelect));
    panel.appendChild(controls);

    const info = el("div", "writing-info");
    info.style.display = "none";
    panel.appendChild(info);

    const board = el("div", "hanzi-board");
    panel.appendChild(board);

    const animateAllBtn = el("button", "add-category-btn writing-all-btn", ANIMATION.animateAllButton);
    animateAllBtn.type = "button";
    animateAllBtn.style.display = "none";
    panel.appendChild(animateAllBtn);

    let writers = [];   // un tracé par caractère affiché

    function fillCategories() {
        const previous = categorySelect.value;

        categorySelect.innerHTML = "";
        categorySelect.appendChild(new Option(ANIMATION.chooseCategory, ""));

        state.categories
            .filter(category => category.words.length > 0)
            .forEach(category => {
                categorySelect.appendChild(new Option(category.icon + " " + category.name, category.id));
            });

        // Garder la sélection si elle existe encore
        categorySelect.value = hasOption(categorySelect, previous) ? previous : "";

        fillWords();
    }

    function fillWords() {
        const previous = wordSelect.value;
        const category = findCategory(categorySelect.value);

        wordSelect.innerHTML = "";
        wordSelect.appendChild(new Option(ANIMATION.chooseWord, ""));

        if (category) {
            category.words.forEach((word, index) => {
                wordSelect.appendChild(new Option(word.chinese + " · " + word.translation, String(index)));
            });
        }

        wordSelect.value = hasOption(wordSelect, previous) ? previous : "";

        showWord();
    }

    function clearBoard() {
        writers.forEach(writer => writer.cancelQuiz());
        writers = [];
        board.innerHTML = "";
        info.style.display = "none";
        animateAllBtn.style.display = "none";
    }

    function showWord() {
        clearBoard();

        const category = findCategory(categorySelect.value);
        const word = category && category.words[wordSelect.value];

        // Pas encore de mot choisi
        if (!word) {
            if (state.categories.every(c => c.words.length === 0)) {
                board.appendChild(el("p", "empty-message", ECRITURE.noWords));
            }
            return;
        }

        if (!window.HanziWriter) {
            board.appendChild(el("p", "empty-message", ECRITURE.loadError));
            return;
        }

        const characters = hanCharacters(word.chinese);

        if (characters.length === 0) {
            board.appendChild(el("p", "empty-message", ANIMATION.noHanzi));
            return;
        }

        info.textContent = word.pinyin + " : " + word.translation;
        info.style.display = "block";

        characters.forEach(char => board.appendChild(buildCharacterCard(char)));

        animateAllBtn.style.display = characters.length > 1 ? "inline-block" : "none";
    }

    // Une carte = un caractère + ses boutons
    function buildCharacterCard(char) {
        const card = el("div", "hanzi-card");
        const box = el("div", "hanzi-box");
        const status = el("p", "hanzi-status", "");

        box.style.width = ANIMATION.size + "px";
        box.style.height = ANIMATION.size + "px";

        const buttons = el("div", "hanzi-buttons");

        const animateBtn = el("button", "secondary-btn", ANIMATION.animateButton);
        animateBtn.type = "button";

        const practiceBtn = el("button", "add-category-btn", ANIMATION.practiceButton);
        practiceBtn.type = "button";

        buttons.appendChild(animateBtn);
        buttons.appendChild(practiceBtn);

        card.appendChild(box);
        card.appendChild(buttons);
        card.appendChild(status);

        const writer = window.HanziWriter.create(box, char, {
            width: ANIMATION.size,
            height: ANIMATION.size,
            padding: 8,
            showOutline: true,
            strokeColor: ECRITURE.strokeColor,
            outlineColor: ECRITURE.outlineColor,
            drawingColor: ECRITURE.drawingColor,
            highlightColor: ECRITURE.highlightColor,
            strokeAnimationSpeed: ECRITURE.animationSpeed,
            delayBetweenStrokes: ECRITURE.delayBetweenStrokes,
            showHintAfterMisses: ANIMATION.showHintAfterMisses,
            onLoadCharDataError: () => {
                box.innerHTML = "";
                status.textContent = ECRITURE.charError;
                buttons.style.display = "none";
            }
        });

        writers.push(writer);

        animateBtn.addEventListener("click", () => {
            status.textContent = "";
            writer.cancelQuiz();
            writer.animateCharacter();
        });

        practiceBtn.addEventListener("click", () => {
            status.textContent = ANIMATION.practiceHint;
            writer.quiz({
                onComplete: () => {
                    status.textContent = ANIMATION.practiceDone;
                }
            });
        });

        return card;
    }

    // Animer tous les caractères du mot, l'un après l'autre
    function animateAll(index = 0) {
        if (index >= writers.length) return;

        writers[index].cancelQuiz();
        writers[index].animateCharacter({
            onComplete: () => animateAll(index + 1)
        });
    }

    categorySelect.addEventListener("change", fillWords);
    wordSelect.addEventListener("change", showWord);
    animateAllBtn.addEventListener("click", () => animateAll());

    // Remplir les listes quand les données sont chargées ou modifiées
    onStateChange(fillCategories);
    fillCategories();

    return { panel: panel };
}

// =====================================================
// ONGLET 2 : TRACÉ LIBRE
// =====================================================

function buildLibreMode() {
    const panel = el("div");

    // Choix du modèle
    const controls = el("div", "writing-controls");
    const categorySelect = el("select");
    const wordSelect = el("select");
    controls.appendChild(field(LIBRE.categoryLabel, categorySelect));
    controls.appendChild(field(LIBRE.wordLabel, wordSelect));
    panel.appendChild(controls);

    const characterRow = el("div");
    characterRow.style.cssText = "display: none; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px;";
    panel.appendChild(characterRow);

    // Feuille de tracé
    const card = el("div", "hanzi-card");
    card.style.cssText = "align-items: stretch; max-width: " + (LIBRE.maxSize + 40) + "px;";

    const canvas = el("canvas");
    canvas.style.cssText =
        "display: block; border: 1px solid #DED5CE; border-radius: 10px; " +
        "background: " + LIBRE.paperColor + "; touch-action: none; margin: 0 auto;";
    card.appendChild(canvas);

    const counter = el("p", "hanzi-status", LIBRE.strokes(0));
    counter.style.cssText = "margin: 0; max-width: none; text-align: center;";
    card.appendChild(counter);

    const buttons = el("div", "hanzi-buttons");
    const undoButton = el("button", "secondary-btn", LIBRE.undo);
    const clearButton = el("button", "secondary-btn", LIBRE.clear);
    const modelButton = el("button", "secondary-btn", LIBRE.modelOn);
    [undoButton, clearButton, modelButton].forEach(item => {
        item.type = "button";
        buttons.appendChild(item);
    });
    card.appendChild(buttons);

    panel.appendChild(card);

    // ---------- DESSIN ----------
    const ctx = canvas.getContext("2d");
    let size = 300;
    let ratio = 1;
    let strokes = [];        // chaque trait = liste de points (entre 0 et 1)
    let currentStroke = null;
    let showModel = true;
    let currentChar = "";

    function resize() {
        const available = Math.max(160, (card.clientWidth || LIBRE.maxSize) - 36);
        size = Math.min(LIBRE.maxSize, available);
        ratio = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.round(size * ratio);
        canvas.height = Math.round(size * ratio);
        canvas.style.width = size + "px";
        canvas.style.height = size + "px";

        redraw();
    }

    function drawGrid() {
        ctx.save();
        ctx.strokeStyle = LIBRE.gridColor;
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 6]);

        ctx.beginPath();
        ctx.moveTo(size / 2, 0);
        ctx.lineTo(size / 2, size);
        ctx.moveTo(0, size / 2);
        ctx.lineTo(size, size / 2);
        ctx.moveTo(0, 0);
        ctx.lineTo(size, size);
        ctx.moveTo(size, 0);
        ctx.lineTo(0, size);
        ctx.stroke();

        ctx.restore();
    }

    function drawModel() {
        ctx.save();
        ctx.fillStyle = LIBRE.modelColor;
        ctx.font = Math.round(size * 0.82) + 'px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(currentChar, size / 2, size / 2 + size * 0.04);
        ctx.restore();
    }

    function drawStroke(points) {
        ctx.strokeStyle = LIBRE.ink;
        ctx.fillStyle = LIBRE.ink;
        ctx.lineWidth = LIBRE.inkWidth;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        if (points.length === 1) {
            ctx.beginPath();
            ctx.arc(points[0].x * size, points[0].y * size, LIBRE.inkWidth / 2, 0, Math.PI * 2);
            ctx.fill();
            return;
        }

        ctx.beginPath();
        ctx.moveTo(points[0].x * size, points[0].y * size);

        // Courbes douces entre les points
        for (let i = 1; i < points.length - 1; i++) {
            const midX = (points[i].x + points[i + 1].x) / 2 * size;
            const midY = (points[i].y + points[i + 1].y) / 2 * size;
            ctx.quadraticCurveTo(points[i].x * size, points[i].y * size, midX, midY);
        }

        const last = points[points.length - 1];
        ctx.lineTo(last.x * size, last.y * size);
        ctx.stroke();
    }

    function redraw() {
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, size, size);

        drawGrid();
        if (showModel && currentChar) drawModel();
        strokes.forEach(drawStroke);

        counter.textContent = LIBRE.strokes(strokes.length);
    }

    // ---------- DOIGT ET SOURIS ----------

    function position(event) {
        const point = event.touches && event.touches.length ? event.touches[0] : event;
        const box = canvas.getBoundingClientRect();

        return {
            x: Math.min(1, Math.max(0, (point.clientX - box.left) / box.width)),
            y: Math.min(1, Math.max(0, (point.clientY - box.top) / box.height))
        };
    }

    function begin(event) {
        event.preventDefault();
        currentStroke = [position(event)];
        strokes.push(currentStroke);
        redraw();
    }

    function move(event) {
        if (!currentStroke) return;
        event.preventDefault();
        currentStroke.push(position(event));
        redraw();
    }

    function end() {
        currentStroke = null;
    }

    // Doigt (passive: false pour que la page ne défile pas pendant le tracé)
    canvas.addEventListener("touchstart", begin, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    canvas.addEventListener("touchend", end);
    canvas.addEventListener("touchcancel", end);

    // Souris (si tu ouvres le site sur un ordinateur)
    canvas.addEventListener("mousedown", begin);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);

    // ---------- BOUTONS ----------

    undoButton.addEventListener("click", () => {
        strokes.pop();
        redraw();
    });

    clearButton.addEventListener("click", () => {
        strokes = [];
        redraw();
    });

    modelButton.addEventListener("click", () => {
        showModel = !showModel;
        modelButton.textContent = showModel ? LIBRE.modelOn : LIBRE.modelOff;
        redraw();
    });

    // ---------- CHOIX DU MOT ET DU CARACTÈRE ----------

    function setCharacter(char) {
        currentChar = char;
        strokes = [];
        currentStroke = null;
        redraw();

        characterRow.querySelectorAll("button").forEach(item => {
            item.className = item.textContent === char ? "add-category-btn" : "secondary-btn";
        });
    }

    function showCharacters() {
        const category = findCategory(categorySelect.value);
        const word = category && category.words[wordSelect.value];
        const characters = word ? hanCharacters(word.chinese) : [];

        characterRow.innerHTML = "";

        if (characters.length === 0) {
            characterRow.style.display = "none";
            setCharacter("");
            return;
        }

        characterRow.style.display = "flex";
        characterRow.appendChild(el("span", "hanzi-status", LIBRE.characterLabel));

        characters.forEach(char => {
            const item = el("button", "secondary-btn", char);
            item.type = "button";
            item.style.cssText = "font-size: 22px; padding: 8px 16px;";
            item.addEventListener("click", () => setCharacter(char));
            characterRow.appendChild(item);
        });

        setCharacter(characters[0]);
    }

    function fillWords() {
        const previous = wordSelect.value;
        const category = findCategory(categorySelect.value);

        wordSelect.innerHTML = "";
        wordSelect.appendChild(new Option(LIBRE.chooseWord, ""));

        if (category) {
            category.words.forEach((word, index) => {
                wordSelect.appendChild(new Option(word.chinese + " · " + word.translation, String(index)));
            });
        }

        wordSelect.value = hasOption(wordSelect, previous) ? previous : "";

        showCharacters();
    }

    function fillCategories() {
        const previous = categorySelect.value;

        categorySelect.innerHTML = "";
        categorySelect.appendChild(new Option(LIBRE.noCategory, ""));

        state.categories
            .filter(category => category.words.length > 0)
            .forEach(category => {
                categorySelect.appendChild(new Option(category.icon + " " + category.name, category.id));
            });

        categorySelect.value = hasOption(categorySelect, previous) ? previous : "";

        fillWords();
    }

    categorySelect.addEventListener("change", fillWords);
    wordSelect.addEventListener("change", showCharacters);

    // Remplir les listes quand les données arrivent ou changent
    onStateChange(fillCategories);
    fillCategories();

    // Adapter la taille à l'écran
    window.addEventListener("resize", resize);
    resize();

    return {
        panel: panel,
        // L'onglet vient de s'afficher : on ajuste la taille de la feuille
        onShow: () => setTimeout(resize, 0)
    };
}

// =====================================================
// ONGLET 3 : TRACÉ GUIDÉ
// =====================================================

function buildGuideMode() {
    const panel = el("div", "note-editor");

    // ---------- ÉTAT ----------
    const settings = { source: "all", count: 10 };
    let session = null;      // { queue, index, known, attempts, retried, retriedCurrent }
    let writer = null;
    let view = "setup";

    function stopWriter() {
        if (writer) {
            try { writer.cancelQuiz(); } catch (error) { /* rien à arrêter */ }
        }
        writer = null;
    }

    function newSession() {
        const characters = collectCharacters(state.categories, settings.source);
        const queue = shuffle(characters).slice(0, settings.count > 0 ? settings.count : characters.length);

        return { characters: characters, queue: queue, index: 0, known: 0, attempts: 1, retried: 0, retriedCurrent: false };
    }

    // ---------- ÉCRAN 1 : RÉGLAGES ----------
    function renderSetup() {
        stopWriter();
        view = "setup";
        panel.innerHTML = "";

        const sourceSelect = el("select");
        sourceSelect.appendChild(new Option(GUIDE.allVocabulary, "all"));

        state.categories
            .filter(category => category.words.length > 0)
            .forEach(category => sourceSelect.appendChild(new Option(category.icon + " " + category.name, category.id)));

        if (!hasOption(sourceSelect, settings.source)) settings.source = "all";
        sourceSelect.value = settings.source;
        sourceSelect.addEventListener("change", () => { settings.source = sourceSelect.value; });

        const countSelect = el("select");
        GUIDE.counts.forEach(count => countSelect.appendChild(new Option(count === 0 ? GUIDE.countAll : String(count), String(count))));
        countSelect.value = String(settings.count);
        countSelect.addEventListener("change", () => { settings.count = parseInt(countSelect.value, 10); });

        const sourceField = field(GUIDE.sourceLabel, sourceSelect);
        const countField = field(GUIDE.countLabel, countSelect);
        sourceField.style.marginBottom = "14px";
        countField.style.marginBottom = "14px";
        panel.appendChild(sourceField);
        panel.appendChild(countField);

        const message = el("p", "hanzi-status", "");
        message.style.cssText = "max-width: none; text-align: left; margin: 0 0 12px;";
        panel.appendChild(message);

        panel.appendChild(button(GUIDE.start, "add-category-btn", () => {
            const next = newSession();

            if (next.characters.length === 0) {
                message.textContent = ECRITURE.noWords;
                return;
            }

            if (!window.HanziWriter) {
                message.textContent = ECRITURE.loadError;
                return;
            }

            session = next;
            showStep(1);
        }));
    }

    // ---------- ÉCRAN 2 : LES 3 ÉTAPES ----------
    function showStep(step) {
        stopWriter();
        view = "step";
        panel.innerHTML = "";

        const entry = session.queue[session.index];
        const total = session.queue.length;

        // En-tête : progression et essai
        const top = el("p", "", GUIDE.progress(session.index + 1, total) + (session.attempts > 1 ? " · " + GUIDE.attempt(session.attempts) : ""));
        top.style.cssText = "margin: 0 0 6px; font-size: 13px; color: #82766F;";
        panel.appendChild(top);

        const title = el("h2", "", GUIDE.steps[step - 1].title);
        title.style.cssText = "margin: 0 0 4px; font-size: 20px; color: var(--dark-red);";
        panel.appendChild(title);

        const help = el("p", "", GUIDE.steps[step - 1].help);
        help.style.cssText = "margin: 0 0 14px; font-size: 14px; color: #82766F;";
        panel.appendChild(help);

        // Le mot d'où vient le caractère
        const wordLine = el("p", "", entry.chinese + (entry.pinyin ? " · " + entry.pinyin : "") + (entry.translation ? " · " + entry.translation : ""));
        wordLine.style.cssText = "margin: 0 0 14px; font-size: 16px; font-weight: 600; color: #453B37; text-align: center;";
        panel.appendChild(wordLine);

        // Zone du caractère
        const card = el("div", "hanzi-card");
        card.style.cssText = "border: none; padding: 0; align-items: center;";
        const box = el("div", "hanzi-box");
        box.style.width = GUIDE.size + "px";
        box.style.height = GUIDE.size + "px";
        card.appendChild(box);
        panel.appendChild(card);

        const status = el("p", "hanzi-status", "");
        status.style.cssText = "max-width: none; text-align: center; margin: 12px 0 0; min-height: 18px;";
        panel.appendChild(status);

        const actions = el("div");
        actions.style.cssText = "display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-top: 14px;";
        panel.appendChild(actions);

        const footer = el("div");
        footer.style.cssText = "display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-top: 20px;";
        footer.appendChild(button(GUIDE.skipChar, "secondary-btn", () => nextCharacter(false)));
        footer.appendChild(button(GUIDE.quit, "secondary-btn", renderSetup));
        panel.appendChild(footer);

        // Le tracé (Hanzi Writer)
        writer = window.HanziWriter.create(box, entry.char, {
            width: GUIDE.size,
            height: GUIDE.size,
            padding: 8,
            showOutline: step !== 3,
            strokeColor: ECRITURE.strokeColor,
            outlineColor: ECRITURE.outlineColor,
            drawingColor: ECRITURE.drawingColor,
            highlightColor: ECRITURE.highlightColor,
            strokeAnimationSpeed: ECRITURE.animationSpeed,
            delayBetweenStrokes: ECRITURE.delayBetweenStrokes,
            leniency: GUIDE.leniency,
            onLoadCharDataError: () => {
                box.innerHTML = "";
                status.textContent = ECRITURE.charError;
                actions.innerHTML = "";
            }
        });

        if (step === 1) {
            // Étape 1 : animation
            const play = () => writer.animateCharacter();
            play();

            actions.appendChild(button(GUIDE.replay, "secondary-btn", play));
            actions.appendChild(button(GUIDE.goStep2, "add-category-btn", () => showStep(2)));
        } else if (step === 2) {
            // Étape 2 : tracé par-dessus le modèle
            writer.quiz({
                showHintAfterMisses: GUIDE.hintAfterMissesStep2,
                leniency: GUIDE.leniency,
                onComplete: () => {
                    status.textContent = GUIDE.step2Done;
                    actions.innerHTML = "";
                    actions.appendChild(button(GUIDE.goStep3, "add-category-btn", () => showStep(3)));
                }
            });
        } else {
            // Étape 3 : tracé sans modèle, puis « tu le connais ? »
            writer.quiz({
                showHintAfterMisses: GUIDE.hintAfterMissesStep3,
                leniency: GUIDE.leniency,
                onComplete: () => {
                    status.textContent = GUIDE.step3Done;
                    askKnow();
                }
            });
        }
    }

    // ---------- « TU LE CONNAIS ? » ----------
    function askKnow() {
        view = "know";

        const entry = session.queue[session.index];

        panel.innerHTML = "";

        const title = el("h2", "", GUIDE.knowTitle);
        title.style.cssText = "margin: 0 0 14px; font-size: 22px; color: var(--dark-red); text-align: center;";
        panel.appendChild(title);

        const big = el("p", "", entry.char);
        big.style.cssText = "margin: 0; font-size: 90px; font-weight: 600; color: var(--dark-red); text-align: center;";
        panel.appendChild(big);

        const info = el("p", "", (entry.pinyin ? entry.pinyin + " · " : "") + entry.translation);
        info.style.cssText = "margin: 0 0 22px; font-size: 16px; color: #453B37; text-align: center;";
        panel.appendChild(info);

        const actions = el("div");
        actions.style.cssText = "display: flex; gap: 10px; flex-wrap: wrap; justify-content: center;";
        actions.appendChild(button(GUIDE.no, "secondary-btn", () => {
            // On refait tout depuis l'étape 1 pour ce caractère
            if (!session.retriedCurrent) {
                session.retriedCurrent = true;
                session.retried++;
            }
            session.attempts++;
            showStep(1);
        }));
        actions.appendChild(button(GUIDE.yes, "add-category-btn", () => nextCharacter(true)));
        panel.appendChild(actions);
    }

    function nextCharacter(known) {
        if (known) session.known++;

        session.index++;
        session.attempts = 1;
        session.retriedCurrent = false;

        if (session.index >= session.queue.length) renderEnd();
        else showStep(1);
    }

    // ---------- ÉCRAN 3 : FIN ----------
    function renderEnd() {
        stopWriter();
        view = "end";
        panel.innerHTML = "";

        const title = el("h2", "", GUIDE.endTitle);
        title.style.cssText = "margin: 0 0 12px; font-size: 24px; color: var(--dark-red);";
        panel.appendChild(title);

        const text = el("p", "", GUIDE.endText(session.known));
        text.style.cssText = "margin: 0 0 6px; font-size: 20px; font-weight: 600; color: var(--primary-red);";
        panel.appendChild(text);

        if (session.retried > 0) {
            const retries = el("p", "", GUIDE.endRetries(session.retried));
            retries.style.cssText = "margin: 0 0 18px; font-size: 14px; color: #82766F;";
            panel.appendChild(retries);
        }

        const actions = el("div");
        actions.style.cssText = "display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px;";
        actions.appendChild(button(GUIDE.again, "add-category-btn", () => {
            const next = newSession();

            if (next.queue.length === 0) {
                renderSetup();
                return;
            }

            session = next;
            showStep(1);
        }));
        actions.appendChild(button(GUIDE.changeSettings, "secondary-btn", renderSetup));
        panel.appendChild(actions);
    }

    renderSetup();

    // Si le vocabulaire change pendant les réglages, on met la liste à jour
    onStateChange(() => {
        if (view === "setup") renderSetup();
    });

    return { panel: panel };
}

// =====================================================
// INITIALISATION : LA PAGE ET SES ONGLETS
// =====================================================

export function initEcriture() {
    try {
        const page = document.getElementById(ECRITURE.pageId);
        if (!page) return;

        page.innerHTML = `
            <header class="page-header">
                <div class="header-text">
                    <h1></h1>
                    <p class="header-description"></p>
                </div>
            </header>
        `;

        page.querySelector("h1").textContent = ECRITURE.title;
        const description = page.querySelector(".header-description");

        // Les onglets
        const tabs = el("div");
        tabs.style.cssText = "display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 20px;";
        page.appendChild(tabs);

        const builders = {
            animation: buildAnimationMode,
            libre: buildLibreMode,
            guide: buildGuideMode
        };

        const modes = {};

        ECRITURE.modes.forEach(mode => {
            let built;

            // Si un onglet a un problème, les autres continuent de fonctionner
            try {
                built = builders[mode.id]();
            } catch (error) {
                console.error("Écriture (" + mode.id + ") :", error);
                built = { panel: el("p", "empty-message", ECRITURE.modeError) };
            }

            built.panel.style.display = "none";
            page.appendChild(built.panel);

            const tab = button(mode.label, "secondary-btn", () => showMode(mode.id));
            tabs.appendChild(tab);

            modes[mode.id] = { panel: built.panel, onShow: built.onShow, tab: tab, description: mode.description };
        });

        function showMode(id) {
            Object.keys(modes).forEach(key => {
                const active = key === id;
                modes[key].panel.style.display = active ? "block" : "none";
                modes[key].tab.className = active ? "add-category-btn" : "secondary-btn";
            });

            description.textContent = modes[id].description;

            if (modes[id].onShow) modes[id].onShow();
        }

        showMode(ECRITURE.modes[0].id);

    } catch (error) {
        // Cette page ne doit jamais empêcher le reste du site de démarrer
        console.error("Écriture :", error);
    }
}
