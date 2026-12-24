/* =========================================================================
   Interface — minimaliste et intégrée à la scène
   -------------------------------------------------------------------------
   Pas de gros panneaux : typographie soignée, compte à rebours discret,
   message en « lower-third » cinématographique (sans carte flottante),
   indicateur d'état des présents, scène finale. Le panneau de développement
   n'est créé QUE si import.meta.env.DEV (absent du build de production).
   ========================================================================= */
import { gsap } from "gsap";
import { DEV, COPY, PALETTES, GIFT_TYPES, OWNER_PASSWORD } from "./config.js";
import { store, countdownParts, isUnlockedVisually } from "./store.js";

const pad = (n) => String(n).padStart(2, "0");

/* Lit un fichier image et renvoie un dataURL JPEG redimensionné (léger pour
   localStorage). */
function fileToDataURL(file, max = 1200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width: w, height: h } = img;
      const s = Math.min(1, max / Math.max(w, h));
      w = Math.round(w * s);
      h = Math.round(h * s);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = reject;
    img.src = url;
  });
}

export class UI {
  constructor({ onDevUnlock, onDevReset, onDevOpenAll, onSoundToggle, giftCount, giftMeta = [], giftDefs = [] }) {
    this.el = {
      loader: document.getElementById("loader"),
      top: document.getElementById("top"),
      countdown: document.getElementById("countdown"),
      header: document.getElementById("header"),
      title: document.getElementById("title"),
      cdDays: document.getElementById("cd-days"),
      cdHours: document.getElementById("cd-hours"),
      cdMins: document.getElementById("cd-mins"),
      cdSecs: document.getElementById("cd-secs"),
      caption: document.getElementById("caption"),
      capTitle: document.getElementById("caption-title"),
      capMessage: document.getElementById("caption-message"),
      capHint: document.getElementById("caption-hint"),
      finale: document.getElementById("finale"),
      finaleTitle: document.getElementById("finale-title"),
      finaleSub: document.getElementById("finale-sub"),
      progress: document.getElementById("progress"),
      hint: document.getElementById("hint"),
    };
    this.callbacks = { onDevUnlock, onDevReset, onDevOpenAll, onSoundToggle };
    this.giftMeta = giftMeta;
    this.giftDefs = giftDefs;

    this.el.title.textContent = COPY.title;
    this.el.finaleTitle.textContent = COPY.finaleTitle;
    this.el.finaleSub.textContent = COPY.finaleSub;

    this._buildProgress(giftCount);
    this._buildSoundToggle();
    this._buildPrivate();
    this._buildHotspot();
    if (DEV) this._buildDevButton();
  }

  /* --------------------------------------------------- état / progress */
  _buildProgress(n) {
    this.markers = [];
    for (let i = 0; i < n; i++) {
      const m = document.createElement("span");
      m.className = "marker";
      this.el.progress.appendChild(m);
      this.markers.push(m);
    }
  }
  setOpened(indices) {
    this.markers.forEach((m, i) => m.classList.toggle("on", indices.includes(i)));
  }

  /* --------------------------------------------------------- loader */
  hideLoader() {
    gsap.to(this.el.loader, {
      autoAlpha: 0, duration: 0.8, ease: "power2.out",
      onComplete: () => (this.el.loader.style.display = "none"),
    });
  }

  /* ------------------------------------------------------ compte à rebours */
  updateCountdown() {
    const unlocked = isUnlockedVisually();
    this.el.countdown.hidden = unlocked;
    this.el.header.hidden = !unlocked;
    if (unlocked) {
      this.el.header.querySelector(".header-main").textContent = COPY.unlockedTitle;
      this.el.header.querySelector(".header-sub").textContent = COPY.unlockedSub;
    } else {
      const p = countdownParts();
      this.el.cdDays.textContent = pad(p.days);
      this.el.cdHours.textContent = pad(p.hours);
      this.el.cdMins.textContent = pad(p.mins);
      this.el.cdSecs.textContent = pad(p.secs);
    }
  }

  showHeader() {
    this.updateCountdown();
    if (this._headerShown) return;
    this._headerShown = true;
    gsap.killTweensOf(this.el.top);
    gsap.fromTo(this.el.top, { autoAlpha: 0, y: -12 }, { autoAlpha: 1, y: 0, duration: 1, ease: "power2.out", overwrite: true });
  }

  // Rebascule entête/compte à rebours après un changement d'état (ex. visiteur)
  refreshLock() {
    this._headerShown = false;
    gsap.killTweensOf(this.el.top);
    gsap.set(this.el.top, { autoAlpha: 1, y: 0 });
    this.updateCountdown();
  }
  hideHeader() {
    this._headerShown = false;
    gsap.killTweensOf(this.el.top);
    gsap.to(this.el.top, { autoAlpha: 0, y: -12, duration: 0.5, ease: "power2.in", overwrite: true });
  }

  revealTitle() {
    gsap.killTweensOf(this.el.top);
    gsap.set(this.el.top, { autoAlpha: 1, y: 0 });
    this._headerShown = true;
    gsap.fromTo(
      this.el.title,
      { autoAlpha: 0, y: 16, letterSpacing: "0.5em" },
      { autoAlpha: 1, y: 0, letterSpacing: "0.22em", duration: 1.6, ease: "power3.out" },
    );
    // sous-ligne compte à rebours / header
    this.updateCountdown();
    if (!isUnlockedVisually()) {
      this.el.countdown.hidden = false;
      gsap.fromTo(this.el.countdown, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1, delay: 0.4 });
    } else {
      this.showHeader();
    }
  }

  /* ------------------------------------------- message (lower-third) */
  showMessage(cfg, worldPos) {
    this.el.capTitle.textContent = cfg.title;
    this.el.capMessage.textContent = cfg.message;
    this.el.caption.hidden = false;
    const tl = gsap.timeline();
    tl.fromTo(this.el.caption, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0)
      .fromTo(this.el.capTitle, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 1.1, ease: "power3.out" }, 0.1)
      .fromTo(this.el.capMessage, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 1.1, ease: "power3.out" }, 0.35)
      .fromTo(this.el.capHint, { autoAlpha: 0 }, { autoAlpha: 0.75, duration: 1, ease: "power1.out" }, 1.1);
  }
  hideMessage() {
    gsap.to(this.el.caption, {
      autoAlpha: 0, duration: 0.5, ease: "power2.in",
      onComplete: () => (this.el.caption.hidden = true),
    });
  }

  /* ----------------------------------------------------------- final */
  revealFinale() {
    this.el.finale.hidden = false;
    gsap.timeline()
      .fromTo(this.el.finale, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1 }, 0)
      .fromTo(this.el.finaleTitle, { autoAlpha: 0, y: 30, letterSpacing: "0.6em" },
        { autoAlpha: 1, y: 0, letterSpacing: "0.24em", duration: 2, ease: "power3.out" }, 0.2)
      .fromTo(this.el.finaleSub, { autoAlpha: 0, y: 16 }, { autoAlpha: 0.85, y: 0, duration: 1.4, ease: "power2.out" }, 0.9);
  }
  hideFinale() {
    gsap.to(this.el.finale, {
      autoAlpha: 0, duration: 0.6,
      onComplete: () => (this.el.finale.hidden = true),
    });
  }

  flashHint(text) {
    this.el.hint.textContent = text;
    gsap.killTweensOf(this.el.hint);
    gsap.fromTo(this.el.hint, { autoAlpha: 0, y: 10 },
      { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" });
    gsap.to(this.el.hint, { autoAlpha: 0, duration: 0.5, delay: 2.2, ease: "power2.in" });
  }

  /* ----------------------------------------------- son (discret) */
  _buildSoundToggle() {
    const btn = document.createElement("button");
    btn.id = "sound-toggle";
    btn.setAttribute("aria-label", "Activer le son");
    btn.classList.toggle("on", store.getSound());
    btn.innerHTML = `<span class="snd-bar"></span><span class="snd-bar"></span><span class="snd-bar"></span>`;
    btn.addEventListener("click", () => {
      const on = !store.getSound();
      store.setSound(on);
      btn.classList.toggle("on", on);
      this.callbacks.onSoundToggle?.(on);
      this.flashHint(on ? "Son activé" : "Son coupé");
    });
    document.body.appendChild(btn);
  }

  /* -------------------------------- espace privé (mot de passe) */
  _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  _newDef() {
    return {
      id: "g" + Date.now().toString(36) + Math.floor(Math.random() * 999),
      type: "letter", palette: (this.workDefs?.length || 0) % PALETTES.length,
      title: "Nouveau présent", message: "", letter: "", image: null,
    };
  }

  // Zone invisible en haut à droite : appui long (650 ms) -> espace privé.
  _buildHotspot() {
    const hs = document.createElement("div");
    hs.id = "atelier-hotspot";
    hs.setAttribute("aria-hidden", "true");
    document.body.appendChild(hs);
    let timer = null;
    const start = () => { clearTimeout(timer); timer = setTimeout(() => this.openPrivate(), 650); };
    const cancel = () => clearTimeout(timer);
    hs.addEventListener("pointerdown", start);
    hs.addEventListener("pointerup", cancel);
    hs.addEventListener("pointerleave", cancel);
    hs.addEventListener("pointercancel", cancel);
  }

  _buildDevButton() {
    const btn = document.createElement("button");
    btn.id = "dev-open";
    btn.textContent = "privé";
    btn.addEventListener("click", () => this.openPrivate());
    document.body.appendChild(btn);
  }

  _buildPrivate() {
    const wrap = document.createElement("div");
    wrap.id = "atelier";
    wrap.hidden = true;
    wrap.innerHTML = `<div class="atl-panel"></div>`;
    document.body.appendChild(wrap);
    this.el.atelier = wrap;
    this.el.atelierPanel = wrap.querySelector(".atl-panel");
    wrap.addEventListener("pointerdown", (e) => { if (e.target === wrap) wrap.hidden = true; });
  }

  // Exporte la config (textes + images embarquées) en un fichier à publier.
  _exportConfig() {
    const gifts = this.workDefs.map((d) => ({
      id: d.id,
      type: d.type,
      palette: d.palette ?? 0,
      title: d.title || "",
      message: d.message || "",
      letter: d.letter || "",
      image: store.getImage(d.id) || d.image || null,
    }));
    const json = JSON.stringify({ gifts }, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gifts-config.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this.flashHint("Exporté : envoie gifts-config.json pour le publier");
  }

  openPrivate() {
    if (!this.el.atelier) return;
    this.el.atelier.hidden = false;
    if (store.getOwner()) this._renderManager();
    else this._renderGate();
  }

  _renderGate() {
    const p = this.el.atelierPanel;
    p.innerHTML = `
      <p class="atl-title">Espace privé</p>
      <p class="atl-intro">Entre le mot de passe pour préparer les présents.</p>
      <input id="atl-pass" type="password" class="atl-input" placeholder="Mot de passe" autocomplete="off">
      <div class="atl-actions">
        <button class="atl-btn atl-apply" id="atl-enter" type="button">Entrer</button>
        <button class="atl-btn atl-close" id="atl-close" type="button">Fermer</button>
      </div>`;
    const input = p.querySelector("#atl-pass");
    const enter = () => {
      if (input.value === OWNER_PASSWORD) { store.setOwner(true); this._renderManager(); }
      else { input.value = ""; this.flashHint("Mot de passe incorrect"); }
    };
    p.querySelector("#atl-enter").addEventListener("click", enter);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") enter(); });
    p.querySelector("#atl-close").addEventListener("click", () => (this.el.atelier.hidden = true));
    setTimeout(() => input.focus(), 30);
  }

  _renderManager() {
    this.workDefs = this.workDefs || JSON.parse(JSON.stringify(this.giftDefs));
    const p = this.el.atelierPanel;
    const typeOpts = (sel) => GIFT_TYPES.map((t) => `<option value="${t.value}" ${t.value === sel ? "selected" : ""}>${t.label}</option>`).join("");
    const palOpts = (sel) => PALETTES.map((pl, i) => `<option value="${i}" ${i === (sel ?? 0) ? "selected" : ""}>${pl.name}</option>`).join("");
    const rows = this.workDefs.map((d, i) => `
      <div class="gm-row" data-i="${i}">
        <div class="gm-head">
          <span class="gm-num">${i + 1}</span>
          <input class="atl-input gm-f gm-title" data-k="title" value="${this._esc(d.title)}" placeholder="Titre">
          <button class="gm-del" data-i="${i}" type="button" title="Supprimer">✕</button>
        </div>
        <div class="gm-grid">
          <label class="gm-lab">Révélation<select class="atl-input gm-f gm-type" data-k="type">${typeOpts(d.type)}</select></label>
          <label class="gm-lab">Emballage<select class="atl-input gm-f gm-pal" data-k="palette">${palOpts(d.palette)}</select></label>
        </div>
        <textarea class="atl-input gm-f gm-msg" data-k="message" rows="2" placeholder="Message affiché à l'ouverture">${this._esc(d.message)}</textarea>
        <textarea class="atl-input gm-f gm-letter" data-k="letter" rows="3" placeholder="Texte de la lettre…" ${d.type === "letter" ? "" : "hidden"}>${this._esc(d.letter || "")}</textarea>
        <div class="gm-img" ${d.type === "photo" ? "" : "hidden"}>
          <div class="atl-thumb gm-thumb" data-id="${d.id}"></div>
          <label class="atl-pick">Choisir une image<input type="file" accept="image/*" hidden></label>
          <button class="atl-clear gm-imgclear" type="button">Retirer</button>
        </div>
      </div>`).join("");
    p.innerHTML = `
      <p class="atl-title">Préparer les présents</p>
      <p class="atl-intro">Pour chaque présent, choisis la <b>Révélation</b> : « Photo » fait apparaître le téléversement d'image, « Lettre » un parchemin à écrire. Puis enregistre.</p>
      <div class="gm-list">${rows}</div>
      <button class="atl-btn gm-add" id="gm-add" type="button">+ Ajouter un présent</button>
      <button class="atl-btn gm-add" id="gm-export" type="button">Exporter pour publier (visible par tous)</button>
      <p class="dev-note" style="margin-top:0">« Enregistrer » ne vaut que sur CET appareil. Pour que le destinataire voie tes présents, <b>exporte</b> le fichier et fais-le publier sur le site.</p>
      <div class="gm-tools">
        <label class="dev-row"><input type="checkbox" id="gm-visitor"> Simuler un visiteur (présents verrouillés)</label>
        <label class="dev-row"><input type="checkbox" id="gm-preview"> Aperçu « c'est Noël »</label>
        <button class="atl-btn gm-mini" id="gm-openall" type="button">Tout ouvrir</button>
        <button class="atl-btn gm-mini" id="gm-resetopen" type="button">Refermer</button>
        <button class="atl-btn gm-mini" id="gm-logout" type="button">Quitter le privé</button>
      </div>
      <div class="atl-actions">
        <button class="atl-btn atl-apply" id="gm-save" type="button">Enregistrer &amp; recharger</button>
        <button class="atl-btn atl-close" id="gm-close" type="button">Fermer</button>
      </div>
      <p class="dev-note">Le verrouillage avant Noël est côté client : il n'empêche pas un visiteur déterminé de lire les messages ou d'avancer son horloge.</p>`;
    this._wireManager(p);
  }

  _wireManager(p) {
    // édition des champs
    p.querySelectorAll(".gm-row").forEach((row) => {
      const i = +row.dataset.i;
      row.querySelectorAll(".gm-f").forEach((f) => {
        const k = f.dataset.k;
        const onEdit = () => {
          this.workDefs[i][k] = k === "palette" ? +f.value : f.value;
          if (k === "type") this._renderManager(); // montre/cache lettre & image
        };
        f.addEventListener("input", onEdit);
        if (f.tagName === "SELECT") f.addEventListener("change", onEdit);
      });
      const del = row.querySelector(".gm-del");
      del.addEventListener("click", () => {
        if (this.workDefs.length <= 1) { this.flashHint("Au moins un présent"); return; }
        this.workDefs.splice(i, 1);
        this._renderManager();
      });
      // image (type photo)
      const thumb = row.querySelector(".gm-thumb");
      if (thumb) {
        const id = thumb.dataset.id;
        const cur = store.getImage(id);
        if (cur) thumb.style.backgroundImage = `url(${cur})`;
        const input = row.querySelector(".gm-img input[type=file]");
        input.addEventListener("change", async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            const url = await fileToDataURL(file);
            store.setImage(id, url);
            thumb.style.backgroundImage = `url(${url})`;
          } catch { this.flashHint("Image illisible"); }
        });
        row.querySelector(".gm-imgclear").addEventListener("click", () => {
          store.clearImage(id);
          thumb.style.backgroundImage = "";
        });
      }
    });
    p.querySelector("#gm-add").addEventListener("click", () => { this.workDefs.push(this._newDef()); this._renderManager(); });
    p.querySelector("#gm-export").addEventListener("click", () => this._exportConfig());
    const visitor = p.querySelector("#gm-visitor");
    visitor.checked = store.getPreviewLocked();
    visitor.addEventListener("change", (e) => {
      this.callbacks.onVisitorPreview?.(e.target.checked);
      this.el.atelier.hidden = true; // ferme le panneau pour tester tout de suite
    });
    const preview = p.querySelector("#gm-preview");
    preview.checked = store.getDevUnlock();
    preview.addEventListener("change", (e) => this.callbacks.onDevUnlock?.(e.target.checked));
    p.querySelector("#gm-openall").addEventListener("click", () => this.callbacks.onDevOpenAll?.());
    p.querySelector("#gm-resetopen").addEventListener("click", () => this.callbacks.onDevReset?.());
    p.querySelector("#gm-logout").addEventListener("click", () => {
      store.setOwner(false);
      store.setPreviewLocked(false);
      this.workDefs = null;
      this.el.atelier.hidden = true;
      this.refreshLock();
      this.flashHint("Mode visiteur");
    });
    p.querySelector("#gm-save").addEventListener("click", () => {
      store.setGiftDefs(this.workDefs);
      location.reload();
    });
    p.querySelector("#gm-close").addEventListener("click", () => (this.el.atelier.hidden = true));
  }
}
