// =====================================================
// CARACTERES.JS : LES CARACTÈRES QU'ON RETROUVE DANS PLUSIEURS MOTS
// =====================================================
// Fichier autonome : il crée tout seul son lien dans le menu et sa page.
// À partir de ton vocabulaire, il repère les caractères qui reviennent dans
// plusieurs mots (子 dans 孩子, 椅子, 桌子...) et te les montre avec :
//   - leur(s) prononciation(s), déduite(s) du pinyin de tes mots
//   - le nombre de mots où ils apparaissent
//   - la liste de ces mots (touche un caractère pour la voir)
// Rien à saisir : la page se met à jour quand tu ajoutes ou retires des mots.
// Les réglages et les textes sont juste en dessous.

import { state, onStateChange } from "./state.js";
import { showPage } from "./navigation.js";
import { el } from "./ui.js";

// ---------- RÉGLAGES ET TEXTES (modifie ici) ----------
const CARACTERES = {
    pageName: "caracteres",
    menuIcon: "子",
    menuLabel: "Caractères",
    menuAfter: "vocabulaire",        // le lien est placé après cette page du menu

    title: "Caractères",
    description: "Les caractères que tu retrouves dans plusieurs de tes mots. Touche-en un pour voir tous les mots où il apparaît.",

    minLabel: "Présent dans au moins",
    minOptions: [
        { value: 2, label: "2 mots" },
        { value: 3, label: "3 mots" },
        { value: 4, label: "4 mots" },
        { value: 5, label: "5 mots" },
        { value: 1, label: "1 mot (tous les caractères)" }
    ],
    defaultMin: 2,

    sortLabel: "Trier par",
    sortOptions: [
        { value: "count", label: "Nombre de mots (le plus d'abord)" },
        { value: "pinyin", label: "Prononciation (A → Z)" }
    ],

    searchLabel: "Rechercher",
    searchPlaceholder: "Caractère, pinyin, mot ou traduction...",

    wordCount: (n) => n + (n > 1 ? " mots" : " mot"),
    summary: (shown, min, total) => shown + " caractère" + (shown > 1 ? "s" : "") + " dans au moins " + min + (min > 1 ? " mots" : " mot") + " (sur " + total + " différents)",
    meaningLabel: "Seul : ",
    noReading: "prononciation inconnue",
    noVocabulary: "Ton vocabulaire est vide. Ajoute d'abord des mots dans la page Vocabulaire.",
    nothingFound: "Aucun caractère trouvé. Essaie « 1 mot » dans le premier réglage, ou une autre recherche.",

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

function isHan(char) {
    return /\p{Script=Han}/u.test(char);
}

// ---------- LE CALCUL (sans écran) ----------

// Pour chaque caractère : les mots où il apparaît et ses prononciations.
// Retourne une liste de { char, words: [{ chinese, pinyin, translation, category }], readings: [{ syllable, count }], meaning }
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
                    category: category.icon ? category.icon + " " + category.name : category.name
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
        meaning: alone.get(char) || ""
    }));
}

// Enlève les accents et les majuscules : "nǐ" -> "ni"
function normalize(text) {
    return String(text || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

// Le caractère répond-il à la recherche ?
// strict = true : on regarde seulement le caractère et sa prononciation (pas ses mots)
export function matches(item, query, strict) {
    if (!query) return true;

    if (item.char.indexOf(query) !== -1) return true;
    if (item.readings.some(reading => normalize(reading.syllable).indexOf(query) !== -1)) return true;

    if (strict) return false;

    return item.words.some(word =>
        normalize(word.chinese).indexOf(query) !== -1 ||
        normalize(word.pinyin).indexOf(query) !== -1 ||
        normalize(word.translation).indexOf(query) !== -1);
}

// ---------- L'ÉCRAN ----------

function loadSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(CARACTERES.storageKey));
        const min = Number(saved && saved.min);
        const sort = saved && saved.sort;

        return {
            min: CARACTERES.minOptions.some(option => option.value === min) ? min : CARACTERES.defaultMin,
            sort: CARACTERES.sortOptions.some(option => option.value === sort) ? sort : "count"
        };
    } catch (error) {
        return { min: CARACTERES.defaultMin, sort: "count" };
    }
}

function saveSettings(settings) {
    try {
        localStorage.setItem(CARACTERES.storageKey, JSON.stringify(settings));
    } catch (error) {
        // pas grave : le réglage ne sera pas mémorisé
    }
}

function field(label, control) {
    const wrapper = el("div", "writing-field");
    wrapper.appendChild(el("label", "", label));
    wrapper.appendChild(control);
    return wrapper;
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
    headerText.appendChild(el("p", "header-description", CARACTERES.description));
    header.appendChild(headerText);
    page.appendChild(header);

    const settings = loadSettings();

    const minSelect = el("select");
    CARACTERES.minOptions.forEach(option => minSelect.appendChild(new Option(option.label, String(option.value))));
    minSelect.value = String(settings.min);

    const sortSelect = el("select");
    CARACTERES.sortOptions.forEach(option => sortSelect.appendChild(new Option(option.label, option.value)));
    sortSelect.value = settings.sort;

    const searchInput = el("input", "note-title-input");
    searchInput.type = "text";
    searchInput.placeholder = CARACTERES.searchPlaceholder;
    searchInput.autocomplete = "off";
    searchInput.style.cssText = "margin: 0; padding: 12px; font-size: 15px; font-weight: 400;";

    const controls = el("div", "writing-controls");
    controls.appendChild(field(CARACTERES.minLabel, minSelect));
    controls.appendChild(field(CARACTERES.sortLabel, sortSelect));
    page.appendChild(controls);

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

    // ----- Affichage -----
    const opened = new Set();       // les caractères dépliés (gardés quand la page se met à jour)

    function readingText(item) {
        return item.readings.length > 0 ? item.readings[0].syllable : "";
    }

    function renderCard(item) {
        const isOpen = opened.has(item.char);

        const card = el("div");
        card.style.cssText =
            "background: #FFFFFF; border: 1px solid #EEE7E0; border-radius: 14px; padding: 16px; cursor: pointer;" +
            (isOpen ? " grid-column: 1 / -1;" : "");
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
        if (item.meaning) {
            const meaning = el("div", "", CARACTERES.meaningLabel + item.meaning);
            meaning.style.cssText = "margin-top: 8px; font-size: 13px; color: #453B37;";
            card.appendChild(meaning);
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
            if (opened.has(item.char)) opened.delete(item.char);
            else opened.add(item.char);
            render();
        });

        return card;
    }

    function showMessage(text) {
        grid.innerHTML = "";

        const message = el("p", "empty-message", text);
        message.style.gridColumn = "1 / -1";
        grid.appendChild(message);
    }

    function render() {
        const all = buildIndex(state.categories);
        const min = Number(minSelect.value);
        const query = normalize(searchInput.value);
        const totalWords = state.categories.reduce((sum, category) => sum + category.words.length, 0);

        if (totalWords === 0) {
            summary.textContent = "";
            showMessage(CARACTERES.noVocabulary);
            return;
        }

        // Recherche : d'abord le caractère et sa prononciation ; si rien ne correspond, dans les mots
        const frequent = all.filter(item => item.words.length >= min);
        let found = frequent.filter(item => matches(item, query, true));
        if (query && found.length === 0) found = frequent.filter(item => matches(item, query, false));

        const items = found
            .sort((a, b) => {
                if (sortSelect.value === "pinyin") {
                    return (readingText(a) || "~").localeCompare(readingText(b) || "~") || b.words.length - a.words.length;
                }

                return b.words.length - a.words.length || a.char.localeCompare(b.char);
            });

        summary.textContent = CARACTERES.summary(items.length, min, all.length);

        if (items.length === 0) {
            showMessage(CARACTERES.nothingFound);
            return;
        }

        grid.innerHTML = "";
        items.forEach(item => grid.appendChild(renderCard(item)));
    }

    minSelect.addEventListener("change", () => {
        saveSettings({ min: Number(minSelect.value), sort: sortSelect.value });
        render();
    });

    sortSelect.addEventListener("change", () => {
        saveSettings({ min: Number(minSelect.value), sort: sortSelect.value });
        render();
    });

    searchInput.addEventListener("input", render);

    // Se met à jour quand le vocabulaire change (chargement, ajout, déplacement...)
    onStateChange(render);
    render();
}

if (typeof document !== "undefined") {
    try {
        buildPage();
    } catch (error) {
        console.error("Caractères :", error);
    }
}
