// =====================================================
// EXEMPLES.JS : UNE PHRASE D'EXEMPLE PROPOSÉE TOUTE SEULE
// =====================================================
// Fichier autonome. Dans la fenêtre « Ajouter un mot », dès que tu as écrit
// le mot en chinois, une phrase au hasard (avec sa traduction française) est
// proposée dans le champ « Exemple » :
//     ligne 1 : la phrase en chinois
//     ligne 2 : sa traduction (c'est le corrigé de l'exercice « Traduire une phrase »)
// Tu peux la modifier, la remplacer (🎲 Autre phrase) ou l'effacer.
// Les phrases viennent de Tatoeba.org (licence CC BY 2.0 FR), il faut internet.
// Les réglages et les textes sont juste en dessous.

import { randomSentence, describeError, attribution } from "./phrases.js";

const EXEMPLES = {
    enabled: true,
    auto: true,            // true = la phrase apparaît toute seule ; false = seulement avec le bouton
    delay: 900,            // attente après la dernière lettre tapée (millisecondes)
    addTitle: "Ajouter",   // la fenêtre est en mode ajout si son titre commence par ce mot

    proposeButton: "🎲 Proposer une phrase",
    anotherButton: "🎲 Autre phrase",
    clearButton: "Effacer",
    searching: "Recherche d'une phrase…",
    needWord: "Écris d'abord le mot en chinois.",
    notFound: "Aucune phrase trouvée pour ce mot.",
    confirmReplace: "Remplacer l'exemple actuel par une phrase au hasard ?"
};

function start() {
    if (!EXEMPLES.enabled) return;

    const modal = document.getElementById("word-modal");
    const title = document.getElementById("word-modal-title");
    const chinese = document.getElementById("word-chinese");
    const example = document.getElementById("word-example");
    if (!modal || !title || !chinese || !example) return;

    // Dans le tableau, l'exemple et sa traduction s'affichent sur deux lignes
    const style = document.createElement("style");
    style.textContent = "#vocabulary-table-body td:nth-child(5) { white-space: pre-line; }";
    document.head.appendChild(style);

    // ----- Zone sous le champ « Exemple » -----
    const zone = document.createElement("div");
    zone.style.cssText = "margin: 8px 0 14px;";

    const buttons = document.createElement("div");
    buttons.style.cssText = "display: flex; gap: 8px; flex-wrap: wrap;";

    function makeButton(text, onClick) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = text;
        button.style.cssText =
            "padding: 8px 14px; font-size: 14px; font-family: inherit; background: #F0EAE3; " +
            "border: none; border-radius: 8px; cursor: pointer;";
        button.addEventListener("click", onClick);
        return button;
    }

    const proposeButton = makeButton(EXEMPLES.proposeButton, () => suggest(true));
    const clearButton = makeButton(EXEMPLES.clearButton, () => {
        requestId++;
        example.value = "";
        autoFilled = false;
        proposeButton.textContent = EXEMPLES.proposeButton;
        setStatus("");
        example.focus();
    });
    buttons.appendChild(proposeButton);
    buttons.appendChild(clearButton);

    const status = document.createElement("p");
    status.style.cssText = "margin: 8px 0 0; font-size: 12px; color: #82766F; min-height: 16px;";

    zone.appendChild(buttons);
    zone.appendChild(status);
    example.after(zone);

    // ----- État -----
    let requestId = 0;         // pour ignorer une réponse arrivée trop tard
    let timer = null;
    let autoFilled = false;    // l'exemple actuel a été proposé par le site (et pas modifié depuis)

    function setStatus(text, isError, sentence) {
        status.innerHTML = "";
        status.style.color = isError ? "#8B1E2B" : "#82766F";

        if (text) status.appendChild(document.createTextNode(text));

        // La source de la phrase (obligatoire avec la licence)
        if (sentence) {
            const info = attribution(sentence);
            const link = document.createElement("a");
            link.href = info.url;
            link.target = "_blank";
            link.rel = "noopener";
            link.textContent = info.text;
            link.style.cssText = "color: #82766F;";
            status.appendChild(link);
        }
    }

    function isAddMode() {
        return title.textContent.trim().indexOf(EXEMPLES.addTitle) === 0;
    }

    function hasHanzi(text) {
        return /\p{Script=Han}/u.test(text);
    }

    // Une phrase proposée : « chinois » puis « traduction » sur la ligne d'après
    function fill(sentence) {
        example.value = sentence.chinese + "\n" + sentence.french;
        example.dispatchEvent(new Event("input", { bubbles: true }));
        autoFilled = true;
        proposeButton.textContent = EXEMPLES.anotherButton;
        setStatus("", false, sentence);
    }

    // manual = true quand on appuie sur le bouton
    async function suggest(manual) {
        const word = chinese.value.trim();

        if (!hasHanzi(word)) {
            if (manual) setStatus(EXEMPLES.needWord, true);
            return;
        }

        if (manual && example.value.trim() && !autoFilled && !confirm(EXEMPLES.confirmReplace)) return;

        const id = ++requestId;
        setStatus(EXEMPLES.searching);

        try {
            const sentence = await randomSentence(word);
            if (id !== requestId) return;

            if (!sentence) {
                setStatus(EXEMPLES.notFound, true);
                return;
            }

            // Pendant la recherche, tu as écrit ton propre exemple : on ne l'écrase pas
            if (!manual && example.value.trim() && !autoFilled) {
                setStatus("");
                return;
            }

            fill(sentence);
        } catch (error) {
            if (id === requestId) setStatus(describeError(error), true);
        }
    }

    // ----- La phrase apparaît toute seule quand on écrit le mot -----
    chinese.addEventListener("input", () => {
        clearTimeout(timer);

        if (!EXEMPLES.auto || !isAddMode()) return;
        if (example.value.trim() && !autoFilled) return;      // un exemple écrit à la main reste intact

        if (!hasHanzi(chinese.value)) {
            requestId++;
            setStatus("");
            return;
        }

        timer = setTimeout(() => suggest(false), EXEMPLES.delay);
    });

    // Si tu modifies toi-même l'exemple, le site n'y touche plus
    example.addEventListener("input", event => {
        if (event.isTrusted) autoFilled = false;
    });

    // Quand la fenêtre se ferme, on remet tout à zéro
    new MutationObserver(() => {
        if (modal.classList.contains("active")) return;

        clearTimeout(timer);
        requestId++;
        autoFilled = false;
        proposeButton.textContent = EXEMPLES.proposeButton;
        setStatus("");
    }).observe(modal, { attributes: true, attributeFilter: ["class"] });
}

if (typeof document !== "undefined") start();
