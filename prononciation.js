// =====================================================
// PRONONCIATION.JS : BOUTONS 🔊 POUR ÉCOUTER LES MOTS
// =====================================================
// Fichier autonome : il ajoute tout seul un bouton 🔊
//   - sur chaque ligne du tableau de vocabulaire
//   - sur chaque résultat du traducteur
//
// Deux façons de faire parler le site :
//   1. la voix chinoise installée sur l'appareil (hors ligne, instantanée)
//   2. un service en ligne (aucune voix à installer sur la tablette)
// Réglage « Source de la voix » dans Paramètres : Automatique (la voix de
// l'appareil si elle existe, sinon Internet), Tablette ou Internet.
//
// ⚠️ Les trois services gratuits sans clé (Baidu, Google Traduction) ne sont
// pas des services officiels prévus pour les sites : ils peuvent changer ou se
// couper sans prévenir. La solution fiable : une clé VoiceRSS GRATUITE (compte
// avec seulement une adresse e-mail, 350 lectures par jour), à coller dans
// Paramètres. La page Paramètres a aussi un bouton pour tester les services.

const PRONONCIATION = {
    rate: 0.8,                // vitesse (1 = normal, 0.7 = lent pour apprendre)
    language: "zh-CN",
    icon: "🔊",
    tooltip: "Écouter",
    source: "auto",           // "auto", "device" (appareil) ou "online" (Internet)
    timeout: 7000,            // attente maximale d'un service en ligne (ms)
    sample: "你好",            // mot utilisé pour les tests

    // Facultatif : une clé Google Cloud « Text-to-Speech » pour une voix officielle et
    // fiable (demande un compte Google Cloud avec facturation). Laisse "" sinon.
    googleCloudKey: "",
    googleCloudVoice: "cmn-CN-Standard-A",

    voiceRssName: "VoiceRSS (ta clé)",
    keyRefused: "clé refusée",
    noVoice: "Cet appareil n'a pas de voix chinoise. Dans Paramètres, choisis « Internet » ou « Automatique ».",
    offline: "Pas de connexion internet : l'audio en ligne ne marche pas hors ligne.",
    failed: "Impossible de lire l'audio en ligne. Touche à nouveau le bouton, ou teste les services dans Paramètres.",
    notSupported: "La lecture à voix haute n'est pas disponible sur ce navigateur."
};

// Services en ligne, essayés dans l'ordre (le dernier qui a marché passe en premier)
const PROVIDERS = [
    {
        id: "baidu",
        label: "Baidu (traduction)",
        url: (text, rate) => "https://fanyi.baidu.com/gettts?lan=zh&text=" + encodeURIComponent(text) + "&spd=" + baiduSpeed(rate) + "&source=web"
    },
    {
        id: "baidu-tts",
        label: "Baidu (voix)",
        url: (text, rate) => "https://tts.baidu.com/text2audio?lan=zh&ie=UTF-8&spd=" + baiduSpeed(rate) + "&text=" + encodeURIComponent(text)
    },
    {
        id: "google",
        label: "Google Traduction",
        url: (text) => "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=" + encodeURIComponent(text)
    }
];

// Clé VoiceRSS enregistrée dans Paramètres (service officiel, gratuit avec un compte e-mail)
function voiceRssKey() {
    const saved = window.MANDARIN_SETTINGS && window.MANDARIN_SETTINGS.voiceRssKey;
    return typeof saved === "string" && /^[A-Za-z0-9]{8,64}$/.test(saved) ? saved : "";
}

// Vitesse VoiceRSS : -10 (très lent) à 10 (très rapide), 0 = normal
function voiceRssSpeed(rate) {
    return Math.max(-10, Math.min(10, Math.round((rate - 1) * 15)));
}

// Demande l'audio à VoiceRSS. En cas d'erreur (clé refusée, quota dépassé), le service
// répond par un texte : on le lit pour pouvoir t'expliquer le problème.
async function voiceRssUrl(text, rate) {
    const url = "https://api.voicerss.org/?key=" + voiceRssKey() + "&hl=zh-cn&c=MP3&f=44khz_16bit_mono&r=" +
        voiceRssSpeed(rate) + "&src=" + encodeURIComponent(text);

    try {
        const response = await fetch(url);
        const type = response.headers.get("content-type") || "";

        if (!response.ok || /text|json/i.test(type)) {
            const message = (await response.text()).replace(/^ERROR:\s*/i, "").slice(0, 100);
            throw new Error(message || PRONONCIATION.keyRefused);
        }

        return URL.createObjectURL(await response.blob());
    } catch (error) {
        // Réseau ou autorisation du navigateur : on laisse le lecteur essayer l'adresse directement
        if (error instanceof TypeError) return url;
        throw error;
    }
}

const VOICERSS = {
    id: "voicerss",
    label: PRONONCIATION.voiceRssName,
    resolve: voiceRssUrl
};

// Vitesse Baidu : 1 (très lent) à 9 (très rapide), 5 = normal
function baiduSpeed(rate) {
    if (rate <= 0.65) return 3;
    if (rate <= 0.9) return 4;
    return 5;
}

// Un fichier audio muet : il « débloque » le lecteur sur iPad / iPhone
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

// ---------- RÉGLAGES ----------

function currentSource() {
    const saved = window.MANDARIN_SETTINGS && window.MANDARIN_SETTINGS.voiceSource;
    return saved === "device" || saved === "online" || saved === "auto" ? saved : PRONONCIATION.source;
}

function currentRate() {
    const saved = window.MANDARIN_SETTINGS && window.MANDARIN_SETTINGS.speechRate;
    return saved || PRONONCIATION.rate;
}

// "同学(们)" → "同学们", "忘/记" → "忘，记"
function cleanText(text) {
    return String(text || "")
        .replace(/[()（）]/g, "")
        .replace(/[\/／]/g, "，")
        .trim();
}

function pause(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ---------- MESSAGE COURT À L'ÉCRAN ----------

let toast = null;
let toastTimer = null;

function notify(message) {
    if (!toast) {
        toast = document.createElement("div");
        toast.style.cssText =
            "position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); max-width: calc(100% - 30px); " +
            "padding: 10px 16px; border-radius: 10px; background: #292525; color: #FFFFFF; font-size: 13px; " +
            "text-align: center; z-index: 2100;";
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.style.display = "block";

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.style.display = "none"; }, 4500);
}

// ---------- VOIX DE L'APPAREIL ----------

function chineseVoice() {
    if (!("speechSynthesis" in window)) return null;

    const voices = speechSynthesis.getVoices();

    for (let i = 0; i < voices.length; i++) {
        if (voices[i].lang.replace("_", "-").toLowerCase().indexOf("zh") === 0) return voices[i];
    }

    return null;
}

export function hasDeviceVoice() {
    return !!chineseVoice();
}

function speakWithDevice(text) {
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = PRONONCIATION.language;
    utterance.rate = currentRate();
    utterance.voice = chineseVoice();

    speechSynthesis.speak(utterance);
}

// ---------- SERVICES EN LIGNE ----------

let player = null;

// Un seul lecteur réutilisé : une fois « débloqué » par un appui, il peut
// enchaîner plusieurs services (nécessaire sur iPad / iPhone)
function getPlayer() {
    if (!player) {
        player = new Audio();
        player.preload = "auto";

        try {
            player.referrerPolicy = "no-referrer";
        } catch (error) {
            // pas grave
        }
    }

    return player;
}

// Lance une adresse audio : réussit dès que le son démarre
function playUrl(url, timeout) {
    const audio = getPlayer();

    return new Promise((resolve, reject) => {
        let finished = false;
        let timer = null;

        function finish(success, error) {
            if (finished) return;
            finished = true;

            clearTimeout(timer);
            audio.removeEventListener("playing", onPlaying);
            audio.removeEventListener("error", onError);

            if (success) resolve(); else reject(error);
        }

        function onPlaying() { finish(true); }
        function onError() { finish(false, new Error("lecture impossible")); }

        audio.addEventListener("playing", onPlaying);
        audio.addEventListener("error", onError);
        timer = setTimeout(() => finish(false, new Error("trop long")), timeout || PRONONCIATION.timeout);

        audio.src = url;

        const result = audio.play();
        if (result && typeof result.catch === "function") {
            result.catch(error => finish(false, error));
        }
    });
}

// Voix Google Cloud (si une clé est renseignée) : renvoie une adresse audio
async function googleCloudUrl(text) {
    const response = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize?key=" + encodeURIComponent(PRONONCIATION.googleCloudKey), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            input: { text: text },
            voice: { languageCode: "cmn-CN", name: PRONONCIATION.googleCloudVoice },
            audioConfig: { audioEncoding: "MP3", speakingRate: currentRate() }
        })
    });

    if (!response.ok) throw new Error("Google Cloud : " + response.status);

    const data = await response.json();
    return "data:audio/mp3;base64," + data.audioContent;
}

const PROVIDER_MEMORY = "mandarin-voix-en-ligne";

function rememberProvider(id) {
    try {
        localStorage.setItem(PROVIDER_MEMORY, id);
    } catch (error) {
        // pas grave
    }
}

// Services dans l'ordre d'essai : le dernier qui a marché d'abord
function orderedProviders() {
    let last = null;

    try {
        last = localStorage.getItem(PROVIDER_MEMORY);
    } catch (error) {
        last = null;
    }

    const list = PROVIDERS.slice();
    const index = list.map(provider => provider.id).indexOf(last);

    if (index > 0) list.unshift(list.splice(index, 1)[0]);

    // Avec une clé VoiceRSS, ce service officiel passe toujours en premier
    if (voiceRssKey()) list.unshift(VOICERSS);

    return list;
}

async function speakOnline(text) {
    const audio = getPlayer();
    const rate = currentRate();

    // Voix Google Cloud : réponse asynchrone, donc on débloque le lecteur d'abord
    if (PRONONCIATION.googleCloudKey) {
        try {
            await playUrl(SILENCE).catch(() => {});
            const url = await googleCloudUrl(text);
            await playUrl(url);
            return { ok: true, via: "google-cloud" };
        } catch (error) {
            console.warn("Google Cloud indisponible :", error);
        }
    }

    const providers = orderedProviders();

    // Un service qui répond après un appel réseau (VoiceRSS) : on « débloque » le lecteur
    // tout de suite, pendant l'appui (obligatoire sur iPad / iPhone)
    if (providers[0] && providers[0].resolve) playUrl(SILENCE, 300).catch(() => {});

    for (let i = 0; i < providers.length; i++) {
        try {
            const url = providers[i].resolve ? await providers[i].resolve(text, rate) : providers[i].url(text, rate);
            await playUrl(url);

            if (providers[i].id !== "voicerss") rememberProvider(providers[i].id);
            return { ok: true, via: providers[i].id };
        } catch (error) {
            audio.pause();
        }
    }

    return { ok: false, via: null };
}

// ---------- LECTURE ----------

// Lit un texte avec la source choisie. Renvoie { ok, via } (via : "device" ou le nom du service)
export async function speak(text) {
    const clean = cleanText(text);
    if (!clean) return { ok: false, via: null };

    const source = currentSource();
    const deviceAvailable = hasDeviceVoice();

    // Voix de l'appareil
    if (source === "device" || (source === "auto" && deviceAvailable)) {
        if (!deviceAvailable) {
            notify(PRONONCIATION.noVoice);
            return { ok: false, via: null };
        }

        speakWithDevice(clean);
        return { ok: true, via: "device" };
    }

    // Service en ligne
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
        notify(PRONONCIATION.offline);
        return { ok: false, via: null };
    }

    if ("speechSynthesis" in window) speechSynthesis.cancel();

    const result = await speakOnline(clean);
    if (!result.ok) notify(PRONONCIATION.failed);

    return result;
}

// Teste chaque service en ligne (utilisé par la page Paramètres)
export async function testProviders() {
    const results = [];
    const list = (voiceRssKey() ? [VOICERSS] : []).concat(PROVIDERS);

    if (list[0] && list[0].resolve) playUrl(SILENCE, 300).catch(() => {});

    for (let i = 0; i < list.length; i++) {
        const provider = list[i];
        let ok = false;
        let message = "";

        try {
            const url = provider.resolve
                ? await provider.resolve(PRONONCIATION.sample, currentRate())
                : provider.url(PRONONCIATION.sample, currentRate());

            await playUrl(url);
            ok = true;
            await pause(1300);          // le temps d'entendre le mot
        } catch (error) {
            ok = false;
            message = error && error.message ? error.message : "";
        }

        getPlayer().pause();
        results.push({ id: provider.id, label: provider.label, ok: ok, message: message });
    }

    return results;
}

// La page Paramètres s'en sert (sans dépendre de ce fichier pour s'afficher)
window.MANDARIN_AUDIO = {
    speak: speak,
    testProviders: testProviders,
    hasDeviceVoice: hasDeviceVoice,
    sample: PRONONCIATION.sample,
    hasKey: () => !!voiceRssKey(),
    labels: PROVIDERS.reduce((names, provider) => { names[provider.id] = provider.label; return names; }, { "google-cloud": "Google Cloud", voicerss: PRONONCIATION.voiceRssName })
};

// ---------- AJOUT DES BOUTONS ----------

function createButton(getText) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "row-btn speak-btn";
    button.textContent = PRONONCIATION.icon;
    button.title = PRONONCIATION.tooltip;

    button.addEventListener("click", event => {
        event.stopPropagation();
        speak(getText());
    });

    return button;
}

function addButtons() {
    // Tableau de vocabulaire : le mot chinois est dans la première colonne
    document.querySelectorAll("#vocabulary-table-body tr").forEach(row => {
        const actions = row.lastElementChild;
        const first = row.firstElementChild;

        if (!actions || !first || row.children.length < 2) return;
        if (actions.querySelector(".speak-btn")) return;

        actions.insertBefore(createButton(() => first.textContent), actions.firstChild);
    });

    // Résultats du traducteur : le chinois est le premier paragraphe
    document.querySelectorAll("#translator-results .hanzi-card").forEach(card => {
        const chinese = card.firstElementChild;

        if (!chinese || card.querySelector(".speak-btn")) return;

        chinese.after(createButton(() => chinese.textContent));
    });
}

// Surveiller la page : les lignes sont recréées à chaque modification
function start() {
    const app = document.getElementById("app");
    if (!app) return;

    let scheduled = false;

    new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;

        requestAnimationFrame(() => {
            scheduled = false;
            addButtons();
        });
    }).observe(app, { childList: true, subtree: true });

    addButtons();

    // Sur certains navigateurs, la liste des voix arrive après le chargement
    if ("speechSynthesis" in window) {
        speechSynthesis.getVoices();
    }
}

if (typeof document !== "undefined") start();
