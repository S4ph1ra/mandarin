// =====================================================
// PHRASES.JS : PHRASES D'EXEMPLE AU HASARD (TATOEBA)
// =====================================================
// Cherche des phrases en chinois, avec leur traduction française, sur
// Tatoeba.org : une base de phrases libre et gratuite (licence CC BY 2.0 FR).
//
// Ce fichier est utilisé par :
//   - exemples.js    : propose une phrase dans la fenêtre « Ajouter un mot »
//   - revisions.js   : exercice « Traduire une phrase » (avec le corrigé)
// Il faut une connexion internet. Les réglages sont juste en dessous.

const PHRASES = {
    apiUrl: "https://api.tatoeba.org/v1/sentences",
    pageUrl: "https://tatoeba.org/sentences/show/",
    sourceName: "Tatoeba.org",
    license: "CC BY 2.0 FR",

    perSearch: 15,        // nombre de phrases récupérées à chaque recherche
    maxLength: 25,        // longueur maximale d'une phrase (en caractères)
    timeout: 8000,        // attente maximale d'une réponse (ms)

    // Messages d'erreur
    errors: {
        offline: "Pas de connexion internet.",
        timeout: "Tatoeba met trop de temps à répondre.",
        network: "Impossible de joindre Tatoeba (connexion, ou accès refusé depuis ce site).",
        http: (status) => "Tatoeba a répondu par une erreur (" + status + ").",
        format: "Réponse inattendue de Tatoeba.",
        default: "Impossible de chercher une phrase."
    }
};

// ---------- ERREURS ----------

function fail(code, status) {
    const error = new Error("phrases:" + code);
    error.code = code;
    error.status = status;
    return error;
}

// Message français à afficher pour une erreur
export function describeError(error) {
    const code = error && error.code;
    if (code === "http") return PHRASES.errors.http(error.status);
    return PHRASES.errors[code] || PHRASES.errors.default;
}

// ---------- LA RECHERCHE ----------

function searchParameters(word, strict) {
    const query = new URLSearchParams();

    query.set("lang", "cmn");
    query.set("q", '"' + word.replace(/["\\]/g, " ").trim() + '"');   // le mot entier, pas ses lettres séparées
    query.set("trans:lang", "fra");
    query.set("sort", "random");
    query.set("limit", String(PHRASES.perSearch));
    query.set("include", "transcriptions");

    // Première recherche : phrases vérifiées et courtes. Seconde : sans ces filtres.
    if (strict) {
        query.set("is_unapproved", "no");
        query.set("trans:is_unapproved", "no");
        query.set("word_count", "-" + PHRASES.maxLength);
    }

    return query.toString();
}

async function request(parameters) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw fail("offline");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PHRASES.timeout);

    let response;

    try {
        response = await fetch(PHRASES.apiUrl + "?" + parameters, { signal: controller.signal });
    } catch (error) {
        throw fail(error && error.name === "AbortError" ? "timeout" : "network");
    } finally {
        clearTimeout(timer);
    }

    if (!response.ok) throw fail("http", response.status);

    let json;

    try {
        json = await response.json();
    } catch (error) {
        throw fail("format");
    }

    if (!json || !Array.isArray(json.data)) throw fail("format");

    return json.data;
}

// Le pinyin arrive avec du HTML (&aacute;...) : on le transforme en texte simple
function plainText(html) {
    if (typeof DOMParser === "undefined") return String(html || "");
    const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
    return (doc.body.textContent || "").trim();
}

// Une phrase de Tatoeba -> { id, chinese, french, pinyin, owner, url } (ou null si elle ne convient pas)
function convert(item, word) {
    if (!item || typeof item.text !== "string") return null;
    if (item.script === "Hant") return null;                 // caractères traditionnels : on ne les garde pas
    if (item.text.indexOf(word) === -1) return null;         // le mot doit vraiment être dans la phrase

    const translations = (item.translations || []).filter(t => t && t.lang === "fra" && typeof t.text === "string");
    if (translations.length === 0) return null;

    // Les traductions directes d'abord
    translations.sort((a, b) => (b.is_direct ? 1 : 0) - (a.is_direct ? 1 : 0));

    const latin = (item.transcriptions || []).filter(t => t && t.script === "Latn")[0];

    return {
        id: item.id,
        chinese: item.text.trim(),
        french: translations[0].text.trim(),
        pinyin: latin ? plainText(latin.html || latin.text) : "",
        owner: item.owner || "",
        url: PHRASES.pageUrl + item.id
    };
}

async function search(word) {
    let items = (await request(searchParameters(word, true))).map(item => convert(item, word)).filter(Boolean);

    if (items.length === 0) {
        items = (await request(searchParameters(word, false))).map(item => convert(item, word)).filter(Boolean);
    }

    return items;
}

// ---------- LES PHRASES D'UN MOT ----------

const cache = new Map();      // mot -> promesse de sa liste de phrases (une seule recherche par mot)
const used = new Set();       // phrases déjà montrées (pour ne pas les répéter)

// Charge (ou a déjà chargé) les phrases d'un mot
export function loadSentences(word) {
    const key = String(word || "").trim();

    if (!cache.has(key)) {
        cache.set(key, search(key).catch(error => {
            cache.delete(key);          // en cas d'erreur, on pourra réessayer
            throw error;
        }));
    }

    return cache.get(key);
}

// Une phrase au hasard pour ce mot (null si Tatoeba n'en a pas)
export async function randomSentence(word) {
    const list = await loadSentences(word);
    if (list.length === 0) return null;

    let fresh = list.filter(sentence => !used.has(sentence.id));

    // Toutes déjà vues : on recommence
    if (fresh.length === 0) {
        list.forEach(sentence => used.delete(sentence.id));
        fresh = list;
    }

    const sentence = fresh[Math.floor(Math.random() * fresh.length)];
    used.add(sentence.id);

    return sentence;
}

// Le texte et le lien de la source, à afficher sous chaque phrase (obligatoire avec la licence)
export function attribution(sentence) {
    return {
        text: "Phrase de " + PHRASES.sourceName + (sentence.owner ? " · © " + sentence.owner : "") + " · " + PHRASES.license,
        url: sentence.url
    };
}
