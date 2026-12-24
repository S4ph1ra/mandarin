// =====================================================
// CARACTERES.JS : LES CARACTÈRES DE TON VOCABULAIRE, VUS AUTREMENT
// =====================================================
// Fichier autonome : il crée tout seul son lien dans le menu et sa page.
// La page a deux vues :
//   1. Caractères communs : les caractères qui reviennent dans plusieurs de tes
//      mots (子 dans 孩子, 椅子, 桌子...), avec leur prononciation et tous les mots
//   2. Même prononciation : les caractères qui se prononcent pareil mais
//      s'écrivent différemment (是, 事, 市 : shì), avec ou sans le ton
// Sur chaque caractère qui n'est pas encore un mot à part, le bouton
// « + Ajouter ce caractère » ouvre le formulaire d'ajout, déjà rempli.
// Sur chaque caractère qui est un mot à part, le bouton ✎ change son sens.
// Rien à saisir pour le reste : tout est calculé à partir de ton vocabulaire.
// Les réglages et les textes sont juste en dessous.

import { writeBatch } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

import { db, userDoc, sendWrite } from "./firebase.js";
import { state, notifyChange, onStateChange } from "./state.js";
import { showPage } from "./navigation.js";
import { el, openModal, closeModal, closeOnOutsideClick } from "./ui.js";
import { CATEGORIES_COLLECTION, TEXTS } from "./config.js";

// ---------- RÉGLAGES ET TEXTES (modifie ici) ----------
const CARACTERES = {
    pageName: "caracteres",
    menuIcon: "子",
    menuLabel: "Caractères",
    menuAfter: "vocabulaire",        // le lien est placé après cette page du menu

    title: "Caractères",

    views: [
        {
            id: "common",
            label: "Caractères communs",
            description: "Les caractères que tu retrouves dans plusieurs de tes mots. Touche-en un pour voir tous les mots où il apparaît."
        },
        {
            id: "homophones",
            label: "Même prononciation",
            description: "Les caractères qui se prononcent pareil mais s'écrivent différemment (是, 事, 市 : shì). Touche une prononciation pour les voir."
        }
    ],

    // ----- Vue « Caractères communs » -----
    minWordsLabel: "Présent dans au moins",
    minWordsOptions: [
        { value: 2, label: "2 mots" },
        { value: 3, label: "3 mots" },
        { value: 4, label: "4 mots" },
        { value: 5, label: "5 mots" },
        { value: 1, label: "1 mot (tous les caractères)" }
    ],
    commonSortOptions: [
        { value: "count", label: "Nombre de mots (le plus d'abord)" },
        { value: "pinyin", label: "Prononciation (A → Z)" }
    ],

    // ----- Vue « Même prononciation » -----
    minCharsLabel: "Au moins",
    minCharsOptions: [
        { value: 2, label: "2 caractères" },
        { value: 3, label: "3 caractères" },
        { value: 4, label: "4 caractères" }
    ],
    tonesLabel: "Le ton",
    tonesOptions: [
        { value: "with", label: "Compter (shì ≠ shí)" },
        { value: "without", label: "Ignorer (shi)" }
    ],
    homophoneSortOptions: [
        { value: "count", label: "Nombre de caractères (le plus d'abord)" },
        { value: "alpha", label: "Prononciation (A → Z)" }
    ],

    sortLabel: "Trier par",
    searchLabel: "Rechercher",
    searchPlaceholder: "Caractère, pinyin, mot ou traduction...",

    wordCount: (n) => n + (n > 1 ? " mots" : " mot"),
    charCount: (n) => n + (n > 1 ? " caractères" : " caractère"),
    summaryCommon: (shown, min, total) => shown + " caractère" + (shown > 1 ? "s" : "") + " dans au moins " + min + (min > 1 ? " mots" : " mot") + " (sur " + total + " différents)",
    summaryHomophones: (shown, min) => shown + " prononciation" + (shown > 1 ? "s" : "") + " partagée" + (shown > 1 ? "s" : "") + " par au moins " + min + " caractères",
    meaningLabel: "Seul : ",
    noReading: "prononciation inconnue",
    noVocabulary: "Ton vocabulaire est vide. Ajoute d'abord des mots dans la page Vocabulaire.",
    nothingFound: "Rien à afficher. Essaie un réglage plus large ou une autre recherche.",
    noReadings: "Aucune prononciation n'a pu être déduite de ton pinyin (il faut autant de syllabes que de caractères dans chaque mot).",

    // ----- Ajouter un caractère -----
    addButton: "+ Ajouter ce caractère",
    addTitle: (char) => "Ajouter " + char + " à quelle catégorie ?",
    addHelp: "Le formulaire s'ouvre avec le caractère et son pinyin déjà remplis : il ne reste que la traduction.",
    addSuggested: "suggérée",
    addCancel: "Annuler",
    noCategory: "Tu n'as pas encore de catégorie : crée-en une dans la page Vocabulaire, puis reviens.",

    // ----- Modifier le sens d'un caractère -----
    editTitleAttr: "Modifier le sens",
    editTitle: (char) => "Sens de " + char,
    editHelp: (char) => "C'est la traduction du mot " + char + " dans ton vocabulaire : elle sera modifiée partout où ce mot apparaît.",
    editPlaceholder: "Sens en français",
    editSave: "Enregistrer",
    editCancel: "Annuler",
    editEmpty: "Écris le sens du caractère.",
    editNotFound: "Impossible de retrouver ce mot dans ton vocabulaire. Recharge la page et réessaie.",
    editMaxLength: 120,

    storageKey: "mandarin-caracteres",   // mémorise ton dernier réglage

    // Couleurs des tons (comme dans tons-couleur.js)
    toneColors: { 1: "#C0392B", 2: "#D68910", 3: "#1E8449", 4: "#2563A8", 0: "#7F8C8D" }
};

// ---------- LA PRONONCIATION : DÉCOUPAGE DU PINYIN EN SYLLABES ----------

const VOWELS = "aeiouvüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ";
const CONSONANTS = "bcdfghjklmnpqrstwxyz";

// Une syllabe = consonnes + voyelles (+ n / ng / r s'ils ne sont pas suivis d'une voyelle)
const SYLLABLE = "[" + CONSONANTS + "]*[" + VOWELS + "]+(?:ng|n|r)?(?![" + VOWELS + "])";

const TONE_MARKS = {
    1: "āēīōūǖ",
    2: "áéíóúǘ",
    3: "ǎěǐǒǔǚ",
    4: "àèìòùǜ"
};

// "Xuéshēng" -> ["xué", "shēng"]
export function pinyinSyllables(pinyin) {
    const text = String(pinyin || "").normalize("NFC").toLowerCase();
    return text.match(new RegExp(SYLLABLE, "giu")) || [];
}

// 1 à 4 (ton marqué) ou 0 (ton neutre)
function toneOf(syllable) {
    for (const tone of [1, 2, 3, 4]) {
        if (Array.from(TONE_MARKS[tone]).some(mark => syllable.indexOf(mark) !== -1)) return tone;
    }

    return 0;
}

// Enlève le ton d'une syllabe : "shì" -> "shi" (le ü est gardé : "lǜ" -> "lü")
export function stripTone(syllable) {
    return String(syllable || "")
        .normalize("NFD")
        .replace(/[\u0300\u0301\u0304\u030C]/g, "")
        .normalize("NFC")
        .toLowerCase();
}

function isHan(char) {
    return /\p{Script=Han}/u.test(char);
}

// ---------- LE CALCUL (sans écran) ----------

// Pour chaque caractère : les mots où il apparaît et ses prononciations.
// Retourne une liste de { char, words, readings: [{ syllable, count }], meaning, alone }
export function buildIndex(categories) {
    const seen = new Set();          // un même mot rangé dans deux catégories n'est compté qu'une fois
    const map = new Map();           // caractère -> { words, readings }
    const alone = new Map();         // caractère -> sa traduction, quand il existe seul dans le vocabulaire

    categories.forEach(category => {
        (category.words || []).forEach(word => {
            const chinese = String(word.chinese || "").trim();
            if (!chinese) return;

            const key = chinese + "|" + String(word.translation || "").trim().toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);

            const chars = Array.from(chinese).filter(isHan);
            if (chars.length === 0) return;

            // Le pinyin n'est associé aux caractères que s'il y a autant de syllabes que de caractères
            const syllables = pinyinSyllables(word.pinyin);
            const aligned = syllables.length === chars.length;

            if (chars.length === 1 && Array.from(chinese).length === 1) {
                alone.set(chars[0], String(word.translation || "").trim());
            }

            const done = new Set();

            chars.forEach((char, position) => {
                if (done.has(char)) return;       // 爸爸 compte une fois pour 爸
                done.add(char);

                if (!map.has(char)) map.set(char, { words: [], readings: new Map() });
                const entry = map.get(char);

                entry.words.push({
                    chinese: chinese,
                    pinyin: String(word.pinyin || "").trim(),
                    translation: String(word.translation || "").trim(),
                    category: category.icon ? category.icon + " " + category.name : category.name,
                    categoryId: category.id
                });

                if (aligned) {
                    const syllable = syllables[position];
                    entry.readings.set(syllable, (entry.readings.get(syllable) || 0) + 1);
                }
            });
        });
    });

    return Array.from(map.entries()).map(([char, entry]) => ({
        char: char,
        words: entry.words.sort((a, b) => a.chinese.length - b.chinese.length || a.chinese.localeCompare(b.chinese)),
        readings: Array.from(entry.readings.entries())
            .map(([syllable, count]) => ({ syllable: syllable, count: count }))
            .sort((a, b) => b.count - a.count || a.syllable.localeCompare(b.syllable)),
        meaning: alone.get(char) || "",
        alone: alone.has(char)
    }));
}

// Les caractères qui se prononcent pareil. ignoreTone = true : « shi » regroupe shì, shí, shǐ...
// Retourne une liste de { key, chars: [{ item, count, readings }] } (un groupe = une prononciation)
export function buildHomophones(index, ignoreTone) {
    const groups = new Map();

    index.forEach(item => {
        item.readings.forEach(reading => {
            const key = ignoreTone ? stripTone(reading.syllable) : reading.syllable;

            if (!groups.has(key)) groups.set(key, { key: key, chars: new Map() });
            const group = groups.get(key);

            if (!group.chars.has(item.char)) group.chars.set(item.char, { item: item, count: 0, readings: [] });
            const entry = group.chars.get(item.char);

            entry.count += reading.count;
            if (entry.readings.indexOf(reading.syllable) === -1) entry.readings.push(reading.syllable);
        });
    });

    return Array.from(groups.values()).map(group => ({
        key: group.key,
        chars: Array.from(group.chars.values()).sort((a, b) => b.count - a.count || a.item.char.localeCompare(b.item.char))
    }));
}

// La prononciation à proposer quand on ajoute un caractère :
// la lecture avec un ton si elle existe (子 -> zǐ plutôt que zi), sinon la plus fréquente
export function suggestedReading(item) {
    const toned = item.readings.filter(reading => toneOf(reading.syllable) !== 0)[0];
    const chosen = toned || item.readings[0];
    return chosen ? chosen.syllable : "";
}

// Enlève les accents et les majuscules : "nǐ" -> "ni"
function normalize(text) {
    return String(text || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

function wordMatches(word, query) {
    return normalize(word.chinese).indexOf(query) !== -1 ||
        normalize(word.pinyin).indexOf(query) !== -1 ||
        normalize(word.translation).indexOf(query) !== -1;
}

// Le caractère répond-il à la recherche ?
// strict = true : on regarde seulement le caractère et sa prononciation (pas ses mots)
export function matches(item, query, strict) {
    if (!query) return true;

    if (item.char.indexOf(query) !== -1) return true;
    if (item.readings.some(reading => normalize(reading.syllable).indexOf(query) !== -1)) return true;

    if (strict) return false;

    return item.words.some(word => wordMatches(word, query));
}

// Le groupe de prononciation répond-il à la recherche ?
export function groupMatches(group, query, strict) {
    if (!query) return true;

    if (normalize(group.key).indexOf(query) !== -1) return true;
    if (group.chars.some(entry => entry.item.char.indexOf(query) !== -1)) return true;

    if (strict) return false;

    return group.chars.some(entry => entry.item.words.some(word => wordMatches(word, query)));
}

// ---------- RÉGLAGES MÉMORISÉS ----------

function defaultSettings() {
    return { view: "common", minWords: 2, minChars: 2, commonSort: "count", homophoneSort: "count", tones: "with" };
}

function loadSettings() {
    const defaults = defaultSettings();

    try {
        const saved = JSON.parse(localStorage.getItem(CARACTERES.storageKey)) || {};
        const has = (options, value) => options.some(option => option.value === value);

        return {
            view: CARACTERES.views.some(view => view.id === saved.view) ? saved.view : defaults.view,
            minWords: has(CARACTERES.minWordsOptions, Number(saved.minWords)) ? Number(saved.minWords) : defaults.minWords,
            minChars: has(CARACTERES.minCharsOptions, Number(saved.minChars)) ? Number(saved.minChars) : defaults.minChars,
            commonSort: has(CARACTERES.commonSortOptions, saved.commonSort) ? saved.commonSort : defaults.commonSort,
            homophoneSort: has(CARACTERES.homophoneSortOptions, saved.homophoneSort) ? saved.homophoneSort : defaults.homophoneSort,
            tones: has(CARACTERES.tonesOptions, saved.tones) ? saved.tones : defaults.tones
        };
    } catch (error) {
        return defaults;
    }
}

function saveSettings(settings) {
    try {
        localStorage.setItem(CARACTERES.storageKey, JSON.stringify(settings));
    } catch (error) {
        // pas grave : le réglage ne sera pas mémorisé
    }
}

// ---------- OUTILS D'AFFICHAGE ----------

function field(label, control) {
    const wrapper = el("div", "writing-field");
    wrapper.appendChild(el("label", "", label));
    wrapper.appendChild(control);
    return wrapper;
}

function makeSelect(options, value) {
    const select = el("select");
    options.forEach(option => select.appendChild(new Option(option.label, String(option.value))));
    select.value = String(value);
    return select;
}

function button(text, className, onClick) {
    const item = el("button", className, text);
    item.type = "button";
    item.addEventListener("click", onClick);
    return item;
}

// Un pinyin coloré selon le ton de chaque syllabe
function coloredPinyin(pinyin) {
    const wrapper = el("span");
    const syllables = pinyinSyllables(pinyin);
    let rest = String(pinyin || "").normalize("NFC");

    // On garde les espaces et la ponctuation d'origine entre les syllabes
    syllables.forEach(syllable => {
        const index = rest.toLowerCase().indexOf(syllable);
        if (index === -1) return;

        if (index > 0) wrapper.appendChild(document.createTextNode(rest.slice(0, index)));

        const part = el("span", "", rest.slice(index, index + syllable.length));
        part.style.color = CARACTERES.toneColors[toneOf(syllable)];
        wrapper.appendChild(part);

        rest = rest.slice(index + syllable.length);
    });

    if (rest) wrapper.appendChild(document.createTextNode(rest));

    return wrapper;
}

const CARD_STYLE = "background: #FFFFFF; border: 1px solid #EEE7E0; border-radius: 14px; padding: 16px; cursor: pointer;";

// ---------- AJOUTER UN CARACTÈRE AU VOCABULAIRE ----------

// Ouvre le formulaire « Ajouter un mot » dans la catégorie choisie, avec le caractère et son pinyin
function openAddForm(item, category) {
    showPage("vocabulaire");

    // Revenir à la liste des catégories, puis ouvrir celle qu'on a choisie
    const back = document.getElementById("back-to-categories");
    if (back) back.click();

    const cards = document.querySelectorAll("#categories-container .category-card");
    const card = cards[state.categories.indexOf(category)];
    const addButton = document.getElementById("add-word-btn");
    if (!card || !addButton) return;

    card.click();
    addButton.click();

    const chinese = document.getElementById("word-chinese");
    const pinyin = document.getElementById("word-pinyin");
    const translation = document.getElementById("word-translation");
    if (!chinese || !pinyin || !translation) return;

    chinese.value = item.char;
    chinese.dispatchEvent(new Event("input", { bubbles: true }));

    pinyin.value = suggestedReading(item);
    pinyin.dispatchEvent(new Event("input", { bubbles: true }));

    translation.focus();
}

// La fenêtre « à quelle catégorie ? »
function chooseCategory(item) {
    if (state.categories.length === 0) {
        alert(CARACTERES.noCategory);
        return;
    }

    // On suggère la catégorie du premier mot qui contient ce caractère
    const firstWord = item.words[0];
    const suggested = state.categories.filter(category => firstWord && category.id === firstWord.categoryId)[0];
    const ordered = suggested ? [suggested].concat(state.categories.filter(category => category !== suggested)) : state.categories;

    const overlay = el("div", "modal-overlay");
    const box = el("div", "modal-box");
    box.style.cssText = "max-height: 90vh; overflow-y: auto;";

    function close() {
        closeModal(overlay);
        overlay.remove();
    }

    const top = el("div", "modal-header");
    top.appendChild(el("h2", "", CARACTERES.addTitle(item.char)));
    top.appendChild(button("✕", "modal-close", close));
    box.appendChild(top);

    box.appendChild(el("p", "modal-description", CARACTERES.addHelp));

    ordered.forEach(category => {
        const choice = button("", "secondary-btn", () => {
            close();
            openAddForm(item, category);
        });

        choice.style.cssText = "display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; margin-bottom: 8px; text-align: left; font-size: 16px; padding: 14px 16px;";
        choice.appendChild(el("span", "", (category.icon ? category.icon + "  " : "") + category.name));

        if (category === suggested) {
            const tag = el("span", "", CARACTERES.addSuggested);
            tag.style.cssText = "font-size: 12px; color: #82766F;";
            choice.appendChild(tag);
        }

        box.appendChild(choice);
    });

    const cancel = button(CARACTERES.addCancel, "secondary-btn", close);
    cancel.style.cssText = "width: 100%; margin-top: 6px;";
    box.appendChild(cancel);

    overlay.appendChild(box);
    document.body.appendChild(overlay);
    closeOnOutsideClick(overlay, close);
    openModal(overlay);
}

// ---------- MODIFIER LE SENS D'UN CARACTÈRE ----------

// Change la traduction du mot à part (partout où il apparaît avec ce même sens). Retourne false s'il est introuvable.
function applyMeaning(item, newMeaning) {
    const affected = [];

    state.categories.forEach(category => {
        let changed = false;

        category.words.forEach(word => {
            if (String(word.chinese || "").trim() === item.char && String(word.translation || "").trim() === item.meaning) {
                word.translation = newMeaning;
                changed = true;
            }
        });

        if (changed) affected.push(category);
    });

    if (affected.length === 0) return false;

    // Toutes les catégories touchées sont enregistrées en une seule opération
    const batch = writeBatch(db);
    affected.forEach(category => batch.update(userDoc(CATEGORIES_COLLECTION, category.id), { words: category.words }));
    sendWrite(batch.commit(), TEXTS.saveError);

    notifyChange();
    return true;
}

// La fenêtre « Sens de 子 »
function editMeaning(item) {
    const overlay = el("div", "modal-overlay");
    const box = el("div", "modal-box");

    function close() {
        closeModal(overlay);
        overlay.remove();
    }

    const top = el("div", "modal-header");
    top.appendChild(el("h2", "", CARACTERES.editTitle(item.char)));
    top.appendChild(button("✕", "modal-close", close));
    box.appendChild(top);

    box.appendChild(el("p", "modal-description", CARACTERES.editHelp(item.char)));

    const input = el("input", "note-title-input");
    input.type = "text";
    input.value = item.meaning;
    input.placeholder = CARACTERES.editPlaceholder;
    input.maxLength = CARACTERES.editMaxLength;
    input.style.cssText = "margin: 14px 0 6px; padding: 12px; font-size: 16px; font-weight: 400; box-sizing: border-box;";
    box.appendChild(input);

    function save() {
        const value = input.value.trim();

        if (!value) {
            alert(CARACTERES.editEmpty);
            input.focus();
            return;
        }

        if (value !== item.meaning && !applyMeaning(item, value)) alert(CARACTERES.editNotFound);

        close();
    }

    input.addEventListener("keydown", event => {
        if (event.key === "Enter") save();
    });

    const actions = el("div", "modal-actions");
    actions.appendChild(button(CARACTERES.editCancel, "secondary-btn", close));
    actions.appendChild(button(CARACTERES.editSave, "add-category-btn", save));
    box.appendChild(actions);

    overlay.appendChild(box);
    document.body.appendChild(overlay);
    closeOnOutsideClick(overlay, close);
    openModal(overlay);

    input.focus();
    input.select();
}

// Le petit bouton ✎
function editMeaningButton(item) {
    const edit = button("✎", "row-btn", event => {
        event.stopPropagation();      // ne déplie pas la carte
        editMeaning(item);
    });

    edit.title = CARACTERES.editTitleAttr;
    edit.setAttribute("aria-label", CARACTERES.editTitleAttr);
    edit.style.marginLeft = "6px";
    return edit;
}

// « Seul : Fils ✎ »
function meaningLine(item) {
    const line = el("div");
    line.style.cssText = "display: flex; align-items: center; margin-top: 8px; font-size: 13px; color: #453B37;";
    line.appendChild(el("span", "", CARACTERES.meaningLabel + item.meaning));
    line.appendChild(editMeaningButton(item));
    return line;
}

// Le bouton « + Ajouter ce caractère » (seulement si le caractère n'est pas déjà un mot à part)
function addCharacterButton(item) {
    const add = button(CARACTERES.addButton, "secondary-btn", event => {
        event.stopPropagation();      // ne déplie pas la carte
        chooseCategory(item);
    });

    add.style.cssText = "margin-top: 10px; padding: 8px 12px; font-size: 13px;";
    return add;
}

// ---------- L'ÉCRAN ----------

function buildPage() {
    const nav = document.querySelector(".sidebar-nav");
    const app = document.getElementById("app");
    if (!nav || !app) return;

    // ----- Lien dans le menu -----
    const link = document.createElement("a");
    link.href = "#";
    link.className = "nav-item";
    link.dataset.page = CARACTERES.pageName;
    link.appendChild(el("span", "nav-icon", CARACTERES.menuIcon));
    link.appendChild(el("span", "", CARACTERES.menuLabel));

    const after = nav.querySelector('[data-page="' + CARACTERES.menuAfter + '"]');
    if (after) after.after(link); else nav.appendChild(link);

    link.addEventListener("click", event => {
        event.preventDefault();
        showPage(CARACTERES.pageName);
    });

    // ----- Page -----
    const page = el("section", "page");
    page.id = "page-" + CARACTERES.pageName;

    const header = el("header", "page-header");
    const headerText = el("div", "header-text");
    headerText.appendChild(el("h1", "", CARACTERES.title));
    const description = el("p", "header-description", "");
    headerText.appendChild(description);
    header.appendChild(headerText);
    page.appendChild(header);

    const settings = loadSettings();

    // Les deux vues
    const tabs = el("div");
    tabs.style.cssText = "display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 20px;";
    const tabButtons = {};

    CARACTERES.views.forEach(view => {
        tabButtons[view.id] = button(view.label, "secondary-btn", () => {
            settings.view = view.id;
            saveSettings(settings);
            refreshControls();
            render();
        });
        tabs.appendChild(tabButtons[view.id]);
    });

    page.appendChild(tabs);

    // Les réglages (ils changent selon la vue)
    const minSelect = el("select");
    const sortSelect = el("select");
    const tonesSelect = makeSelect(CARACTERES.tonesOptions, settings.tones);

    const minField = field("", minSelect);
    const sortField = field(CARACTERES.sortLabel, sortSelect);
    const tonesField = field(CARACTERES.tonesLabel, tonesSelect);

    const controls = el("div", "writing-controls");
    controls.appendChild(minField);
    controls.appendChild(tonesField);
    controls.appendChild(sortField);
    page.appendChild(controls);

    const searchInput = el("input", "note-title-input");
    searchInput.type = "text";
    searchInput.placeholder = CARACTERES.searchPlaceholder;
    searchInput.autocomplete = "off";
    searchInput.style.cssText = "margin: 0; padding: 12px; font-size: 15px; font-weight: 400;";

    const searchField = field(CARACTERES.searchLabel, searchInput);
    searchField.style.marginBottom = "14px";
    page.appendChild(searchField);

    const summary = el("p", "", "");
    summary.style.cssText = "margin: 0 0 14px; font-size: 13px; color: #82766F;";
    page.appendChild(summary);

    const grid = el("div");
    grid.style.cssText = "display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 14px;";
    page.appendChild(grid);

    app.appendChild(page);

    // Remplit les réglages selon la vue affichée
    function refreshControls() {
        const isCommon = settings.view === "common";

        CARACTERES.views.forEach(view => {
            tabButtons[view.id].className = view.id === settings.view ? "add-category-btn" : "secondary-btn";
        });

        description.textContent = CARACTERES.views.filter(view => view.id === settings.view)[0].description;

        minSelect.innerHTML = "";
        (isCommon ? CARACTERES.minWordsOptions : CARACTERES.minCharsOptions).forEach(option => {
            minSelect.appendChild(new Option(option.label, String(option.value)));
        });
        minSelect.value = String(isCommon ? settings.minWords : settings.minChars);
        minField.firstChild.textContent = isCommon ? CARACTERES.minWordsLabel : CARACTERES.minCharsLabel;

        sortSelect.innerHTML = "";
        (isCommon ? CARACTERES.commonSortOptions : CARACTERES.homophoneSortOptions).forEach(option => {
            sortSelect.appendChild(new Option(option.label, option.value));
        });
        sortSelect.value = isCommon ? settings.commonSort : settings.homophoneSort;

        tonesField.style.display = isCommon ? "none" : "";
    }

    const openedChars = new Set();       // caractères dépliés (vue « communs »)
    const openedGroups = new Set();      // prononciations dépliées (vue « même prononciation »)

    function showMessage(text) {
        grid.innerHTML = "";

        const message = el("p", "empty-message", text);
        message.style.gridColumn = "1 / -1";
        grid.appendChild(message);
    }

    // ----- Vue 1 : caractères communs -----

    function renderCommonCard(item) {
        const isOpen = openedChars.has(item.char);

        const card = el("div");
        card.style.cssText = CARD_STYLE + (isOpen ? " grid-column: 1 / -1;" : "");
        card.setAttribute("role", "button");
        card.setAttribute("aria-expanded", isOpen ? "true" : "false");

        const top = el("div");
        top.style.cssText = "display: flex; align-items: center; gap: 14px;";

        const big = el("span", "", item.char);
        big.style.cssText = "font-size: 44px; font-weight: 600; line-height: 1; color: var(--dark-red);";
        top.appendChild(big);

        const info = el("div");
        info.style.cssText = "flex: 1; min-width: 0;";

        // Prononciations (la plus fréquente d'abord)
        const readings = el("div");
        readings.style.cssText = "display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 16px; font-weight: 600;";

        if (item.readings.length === 0) {
            const unknown = el("span", "", CARACTERES.noReading);
            unknown.style.cssText = "font-size: 12px; font-weight: 400; color: #82766F;";
            readings.appendChild(unknown);
        }

        item.readings.forEach(reading => {
            const chip = el("span", "", reading.syllable);
            chip.style.color = CARACTERES.toneColors[toneOf(reading.syllable)];
            readings.appendChild(chip);
        });

        info.appendChild(readings);

        const count = el("div", "", CARACTERES.wordCount(item.words.length));
        count.style.cssText = "margin-top: 4px; font-size: 13px; color: #82766F;";
        info.appendChild(count);

        top.appendChild(info);
        card.appendChild(top);

        // Le sens du caractère, s'il est aussi dans ton vocabulaire comme mot à part
        if (item.alone) {
            card.appendChild(meaningLine(item));
        } else {
            card.appendChild(addCharacterButton(item));
        }

        // La liste des mots (quand on touche la carte)
        if (isOpen) {
            const list = el("div");
            list.style.cssText = "display: grid; gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid #EEE7E0;";

            item.words.forEach(word => {
                const row = el("div");
                row.style.cssText = "display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 14px;";

                // Le mot, avec le caractère mis en valeur
                const chinese = el("span");
                chinese.style.cssText = "min-width: 90px; font-size: 22px; font-weight: 600; color: #453B37;";
                Array.from(word.chinese).forEach(char => {
                    const part = el("span", "", char);
                    if (char === item.char) part.style.color = "var(--primary-red)";
                    chinese.appendChild(part);
                });
                row.appendChild(chinese);

                const pinyin = coloredPinyin(word.pinyin);
                pinyin.style.cssText = "font-size: 15px; min-width: 100px;";
                row.appendChild(pinyin);

                row.appendChild(el("span", "", word.translation));

                const origin = el("span", "note-date", word.category);
                origin.style.marginLeft = "auto";
                row.appendChild(origin);

                list.appendChild(row);
            });

            card.appendChild(list);
        }

        card.addEventListener("click", () => {
            if (openedChars.has(item.char)) openedChars.delete(item.char);
            else openedChars.add(item.char);
            render();
        });

        return card;
    }

    function renderCommon(all, query) {
        const min = settings.minWords;
        const frequent = all.filter(item => item.words.length >= min);

        // Recherche : d'abord le caractère et sa prononciation ; si rien ne correspond, dans les mots
        let found = frequent.filter(item => matches(item, query, true));
        if (query && found.length === 0) found = frequent.filter(item => matches(item, query, false));

        const readingText = item => (item.readings.length > 0 ? item.readings[0].syllable : "");

        found.sort((a, b) => {
            if (settings.commonSort === "pinyin") {
                return (readingText(a) || "~").localeCompare(readingText(b) || "~") || b.words.length - a.words.length;
            }

            return b.words.length - a.words.length || a.char.localeCompare(b.char);
        });

        summary.textContent = CARACTERES.summaryCommon(found.length, min, all.length);

        if (found.length === 0) {
            showMessage(CARACTERES.nothingFound);
            return;
        }

        grid.innerHTML = "";
        found.forEach(item => grid.appendChild(renderCommonCard(item)));
    }

    // ----- Vue 2 : même prononciation -----

    function renderGroupCard(group, ignoreTone) {
        const isOpen = openedGroups.has(group.key);

        const card = el("div");
        card.style.cssText = CARD_STYLE + (isOpen ? " grid-column: 1 / -1;" : "");
        card.setAttribute("role", "button");
        card.setAttribute("aria-expanded", isOpen ? "true" : "false");

        const top = el("div");
        top.style.cssText = "display: flex; align-items: baseline; justify-content: space-between; gap: 12px;";

        const sound = el("span", "", group.key);
        sound.style.cssText = "font-size: 26px; font-weight: 700;";
        sound.style.color = ignoreTone ? "var(--dark-red)" : CARACTERES.toneColors[toneOf(group.key)];
        top.appendChild(sound);

        const count = el("span", "", CARACTERES.charCount(group.chars.length));
        count.style.cssText = "font-size: 13px; color: #82766F;";
        top.appendChild(count);
        card.appendChild(top);

        // Les caractères d'un coup d'œil
        const glyphs = el("div");
        glyphs.style.cssText = "display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px;";

        group.chars.forEach(entry => {
            const glyph = el("span", "", entry.item.char);
            glyph.style.cssText = "font-size: 34px; font-weight: 600; line-height: 1.2; color: var(--dark-red);";
            glyphs.appendChild(glyph);
        });

        card.appendChild(glyphs);

        // Le détail de chaque caractère (quand on touche la carte)
        if (isOpen) {
            const list = el("div");
            list.style.cssText = "display: grid; gap: 14px; margin-top: 14px; padding-top: 12px; border-top: 1px solid #EEE7E0;";

            group.chars.forEach(entry => {
                const item = entry.item;

                const row = el("div");
                row.style.cssText = "display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 16px;";

                const glyph = el("span", "", item.char);
                glyph.style.cssText = "min-width: 44px; font-size: 32px; font-weight: 600; color: var(--dark-red);";
                row.appendChild(glyph);

                // La prononciation exacte (utile quand on ignore les tons)
                const readings = el("span");
                readings.style.cssText = "min-width: 70px; font-size: 16px; font-weight: 600;";
                entry.readings.forEach((syllable, position) => {
                    const chip = el("span", "", (position > 0 ? "  " : "") + syllable);
                    chip.style.color = CARACTERES.toneColors[toneOf(syllable)];
                    readings.appendChild(chip);
                });
                row.appendChild(readings);

                // Son sens s'il est seul dans ton vocabulaire, sinon quelques-uns de ses mots
                const detail = el("span");
                detail.style.cssText = "flex: 1; min-width: 160px; font-size: 14px; color: #453B37;";

                if (item.alone) {
                    detail.textContent = item.meaning;
                    detail.appendChild(editMeaningButton(item));
                } else {
                    detail.textContent = item.words.slice(0, 3).map(word => word.chinese + " " + word.translation).join(" · ");
                    detail.style.color = "#82766F";
                }

                row.appendChild(detail);

                if (!item.alone) {
                    const add = addCharacterButton(item);
                    add.style.marginTop = "0";
                    row.appendChild(add);
                }

                list.appendChild(row);
            });

            card.appendChild(list);
        }

        card.addEventListener("click", () => {
            if (openedGroups.has(group.key)) openedGroups.delete(group.key);
            else openedGroups.add(group.key);
            render();
        });

        return card;
    }

    function renderHomophones(all, query) {
        const ignoreTone = settings.tones === "without";
        const min = settings.minChars;

        const shared = buildHomophones(all, ignoreTone).filter(group => group.chars.length >= min);

        let found = shared.filter(group => groupMatches(group, query, true));
        if (query && found.length === 0) found = shared.filter(group => groupMatches(group, query, false));

        found.sort((a, b) => {
            if (settings.homophoneSort === "alpha") return a.key.localeCompare(b.key);
            return b.chars.length - a.chars.length || a.key.localeCompare(b.key);
        });

        summary.textContent = CARACTERES.summaryHomophones(found.length, min);

        if (found.length === 0) {
            const anyReading = all.some(item => item.readings.length > 0);
            showMessage(anyReading ? CARACTERES.nothingFound : CARACTERES.noReadings);
            return;
        }

        grid.innerHTML = "";
        found.forEach(group => grid.appendChild(renderGroupCard(group, ignoreTone)));
    }

    // ----- Affichage selon la vue -----

    function render() {
        const totalWords = state.categories.reduce((sum, category) => sum + category.words.length, 0);

        if (totalWords === 0) {
            summary.textContent = "";
            showMessage(CARACTERES.noVocabulary);
            return;
        }

        const all = buildIndex(state.categories);
        const query = normalize(searchInput.value);

        if (settings.view === "common") renderCommon(all, query);
        else renderHomophones(all, query);
    }

    function onSettingChange() {
        if (settings.view === "common") {
            settings.minWords = Number(minSelect.value);
            settings.commonSort = sortSelect.value;
        } else {
            settings.minChars = Number(minSelect.value);
            settings.homophoneSort = sortSelect.value;
        }

        settings.tones = tonesSelect.value;

        saveSettings(settings);
        render();
    }

    minSelect.addEventListener("change", onSettingChange);
    sortSelect.addEventListener("change", onSettingChange);
    tonesSelect.addEventListener("change", onSettingChange);
    searchInput.addEventListener("input", render);

    // Se met à jour quand le vocabulaire change (chargement, ajout, déplacement...)
    onStateChange(render);

    refreshControls();
    render();
}

if (typeof document !== "undefined") {
    try {
        buildPage();
    } catch (error) {
        console.error("Caractères :", error);
    }
}
