// =====================================================
// DEPLACER.JS : RANGER SES MOTS EN QUELQUES TOUCHES
// =====================================================
// Fichier autonome. Dans une catégorie, le bouton « ☑ Sélectionner » permet de :
//   - toucher plusieurs mots (ou « Tout sélectionner »)
//   - les déplacer vers une autre catégorie, ou vers une nouvelle
//   - ou les supprimer d'un coup
// Rien à copier-coller. Astuce : filtre d'abord par niveau HSK ou par recherche
// (barre au-dessus du tableau), puis « Tout sélectionner » ne prend que les mots affichés.
// Pour fusionner deux catégories : « Tout sélectionner », « Déplacer », et la
// catégorie vide peut être supprimée dans la foulée.
// Les textes sont juste en dessous.

import { writeBatch } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

import { db, userDoc, newDocRef, sendWrite } from "./firebase.js";
import { state, notifyChange } from "./state.js";
import { refreshVocabulary } from "./vocabulary.js";
import { el, openModal, closeModal, closeOnOutsideClick } from "./ui.js";
import { CATEGORIES_COLLECTION, CATEGORY_ICONS, TEXTS } from "./config.js";

// ---------- TEXTES (modifie ici) ----------
const DEPLACER = {
    selectButton: "☑ Sélectionner",
    doneButton: "✔ Terminer",
    selectAll: "Tout sélectionner",
    selectNone: "Tout désélectionner",
    moveButton: "Déplacer vers…",
    deleteButton: "Supprimer",

    hint: "Touche des mots pour les choisir",
    count: (n) => n + (n > 1 ? " mots choisis" : " mot choisi"),

    modalTitle: (n) => "Déplacer " + n + (n > 1 ? " mots" : " mot") + " vers…",
    modalHelp: "Choisis la catégorie de destination.",
    wordsInCategory: (n) => n + (n > 1 ? " mots" : " mot"),
    noOtherCategory: "Tu n'as pas d'autre catégorie : crées-en une ci-dessous.",
    newCategoryTitle: "Ou une nouvelle catégorie",
    newNamePlaceholder: "Nom de la nouvelle catégorie",
    createAndMove: "Créer et déplacer",
    nameRequired: "Écris un nom pour la nouvelle catégorie.",
    cancel: "Annuler",

    confirmDelete: (n) => "Supprimer " + (n > 1 ? "ces " + n + " mots" : "ce mot") + " ?",
    emptyCategory: (name) => "La catégorie « " + name + " » est maintenant vide. La supprimer ?",
    merged: (n) => n + (n > 1 ? " mots étaient déjà dans cette catégorie : ils ont été fusionnés." : " mot était déjà dans cette catégorie : il a été fusionné."),
    notFound: "Impossible de retrouver certains mots. Rouvre la catégorie et réessaie.",

    nameMaxLength: 40,
    selectedColor: "#F8E4E6"       // couleur d'une ligne choisie
};

// ---------- LE CALCUL (sans écran) ----------

// Les mots à déplacer, ce qui reste, et la nouvelle liste de la destination
// (un mot déjà présent dans la destination, même chinois et même traduction, est fusionné)
export function moveWords(sourceWords, indexes, targetWords) {
    const chosen = new Set(indexes);
    const moved = indexes.map(index => sourceWords[index]);
    const remaining = sourceWords.filter((word, index) => !chosen.has(index));

    const known = word => targetWords.some(other =>
        other.chinese === word.chinese && (other.translation || "") === (word.translation || ""));

    const added = moved.filter(word => !known(word));

    return {
        moved: moved,
        remaining: remaining,
        target: targetWords.concat(added),
        merged: moved.length - added.length
    };
}

// ---------- L'ÉCRAN ----------

function isDataRow(row) {
    return row.children.length >= 5;
}

function cellText(row, column) {
    return row.children[column] ? row.children[column].textContent : "";
}

function makeButton(text, className, onClick) {
    const button = el("button", className, text);
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
}

function start() {
    const page = document.getElementById("page-vocabulaire");
    const detail = document.getElementById("category-detail");
    const tbody = document.getElementById("vocabulary-table-body");
    const headerActions = document.querySelector(".category-detail-actions");
    const heading = document.getElementById("detail-category-name");
    if (!page || !detail || !tbody || !headerActions || !heading) return;

    let selecting = false;
    const selected = new Set();       // les lignes (<tr>) choisies

    // ----- Bouton dans l'en-tête de la catégorie -----
    const toggleButton = makeButton(DEPLACER.selectButton, "secondary-btn", () => setSelecting(!selecting));
    headerActions.prepend(toggleButton);

    // ----- Barre d'actions (en bas de l'écran) -----
    const bar = el("div");
    bar.style.cssText =
        "display: none; position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); " +
        "z-index: 800; max-width: 94vw; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap; " +
        "padding: 12px 16px; background: #FFFFFF; border: 1px solid #DED5CE; border-radius: 16px; " +
        "box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);";

    const countText = el("span", "", DEPLACER.hint);
    countText.style.cssText = "font-size: 14px; font-weight: 600; color: #453B37; margin-right: 4px;";

    const allButton = makeButton(DEPLACER.selectAll, "secondary-btn", () => toggleAll());
    const moveButton = makeButton(DEPLACER.moveButton, "add-category-btn", () => startMove());
    const deleteButton = makeButton(DEPLACER.deleteButton, "danger-btn", () => deleteSelected());
    const doneButton = makeButton(DEPLACER.doneButton, "secondary-btn", () => setSelecting(false));

    [countText, allButton, moveButton, deleteButton, doneButton].forEach(item => bar.appendChild(item));
    document.body.appendChild(bar);

    // ----- Les lignes -----
    function dataRows() {
        return Array.prototype.slice.call(tbody.children).filter(isDataRow);
    }

    function visibleRows() {
        return dataRows().filter(row => row.style.display !== "none");
    }

    function chosenRows() {
        return Array.from(selected).filter(row => tbody.contains(row) && row.style.display !== "none");
    }

    function paint(row) {
        const isChosen = selected.has(row);
        const box = row.querySelector(".pick-box");

        row.style.background = isChosen ? DEPLACER.selectedColor : "";
        if (box) box.checked = isChosen;
    }

    function onRowClick(event) {
        if (!selecting) return;
        if (event.target.closest && event.target.closest("button")) return;

        if (selected.has(this)) selected.delete(this);
        else selected.add(this);

        paint(this);
        updateBar();
    }

    // Ajoute la case à cocher et masque ✎ 🗑 (pour ne pas les toucher par erreur)
    function decorate() {
        dataRows().forEach(row => {
            if (!row.querySelector(".pick-box")) {
                const box = document.createElement("input");
                box.type = "checkbox";
                box.className = "pick-box";
                box.tabIndex = -1;
                box.style.cssText = "width: 20px; height: 20px; margin: 0 12px 0 0; vertical-align: middle; pointer-events: none; accent-color: var(--primary-red);";
                row.children[0].prepend(box);
            }

            if (!row.dataset.pickReady) {
                row.dataset.pickReady = "1";
                row.addEventListener("click", onRowClick);
            }

            row.style.cursor = "pointer";
            row.querySelectorAll("button").forEach(button => { button.style.visibility = "hidden"; });
            paint(row);
        });
    }

    // Remet les lignes comme avant
    function undecorate() {
        dataRows().forEach(row => {
            const box = row.querySelector(".pick-box");
            if (box) box.remove();

            row.style.background = "";
            row.style.cursor = "";
            row.querySelectorAll("button").forEach(button => { button.style.visibility = ""; });
        });
    }

    function updateBar() {
        const count = chosenRows().length;
        const total = visibleRows().length;

        countText.textContent = count === 0 ? DEPLACER.hint : DEPLACER.count(count);
        allButton.textContent = total > 0 && count === total ? DEPLACER.selectNone : DEPLACER.selectAll;

        [moveButton, deleteButton].forEach(button => {
            button.disabled = count === 0;
            button.style.opacity = count === 0 ? "0.45" : "1";
        });
    }

    function setSelecting(on) {
        selecting = on;
        selected.clear();

        toggleButton.textContent = on ? DEPLACER.doneButton : DEPLACER.selectButton;
        bar.style.display = on ? "flex" : "none";

        // De la place sous la liste, pour que la barre ne cache pas les dernières lignes
        page.style.paddingBottom = on ? "130px" : "";

        if (on) decorate();
        else undecorate();

        updateBar();
    }

    function toggleAll() {
        const rows = visibleRows();
        const allChosen = rows.length > 0 && rows.every(row => selected.has(row));

        rows.forEach(row => {
            if (allChosen) selected.delete(row);
            else selected.add(row);
            paint(row);
        });

        updateBar();
    }

    // ----- Retrouver les mots (et la catégorie) à partir des lignes choisies -----

    // Position de chaque ligne dans la liste des mots de la catégorie (null si introuvable)
    function matchIndexes(category, rows) {
        const taken = new Set();
        const indexes = [];

        for (const row of rows) {
            const chinese = cellText(row, 0);
            const pinyin = cellText(row, 1);
            const translation = cellText(row, 2);

            const index = category.words.findIndex((word, i) =>
                !taken.has(i) &&
                word.chinese === chinese &&
                (word.pinyin || "") === pinyin &&
                (word.translation || "") === translation);

            if (index === -1) return null;

            taken.add(index);
            indexes.push(index);
        }

        return indexes;
    }

    function currentSelection() {
        const rows = chosenRows();
        if (rows.length === 0) return null;

        const label = heading.textContent.trim();
        const candidates = state.categories.filter(category => (category.icon + " " + category.name).trim() === label);

        for (const category of candidates) {
            const indexes = matchIndexes(category, rows);
            if (indexes) return { category: category, indexes: indexes };
        }

        alert(DEPLACER.notFound);
        return null;
    }

    // ----- Après une modification : on revient sur la catégorie -----
    function refresh(category, stayInCategory) {
        notifyChange();
        refreshVocabulary();

        if (!stayInCategory) return;

        const index = state.categories.indexOf(category);
        const cards = document.querySelectorAll("#categories-container .category-card");
        if (index >= 0 && cards[index]) cards[index].click();
    }

    // ----- Supprimer les mots choisis -----
    function deleteSelected() {
        const choice = currentSelection();
        if (!choice) return;

        if (!confirm(DEPLACER.confirmDelete(choice.indexes.length))) return;

        const chosen = new Set(choice.indexes);
        const remaining = choice.category.words.filter((word, index) => !chosen.has(index));

        const batch = writeBatch(db);
        batch.update(userDoc(CATEGORIES_COLLECTION, choice.category.id), { words: remaining });
        sendWrite(batch.commit(), TEXTS.deleteError);

        choice.category.words = remaining;

        setSelecting(false);
        refresh(choice.category, true);
    }

    // ----- Déplacer les mots choisis -----

    // target = une catégorie existante, ou newCategory = { name, icon } pour en créer une
    function applyMove(choice, target, newCategory) {
        const category = choice.category;
        const batch = writeBatch(db);
        let merged = 0;

        if (newCategory) {
            const plan = moveWords(category.words, choice.indexes, []);
            const reference = newDocRef(CATEGORIES_COLLECTION);
            const data = { name: newCategory.name, icon: newCategory.icon, words: plan.moved, createdAt: Date.now() };

            batch.set(reference, data);
            state.categories.push({ id: reference.id, ...data });
            category.words = plan.remaining;
        } else {
            const plan = moveWords(category.words, choice.indexes, target.words);

            batch.update(userDoc(CATEGORIES_COLLECTION, target.id), { words: plan.target });
            target.words = plan.target;
            category.words = plan.remaining;
            merged = plan.merged;
        }

        // La catégorie de départ est vide : on propose de la supprimer
        let removed = false;

        if (category.words.length === 0 && confirm(DEPLACER.emptyCategory(category.name))) {
            batch.delete(userDoc(CATEGORIES_COLLECTION, category.id));
            state.categories = state.categories.filter(item => item !== category);
            removed = true;
        } else {
            batch.update(userDoc(CATEGORIES_COLLECTION, category.id), { words: category.words });
        }

        sendWrite(batch.commit(), TEXTS.saveError);

        setSelecting(false);
        refresh(category, !removed);

        if (merged > 0) alert(DEPLACER.merged(merged));
    }

    // ----- La fenêtre « Déplacer vers… » -----
    function startMove() {
        const choice = currentSelection();
        if (!choice) return;

        const overlay = el("div", "modal-overlay");
        const box = el("div", "modal-box");
        box.style.cssText = "max-height: 90vh; overflow-y: auto;";

        function close() {
            closeModal(overlay);
            overlay.remove();
        }

        const top = el("div", "modal-header");
        top.appendChild(el("h2", "", DEPLACER.modalTitle(choice.indexes.length)));
        const closeButton = makeButton("✕", "modal-close", close);
        top.appendChild(closeButton);
        box.appendChild(top);

        box.appendChild(el("p", "modal-description", DEPLACER.modalHelp));

        // Les catégories existantes
        const others = state.categories.filter(category => category !== choice.category);

        if (others.length === 0) {
            box.appendChild(el("p", "empty-message", DEPLACER.noOtherCategory));
        }

        others.forEach(category => {
            const item = makeButton("", "secondary-btn", () => {
                close();
                applyMove(choice, category, null);
            });

            item.style.cssText = "display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; margin-bottom: 8px; text-align: left; font-size: 16px; padding: 14px 16px;";
            item.appendChild(el("span", "", category.icon + "  " + category.name));

            const size = el("span", "", DEPLACER.wordsInCategory(category.words.length));
            size.style.cssText = "font-size: 12px; color: #82766F; white-space: nowrap;";
            item.appendChild(size);

            box.appendChild(item);
        });

        // Une nouvelle catégorie
        const newTitle = el("h3", "", DEPLACER.newCategoryTitle);
        newTitle.style.cssText = "margin: 20px 0 10px; font-size: 15px; color: var(--dark-red);";
        box.appendChild(newTitle);

        const nameInput = el("input", "note-title-input");
        nameInput.type = "text";
        nameInput.maxLength = DEPLACER.nameMaxLength;
        nameInput.placeholder = DEPLACER.newNamePlaceholder;
        nameInput.style.cssText = "margin-bottom: 12px; padding: 12px; font-size: 15px;";
        box.appendChild(nameInput);

        let icon = CATEGORY_ICONS[0];
        const picker = el("div", "icon-picker");

        CATEGORY_ICONS.forEach(item => {
            const option = makeButton(item, "icon-option", () => {
                icon = item;
                picker.querySelectorAll(".icon-option").forEach(other => other.classList.toggle("selected", other === option));
            });
            option.classList.toggle("selected", item === icon);
            picker.appendChild(option);
        });

        box.appendChild(picker);

        const createButton = makeButton(DEPLACER.createAndMove, "add-category-btn", () => {
            const name = nameInput.value.trim();

            if (!name) {
                nameInput.focus();
                alert(DEPLACER.nameRequired);
                return;
            }

            close();
            applyMove(choice, null, { name: name, icon: icon });
        });
        createButton.style.cssText = "width: 100%; margin-top: 14px;";
        box.appendChild(createButton);

        const cancelButton = makeButton(DEPLACER.cancel, "secondary-btn", close);
        cancelButton.style.cssText = "width: 100%; margin-top: 10px;";
        box.appendChild(cancelButton);

        overlay.appendChild(box);
        document.body.appendChild(overlay);
        closeOnOutsideClick(overlay, close);
        openModal(overlay);
    }

    // ----- Le tableau est recréé à chaque modification : on remet la sélection en place -----
    new MutationObserver(() => {
        if (!selecting) return;

        Array.from(selected).forEach(row => { if (!tbody.contains(row)) selected.delete(row); });
        decorate();
        updateBar();
    }).observe(tbody, { childList: true });

    // Un filtre ou une recherche change les lignes affichées
    document.addEventListener("input", () => { if (selecting) setTimeout(updateBar, 60); });
    document.addEventListener("change", () => { if (selecting) setTimeout(updateBar, 60); });

    // On quitte la catégorie ou la page : fin de la sélection
    new MutationObserver(() => {
        if (selecting && detail.style.display === "none") setSelecting(false);
    }).observe(detail, { attributes: true, attributeFilter: ["style"] });

    new MutationObserver(() => {
        if (selecting && !page.classList.contains("active")) setSelecting(false);
    }).observe(page, { attributes: true, attributeFilter: ["class"] });
}

if (typeof document !== "undefined") {
    try {
        start();
    } catch (error) {
        console.error("Déplacer les mots :", error);
    }
}
