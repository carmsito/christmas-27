/* =========================================================================
   Textures procédurales (aucun asset externe)
   -------------------------------------------------------------------------
   Tout est dessiné sur <canvas> : papier cadeau damassé gaufré (map +
   normal map pour les plis), nacre, flocons, halos de particules. Cela
   garde le build 100% statique et léger, tout en donnant de vraies
   matières.
   ========================================================================= */
import * as THREE from "three";

const PAPER_SIZE = 768;

/* --- petit bruit déterministe (valeur-noise lissé) ----------------------- */
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Damas baroque : treillis d'ogives relié + palmette fine à l'intérieur de
   chaque maille. Tracé en traits fins (brocart), pas en aplats. La même
   géométrie sert à la carte de couleur ET à la carte de relief (gaufrage). */
function strokePath(ctx, pts, close = false) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 3) {
    ctx.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
  }
  if (close) ctx.closePath();
  ctx.stroke();
}

// Fine palmette symétrique (feuillage), centrée en (0,0), rayon ~s.
function drawPalmette(ctx, s) {
  const half = (dir) => {
    ctx.save();
    ctx.scale(dir, 1);
    // tige + feuille principale
    ctx.beginPath();
    ctx.moveTo(0, 0.5 * s);
    ctx.bezierCurveTo(0.05 * s, 0.1 * s, 0.28 * s, 0.0, 0.34 * s, -0.4 * s);
    ctx.bezierCurveTo(0.2 * s, -0.2 * s, 0.12 * s, -0.05 * s, 0.04 * s, 0.1 * s);
    ctx.fill();
    // petite volute
    ctx.beginPath();
    ctx.moveTo(0.1 * s, 0.14 * s);
    ctx.bezierCurveTo(0.34 * s, 0.14 * s, 0.4 * s, 0.42 * s, 0.18 * s, 0.5 * s);
    ctx.bezierCurveTo(0.26 * s, 0.4 * s, 0.24 * s, 0.26 * s, 0.1 * s, 0.22 * s);
    ctx.fill();
    ctx.restore();
  };
  half(1);
  half(-1);
  // cœur / fleuron
  ctx.beginPath();
  ctx.arc(0, -0.46 * s, 0.06 * s, 0, Math.PI * 2);
  ctx.fill();
}

// Une maille d'ogive (pointed oval) centrée, demi-largeur cw, demi-hauteur ch.
function drawOgee(ctx, cw, ch) {
  ctx.beginPath();
  ctx.moveTo(0, ch);
  ctx.bezierCurveTo(-cw, ch * 0.5, -cw, -ch * 0.5, 0, -ch);
  ctx.bezierCurveTo(cw, -ch * 0.5, cw, ch * 0.5, 0, ch);
  ctx.stroke();
}

function renderDamaskField(ctx, size, style) {
  const cols = 3;
  const cw = size / cols; // largeur d'une maille
  const ch = cw * 1.18; // hauteur (maille un peu élancée)
  const rows = Math.ceil(size / ch) + 2;
  for (let r = -1; r < rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const offset = r % 2 === 0 ? 0 : cw / 2; // demi-chute
      const x = c * cw + offset + cw / 2;
      const y = r * ch + ch / 2;
      ctx.save();
      ctx.translate(x, y);
      style(ctx);
      drawOgee(ctx, cw * 0.46, ch * 0.5);
      drawPalmette(ctx, cw * 0.34);
      ctx.restore();
    }
  }
}

/* --- Carte de couleur du papier (damas or sur fond coloré) --------------- */
export function makePaperColorTexture({ base, accent }, seed = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = PAPER_SIZE;
  const ctx = c.getContext("2d");

  // Fond + léger dégradé de teinte pour éviter l'aplat
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, PAPER_SIZE, PAPER_SIZE);
  const g = ctx.createLinearGradient(0, 0, PAPER_SIZE, PAPER_SIZE);
  g.addColorStop(0, "rgba(255,255,255,0.05)");
  g.addColorStop(0.5, "rgba(0,0,0,0.0)");
  g.addColorStop(1, "rgba(0,0,0,0.12)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, PAPER_SIZE, PAPER_SIZE);

  // grain fibreux subtil
  const rnd = mulberry32(seed * 7919);
  ctx.globalAlpha = 0.04;
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? "#ffffff" : "#000000";
    ctx.fillRect(rnd() * PAPER_SIZE, rnd() * PAPER_SIZE, 1, 1);
  }
  ctx.globalAlpha = 1;

  // Motif damassé or, en deux passes (ombre portée + éclat du fil d'or)
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  renderDamaskField(ctx, PAPER_SIZE, (c2) => {
    c2.globalAlpha = 0.22;
    c2.fillStyle = "rgba(0,0,0,0.5)";
    c2.strokeStyle = "rgba(0,0,0,0.4)";
    c2.lineWidth = 3.4;
  });
  ctx.save();
  ctx.translate(-1.5, -2.5);
  renderDamaskField(ctx, PAPER_SIZE, (c2) => {
    c2.globalAlpha = 0.96;
    const grad = c2.createLinearGradient(0, -0.5 * PAPER_SIZE / 3, 0, 0.5 * PAPER_SIZE / 3);
    grad.addColorStop(0, "#fff2cf");
    grad.addColorStop(0.5, accent);
    grad.addColorStop(1, "#9a7630");
    c2.fillStyle = grad;
    c2.strokeStyle = "#f0d79a";
    c2.lineWidth = 2.1;
  });
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/* --- Normal map du papier (gaufrage du motif + plis + grain) ------------- */
export function makePaperNormalTexture(seed = 1) {
  const size = PAPER_SIZE;
  const h = document.createElement("canvas");
  h.width = h.height = size;
  const ctx = h.getContext("2d", { willReadFrequently: true });

  // Hauteur de base
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);

  // Motif légèrement en relief (gaufrage foil)
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  renderDamaskField(ctx, size, (c2) => {
    c2.globalAlpha = 1;
    c2.fillStyle = "#b4b4b4";
    c2.strokeStyle = "#cfcfcf";
    c2.lineWidth = 2.4;
  });

  // Quelques plis diagonaux (pli du pliage papier) en gradient doux
  const rnd = mulberry32(seed * 104729);
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 5; i++) {
    const y = rnd() * size;
    const grad = ctx.createLinearGradient(0, y - 8, 0, y + 8);
    grad.addColorStop(0, "#808080");
    grad.addColorStop(0.5, rnd() > 0.5 ? "#a8a8a8" : "#5a5a5a");
    grad.addColorStop(1, "#808080");
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate((rnd() - 0.5) * 0.6 + (i % 2) * Math.PI * 0.5);
    ctx.fillRect(-size, y - size / 2 - 8, size * 2, 16);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // grain fin
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 18;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);

  // Sobel -> normal
  return heightCanvasToNormal(h, 2.2);
}

/* Convertit un canvas de hauteur (niveaux de gris) en normal map THREE.     */
function heightCanvasToNormal(heightCanvas, strength = 2.0) {
  const size = heightCanvas.width;
  const sctx = heightCanvas.getContext("2d", { willReadFrequently: true });
  const src = sctx.getImageData(0, 0, size, size).data;
  const out = document.createElement("canvas");
  out.width = out.height = size;
  const octx = out.getContext("2d");
  const dst = octx.createImageData(size, size);
  const d = dst.data;
  const at = (x, y) => {
    x = (x + size) % size;
    y = (y + size) % size;
    return src[(y * size + x) * 4] / 255;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      d[i] = ((dx / len) * 0.5 + 0.5) * 255;
      d[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      d[i + 2] = (1 / len) * 0.5 * 255 + 128;
      d[i + 3] = 255;
    }
  }
  octx.putImageData(dst, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/* --- Nacre / satin subtil pour certains rubans --------------------------- */
export function makePearlTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, "#fdfbff");
  g.addColorStop(0.35, "#efe6f3");
  g.addColorStop(0.5, "#ffffff");
  g.addColorStop(0.65, "#e6eef6");
  g.addColorStop(1, "#f3ecff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/* --- Halo radial doux : neige, particules, bokeh ------------------------- */
export function makeSoftCircle(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* --- Étincelle à 4 branches (poussière magique) -------------------------- */
export function makeSparkle() {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const cx = size / 2;
  // noyau
  const core = ctx.createRadialGradient(cx, cx, 0, cx, cx, size * 0.18);
  core.addColorStop(0, "rgba(255,255,255,1)");
  core.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);
  // branches
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(255,240,205,0.9)";
  for (const ang of [0, Math.PI / 2]) {
    const g = ctx.createLinearGradient(
      cx - Math.cos(ang) * cx, cx - Math.sin(ang) * cx,
      cx + Math.cos(ang) * cx, cx + Math.sin(ang) * cx,
    );
    g.addColorStop(0, "rgba(255,240,205,0)");
    g.addColorStop(0.5, "rgba(255,248,225,0.95)");
    g.addColorStop(1, "rgba(255,240,205,0)");
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * cx, cx - Math.sin(ang) * cx);
    ctx.lineTo(cx + Math.cos(ang) * cx, cx + Math.sin(ang) * cx);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* --- Lettre sur parchemin (écriture de style) ---------------------------- */
function wrapText(ctx, text, x, y, maxW, lh) {
  const words = String(text).split(/\s+/);
  let line = "";
  let yy = y;
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

export function makeLetterTexture(title, message) {
  const w = 760, h = 1040;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // parchemin
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#f7edd6");
  bg.addColorStop(0.5, "#efe2c3");
  bg.addColorStop(1, "#e6d6b2");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.22, w / 2, h / 2, h * 0.72);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(92,60,20,0.3)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  const rnd = mulberry32(99);
  for (let i = 0; i < 480; i++) {
    ctx.fillStyle = `rgba(120,90,40,${rnd() * 0.05})`;
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, rnd() * 3 + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // bordure fine
  ctx.strokeStyle = "rgba(120,88,38,0.5)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(42, 42, w - 84, h - 84);
  ctx.strokeStyle = "rgba(120,88,38,0.3)";
  ctx.strokeRect(52, 52, w - 104, h - 104);

  ctx.textAlign = "center";
  ctx.fillStyle = "#5a3a1c";
  // titre manuscrit
  ctx.font = "76px 'Great Vibes', 'Segoe Script', cursive";
  ctx.fillText(title || "", w / 2, 170);
  // filet orné
  ctx.strokeStyle = "rgba(120,88,38,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 120, 210);
  ctx.lineTo(w / 2 + 120, 210);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, 210, 5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(120,88,38,0.7)";
  ctx.fill();

  // corps de la lettre
  ctx.fillStyle = "#4a3018";
  ctx.font = "italic 44px 'Cormorant Garamond', Georgia, serif";
  wrapText(ctx, message || "", w / 2, 320, w - 180, 62);

  // signature
  ctx.fillStyle = "#5a3a1c";
  ctx.font = "58px 'Great Vibes', 'Segoe Script', cursive";
  ctx.fillText("Joyeux Noël", w / 2, h - 110);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* --- Sol : neige légèrement granuleuse (normal map scintillante) --------- */
export function makeSnowNormal() {
  const size = 256;
  const h = document.createElement("canvas");
  h.width = h.height = size;
  const ctx = h.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(12345);
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = rnd() * 2.5 + 0.5;
    const v = 128 + (rnd() - 0.5) * 120;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = heightCanvasToNormal(h, 1.1);
  tex.repeat.set(1, 1);
  return tex;
}
