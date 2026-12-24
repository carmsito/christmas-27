/* =========================================================================
   Son procédural (WebAudio) — aucun fichier audio
   -------------------------------------------------------------------------
   Carillons cristallins à l'ouverture, accord chaleureux au final. Muet par
   défaut, activable discrètement. Tout est synthétisé : zéro asset, aucune
   dépendance externe.
   ========================================================================= */
export class Sound {
  constructor(enabled = false) {
    this.enabled = enabled;
    this.ctx = null;
    this.master = null;
  }

  _ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  setEnabled(on) {
    this.enabled = on;
    if (on) this._ensure();
  }

  _note(freq, start, dur, type = "sine", gain = 0.2) {
    const t0 = this.ctx.currentTime + start;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // Carillon ascendant à l'ouverture d'un présent
  chime(root = 523.25) {
    if (!this.enabled) return;
    this._ensure();
    if (!this.ctx) return;
    const ratios = [1, 1.25, 1.5, 2]; // majeur
    ratios.forEach((r, i) => {
      this._note(root * r, i * 0.09, 1.6 - i * 0.1, "sine", 0.16);
      this._note(root * r * 2, i * 0.09, 0.9, "triangle", 0.05);
    });
  }

  // Accord chaleureux au final
  finale(root = 392) {
    if (!this.enabled) return;
    this._ensure();
    if (!this.ctx) return;
    [1, 1.26, 1.5, 2, 2.52].forEach((r, i) => {
      this._note(root * r, i * 0.12, 3.2, "sine", 0.12);
    });
  }
}
