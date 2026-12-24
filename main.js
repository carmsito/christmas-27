import * as THREE from "three";

/* =========================================================================
   Configuration des 3 cadeaux (personnalise librement couleurs / messages)
   ========================================================================= */
const GIFTS = [
  {
    box: 0xe63946, ribbon: 0xffd166, glow: 0xffd166,
    reveal: "star", emoji: "⭐",
    title: "Une étoile pour toi",
    message: "Que cette étoile illumine tout ton Noël ✨",
  },
  {
    box: 0x2a9d8f, ribbon: 0xffffff, glow: 0xff5d8f,
    reveal: "heart", emoji: "❤️",
    title: "Avec tout mon cœur",
    message: "Joyeux Noël, du fond du cœur ❤️",
  },
  {
    box: 0x4361ee, ribbon: 0xffd166, glow: 0x64dfff,
    reveal: "gem", emoji: "💎",
    title: "Un petit trésor",
    message: "Parce que tu es précieux(se) 💎",
  },
];

/* Cible : 25 décembre 00:00 heure de Paris (CET = UTC+1 en hiver). */
function getTargetDate() {
  const now = new Date();
  const year = now.getUTCFullYear();
  // 25 déc. 00:00 Paris == 24 déc. 23:00 UTC
  let target = new Date(Date.UTC(year, 11, 24, 23, 0, 0));
  if (now.getTime() >= target.getTime()) {
    target = new Date(Date.UTC(year + 1, 11, 24, 23, 0, 0));
  }
  return target;
}
const TARGET = getTargetDate();

/* =========================================================================
   Persistance (localStorage)
   ========================================================================= */
const KEY_OPENED = "xmas27.opened";
const KEY_UNLOCK = "xmas27.testUnlock";

const store = {
  getOpened() {
    try { return JSON.parse(localStorage.getItem(KEY_OPENED)) || []; }
    catch { return []; }
  },
  addOpened(i) {
    const a = store.getOpened();
    if (!a.includes(i)) { a.push(i); localStorage.setItem(KEY_OPENED, JSON.stringify(a)); }
  },
  resetOpened() { localStorage.removeItem(KEY_OPENED); },
  getTestUnlock() { return localStorage.getItem(KEY_UNLOCK) === "1"; },
  setTestUnlock(v) { v ? localStorage.setItem(KEY_UNLOCK, "1") : localStorage.removeItem(KEY_UNLOCK); },
};

/* MODE TEST — tant que true, on peut ouvrir les cadeaux même avant minuit
   (le compte à rebours reste affiché, il ne bloque juste pas l'ouverture).
   Passe-le à false pour la vraie mise en ligne de Noël. */
const TEST_MODE = true;

function timeReached() {
  return Date.now() >= TARGET.getTime();
}
// Les cadeaux sont-ils ouvrables ? (en mode test, le compteur ne bloque pas)
function canOpen() {
  return TEST_MODE || store.getTestUnlock() || timeReached();
}
// Affiche-t-on l'entête « C'est Noël » à la place du compte à rebours ?
function showChristmasHeader() {
  return store.getTestUnlock() || timeReached();
}

/* =========================================================================
   Scène Three.js
   ========================================================================= */
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);

/* Cadre la caméra pour que les 3 cadeaux tiennent à l'écran (portrait compris). */
function frameCamera() {
  const fov = (camera.fov * Math.PI) / 180;
  const fitH = 4.6;
  const fitW = 6.6;
  const distH = fitH / 2 / Math.tan(fov / 2);
  const hFov = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect);
  const distW = fitW / 2 / Math.tan(hFov / 2);
  const dist = Math.max(distH, distW) * 1.05;
  camera.position.set(0, 2.5, dist);
  camera.lookAt(0, 0.45, 0);
}
frameCamera();

/* ---------- Lumières ---------- */
scene.add(new THREE.HemisphereLight(0x5b6bb5, 0x0a0c1e, 0.9));
const ambient = new THREE.AmbientLight(0xffffff, 0.25);
scene.add(ambient);

const moon = new THREE.DirectionalLight(0xcfe0ff, 1.4);
moon.position.set(4, 8, 5);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.near = 0.5;
moon.shadow.camera.far = 30;
moon.shadow.camera.left = -7;
moon.shadow.camera.right = 7;
moon.shadow.camera.top = 7;
moon.shadow.camera.bottom = -7;
moon.shadow.bias = -0.0005;
scene.add(moon);

const warm = new THREE.PointLight(0xffb66b, 0.6, 20, 2);
warm.position.set(-3, 3, 4);
scene.add(warm);

/* ---------- Sol enneigé ---------- */
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(16, 48),
  new THREE.MeshStandardMaterial({ color: 0xdfe8ff, roughness: 1, metalness: 0 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* =========================================================================
   Textures utilitaires
   ========================================================================= */
function makeCircleTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.5, "rgba(255,255,255,0.75)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const circleTex = makeCircleTexture();

/* ---------- Étoiles de fond ---------- */
(function addStars() {
  const N = 260;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 30 + Math.random() * 20;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.55; // surtout en hauteur
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) + 4;
    pos[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff, size: 0.35, map: circleTex,
    transparent: true, opacity: 0.9, depthWrite: false,
  });
  scene.add(new THREE.Points(geo, mat));
})();

/* ---------- Neige ---------- */
const snow = (function createSnow() {
  const N = 420;
  const pos = new Float32Array(N * 3);
  const speed = new Float32Array(N);
  const sway = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 24;
    pos[i * 3 + 1] = Math.random() * 16;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 20 - 2;
    speed[i] = 0.4 + Math.random() * 0.9;
    sway[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff, size: 0.14, map: circleTex,
    transparent: true, opacity: 0.85, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.userData = { speed, sway };
  scene.add(points);
  return points;
})();

/* =========================================================================
   Formes des "trésors" révélés
   ========================================================================= */
function createStarShape(outer = 0.5, inner = 0.22, pts = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < pts * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createHeartShape() {
  const s = new THREE.Shape();
  const k = 0.012;
  s.moveTo(25 * k, 25 * k);
  s.bezierCurveTo(25 * k, 25 * k, 20 * k, 0, 0, 0);
  s.bezierCurveTo(-30 * k, 0, -30 * k, 35 * k, -30 * k, 35 * k);
  s.bezierCurveTo(-30 * k, 55 * k, -10 * k, 77 * k, 25 * k, 95 * k);
  s.bezierCurveTo(60 * k, 77 * k, 80 * k, 55 * k, 80 * k, 35 * k);
  s.bezierCurveTo(80 * k, 35 * k, 80 * k, 0, 50 * k, 0);
  s.bezierCurveTo(35 * k, 0, 25 * k, 25 * k, 25 * k, 25 * k);
  return s;
}

function createReveal(type, color) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.55,
    metalness: 0.35, roughness: 0.25, flatShading: type === "gem",
  });

  let geo;
  if (type === "star") {
    geo = new THREE.ExtrudeGeometry(createStarShape(), {
      depth: 0.18, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, steps: 1,
    });
  } else if (type === "heart") {
    geo = new THREE.ExtrudeGeometry(createHeartShape(), {
      depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, steps: 1,
    });
  } else {
    geo = new THREE.IcosahedronGeometry(0.42, 0);
  }
  geo.center();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  if (type === "heart") mesh.rotation.z = Math.PI; // pointe vers le bas
  group.add(mesh);

  const light = new THREE.PointLight(color, 0, 6, 2);
  group.add(light);

  group.userData = { mesh, light, mat };
  return group;
}

/* =========================================================================
   Construction d'un cadeau
   ========================================================================= */
function createBow(color) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 });
  const loop = new THREE.TorusGeometry(0.16, 0.055, 10, 20);
  const l1 = new THREE.Mesh(loop, m);
  l1.position.x = -0.15; l1.rotation.y = 0.5; l1.scale.set(1, 1.4, 1);
  const l2 = new THREE.Mesh(loop, m);
  l2.position.x = 0.15; l2.rotation.y = -0.5; l2.scale.set(1, 1.4, 1);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 14), m);
  g.add(l1, l2, knot);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

const BW = 1.2, BH = 1.0, BD = 1.2;     // dimensions du corps
const LID_Y = BH + 0.14;                 // hauteur du couvercle fermé

function createGift(i) {
  const cfg = GIFTS[i];
  const group = new THREE.Group();
  group.position.x = (i - 1) * 2.2;

  const boxMat = new THREE.MeshStandardMaterial({ color: cfg.box, roughness: 0.55, metalness: 0.12 });
  const ribMat = new THREE.MeshStandardMaterial({ color: cfg.ribbon, roughness: 0.4, metalness: 0.3 });

  // Corps
  const body = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, BD), boxMat);
  body.position.y = BH / 2;
  body.castShadow = true; body.receiveShadow = true;
  group.add(body);

  // Rubans du corps
  const rb1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, BH + 0.02, BD + 0.02), ribMat);
  rb1.position.y = BH / 2;
  const rb2 = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.02, BH + 0.02, 0.18), ribMat);
  rb2.position.y = BH / 2;
  group.add(rb1, rb2);

  // Couvercle (groupe pour l'animer)
  const lid = new THREE.Group();
  const lidBox = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.12, 0.28, BD + 0.12), boxMat.clone());
  lidBox.castShadow = true;
  const lrb1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, BD + 0.14), ribMat.clone());
  const lrb2 = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.14, 0.3, 0.2), ribMat.clone());
  const bow = createBow(cfg.ribbon);
  bow.position.y = 0.22;
  lid.add(lidBox, lrb1, lrb2, bow);
  lid.position.y = LID_Y;
  group.add(lid);

  // Trésor caché
  const reveal = createReveal(cfg.reveal, cfg.glow);
  reveal.position.y = 0.55;
  reveal.scale.setScalar(0.001);
  reveal.visible = false;
  group.add(reveal);

  group.userData = {
    index: i, cfg, lid, reveal,
    status: "closed",   // closed | opening | open
    t: 0,               // progression de l'ouverture [0..1]
    shakeT: -1,         // animation de "secousse" si verrouillé
  };
  scene.add(group);
  return group;
}

const gifts = [0, 1, 2].map(createGift);

/* =========================================================================
   Confettis (un système de particules par cadeau)
   ========================================================================= */
function createConfetti(x) {
  const N = 130;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const mat = new THREE.PointsMaterial({
    size: 0.16, map: circleTex, vertexColors: true,
    transparent: true, depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.position.set(x, 0, 0);
  points.visible = false;
  points.userData = { N, vel: new Float32Array(N * 3), life: 0, active: false };
  scene.add(points);
  return points;
}
const confettis = gifts.map((g) => createConfetti(g.position.x));
const PALETTE = [0xffd166, 0xff5d73, 0x4cc9f0, 0x80ed99, 0xf72585, 0xffffff];

function burstConfetti(i) {
  const p = confettis[i];
  const pos = p.geometry.attributes.position.array;
  const col = p.geometry.attributes.color.array;
  const vel = p.userData.vel;
  const c = new THREE.Color();
  for (let k = 0; k < p.userData.N; k++) {
    pos[k * 3] = (Math.random() - 0.5) * 0.3;
    pos[k * 3 + 1] = LID_Y + (Math.random() - 0.5) * 0.3;
    pos[k * 3 + 2] = (Math.random() - 0.5) * 0.3;
    const ang = Math.random() * Math.PI * 2;
    const spread = 0.6 + Math.random() * 1.6;
    vel[k * 3] = Math.cos(ang) * spread;
    vel[k * 3 + 1] = 2.5 + Math.random() * 2.8;
    vel[k * 3 + 2] = Math.sin(ang) * spread;
    c.set(PALETTE[(Math.random() * PALETTE.length) | 0]);
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  p.geometry.attributes.position.needsUpdate = true;
  p.geometry.attributes.color.needsUpdate = true;
  p.userData.life = 0;
  p.userData.active = true;
  p.material.opacity = 1;
  p.visible = true;
}

function updateConfetti(p, dt) {
  if (!p.userData.active) return;
  const pos = p.geometry.attributes.position.array;
  const vel = p.userData.vel;
  for (let k = 0; k < p.userData.N; k++) {
    vel[k * 3 + 1] -= 4.5 * dt; // gravité
    pos[k * 3] += vel[k * 3] * dt;
    pos[k * 3 + 1] += vel[k * 3 + 1] * dt;
    pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
  }
  p.geometry.attributes.position.needsUpdate = true;
  p.userData.life += dt;
  if (p.userData.life > 1.6) p.material.opacity = Math.max(0, 1 - (p.userData.life - 1.6) / 1.2);
  if (p.userData.life > 2.8) { p.userData.active = false; p.visible = false; }
}

/* =========================================================================
   Ouverture / fermeture des cadeaux
   ========================================================================= */
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/* Place le cadeau dans l'état "ouvert" final (sans animation). */
function setOpenedInstant(gift) {
  const u = gift.userData;
  u.status = "open";
  u.t = 1;
  u.lid.visible = false;
  const r = gift.userData.reveal;
  r.visible = true;
  r.scale.setScalar(1);
  r.position.y = 1.9;
  r.userData.light.intensity = 1.6;
}

function closeGift(gift) {
  const u = gift.userData;
  u.status = "closed";
  u.t = 0;
  u.shakeT = -1;
  gift.position.x = (u.index - 1) * 2.2;
  gift.rotation.z = 0;
  // couvercle
  u.lid.visible = true;
  u.lid.position.set(0, LID_Y, 0);
  u.lid.rotation.set(0, 0, 0);
  // trésor
  const r = u.reveal;
  r.visible = false;
  r.scale.setScalar(0.001);
  r.position.y = 0.55;
  r.userData.light.intensity = 0;
}

function openGift(gift) {
  const u = gift.userData;
  if (u.status === "open") { showCard(u.cfg); return; }
  if (u.status === "opening") return;
  u.status = "opening";
  u.t = 0;
  u.reveal.visible = true;
  burstConfetti(u.index);
  store.addOpened(u.index);
  if (navigator.vibrate) navigator.vibrate(35);
}

/* Avance l'animation d'ouverture (appelée dans la boucle). */
function updateOpening(gift, dt, time) {
  const u = gift.userData;

  if (u.status === "opening") {
    u.t = Math.min(1, u.t + dt / 1.5);
    const e = easeOutCubic(u.t);

    // Couvercle qui s'envole
    u.lid.position.y = LID_Y + e * 4;
    u.lid.position.z = -e * 1.6;
    u.lid.rotation.x = e * Math.PI * 1.1;
    u.lid.rotation.z = e * 0.7;

    // Trésor qui monte et grandit
    const rt = Math.max(0, (u.t - 0.15) / 0.85);
    u.reveal.scale.setScalar(Math.max(0.001, easeOutBack(Math.min(1, rt))));
    u.reveal.position.y = 0.55 + easeOutCubic(Math.min(1, rt)) * 1.35;
    u.reveal.userData.light.intensity = Math.min(1, rt) * 1.6;

    if (u.t >= 1) {
      u.status = "open";
      u.lid.visible = false;
      showCard(u.cfg);
      checkAllDone();
    }
  }

  // Flottement / rotation du trésor une fois ouvert
  if (u.status === "open") {
    const r = u.reveal;
    r.userData.mesh.rotation.y += dt * 0.9;
    r.position.y = 1.9 + Math.sin(time * 2 + u.index) * 0.08;
    r.userData.light.intensity = 1.4 + Math.sin(time * 3 + u.index) * 0.4;
  }

  // Secousse si verrouillé
  if (u.shakeT >= 0) {
    u.shakeT += dt;
    const k = 1 - u.shakeT / 0.5;
    if (k <= 0) {
      u.shakeT = -1;
      gift.position.x = (u.index - 1) * 2.2;
      gift.rotation.z = 0;
    } else {
      gift.position.x = (u.index - 1) * 2.2 + Math.sin(u.shakeT * 50) * 0.12 * k;
      gift.rotation.z = Math.sin(u.shakeT * 45) * 0.06 * k;
    }
  }

  // Léger flottement des cadeaux fermés
  if (u.status === "closed" && u.shakeT < 0) {
    gift.position.y = Math.sin(time * 1.5 + u.index * 1.3) * 0.04;
  }
}

/* =========================================================================
   Interface (DOM)
   ========================================================================= */
const ui = {
  loading: document.getElementById("loading"),
  countdown: document.getElementById("countdown"),
  unlockedBanner: document.getElementById("unlocked-banner"),
  days: document.getElementById("cd-days"),
  hours: document.getElementById("cd-hours"),
  mins: document.getElementById("cd-mins"),
  secs: document.getElementById("cd-secs"),
  card: document.getElementById("card"),
  cardEmoji: document.getElementById("card-emoji"),
  cardTitle: document.getElementById("card-title"),
  cardMessage: document.getElementById("card-message"),
  cardClose: document.getElementById("card-close"),
  toast: document.getElementById("toast"),
  allDone: document.getElementById("allDone"),
  testToggle: document.getElementById("test-toggle"),
  testPanel: document.getElementById("test-panel"),
  testUnlock: document.getElementById("test-unlock"),
  testReset: document.getElementById("test-reset"),
};

function pad(n) { return String(n).padStart(2, "0"); }

function updateCountdown() {
  const unlocked = showChristmasHeader();
  if (unlocked) {
    ui.countdown.hidden = true;
    ui.unlockedBanner.hidden = false;
    return;
  }
  ui.countdown.hidden = false;
  ui.unlockedBanner.hidden = true;

  let diff = Math.max(0, TARGET.getTime() - Date.now());
  const d = Math.floor(diff / 86400000); diff -= d * 86400000;
  const h = Math.floor(diff / 3600000); diff -= h * 3600000;
  const m = Math.floor(diff / 60000); diff -= m * 60000;
  const s = Math.floor(diff / 1000);
  ui.days.textContent = pad(d);
  ui.hours.textContent = pad(h);
  ui.mins.textContent = pad(m);
  ui.secs.textContent = pad(s);
}

let toastTimer;
function showToast(msg) {
  ui.toast.textContent = msg;
  ui.toast.hidden = false;
  requestAnimationFrame(() => ui.toast.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    ui.toast.classList.remove("show");
    setTimeout(() => (ui.toast.hidden = true), 300);
  }, 2200);
}

function showCard(cfg) {
  ui.cardEmoji.textContent = cfg.emoji;
  ui.cardTitle.textContent = cfg.title;
  ui.cardMessage.textContent = cfg.message;
  ui.card.hidden = false;
  requestAnimationFrame(() => ui.card.classList.add("show"));
}
function hideCard() {
  ui.card.classList.remove("show");
  setTimeout(() => (ui.card.hidden = true), 350);
}

function checkAllDone() {
  if (gifts.every((g) => g.userData.status === "open")) {
    setTimeout(() => (ui.allDone.hidden = false), 400);
  }
}

/* =========================================================================
   Interactions (tap sur un cadeau)
   ========================================================================= */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downX = 0, downY = 0;

canvas.addEventListener("pointerdown", (e) => { downX = e.clientX; downY = e.clientY; });

canvas.addEventListener("pointerup", (e) => {
  // Ignore les glissements (on ne veut que les "taps")
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 12) return;

  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const hits = raycaster.intersectObjects(gifts, true);
  if (!hits.length) return;

  // Remonte jusqu'au groupe-cadeau
  let obj = hits[0].object;
  while (obj && obj.userData.index === undefined) obj = obj.parent;
  if (!obj) return;

  const gift = obj;
  if (gift.userData.status === "open") { showCard(gift.userData.cfg); return; }

  if (canOpen()) {
    openGift(gift);
  } else {
    gift.userData.shakeT = 0;
    if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
    showToast("Patience… rendez-vous à minuit 🎅");
  }
});

ui.cardClose.addEventListener("click", hideCard);

/* ---------- Panneau de test ---------- */
ui.testToggle.addEventListener("click", () => ui.testPanel.classList.toggle("open"));

ui.testUnlock.checked = store.getTestUnlock();
ui.testUnlock.addEventListener("change", (e) => {
  store.setTestUnlock(e.target.checked);
  updateCountdown();
  showToast(e.target.checked ? "Cadeaux déverrouillés (test)" : "Verrouillage rétabli");
});

ui.testReset.addEventListener("click", () => {
  store.resetOpened();
  gifts.forEach(closeGift);
  confettis.forEach((p) => { p.userData.active = false; p.visible = false; });
  ui.allDone.hidden = true;
  hideCard();
  showToast("Cadeaux réinitialisés ↺");
});

/* =========================================================================
   État initial : rouvre les cadeaux déjà ouverts (persistance)
   ========================================================================= */
store.getOpened().forEach((i) => { if (gifts[i]) setOpenedInstant(gifts[i]); });
updateCountdown();
checkAllDone();
setInterval(updateCountdown, 1000);

/* =========================================================================
   Boucle de rendu
   ========================================================================= */
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  // Neige
  const sp = snow.geometry.attributes.position.array;
  const spd = snow.userData.speed;
  const swy = snow.userData.sway;
  for (let i = 0; i < spd.length; i++) {
    sp[i * 3 + 1] -= spd[i] * dt;
    sp[i * 3] += Math.sin(time + swy[i]) * 0.12 * dt;
    if (sp[i * 3 + 1] < -0.2) {
      sp[i * 3 + 1] = 15;
      sp[i * 3] = (Math.random() - 0.5) * 24;
    }
  }
  snow.geometry.attributes.position.needsUpdate = true;

  gifts.forEach((g) => updateOpening(g, dt, time));
  confettis.forEach((p) => updateConfetti(p, dt));

  renderer.render(scene, camera);
}
animate();

/* Masque l'écran de chargement */
requestAnimationFrame(() => {
  ui.loading.classList.add("hide");
  setTimeout(() => (ui.loading.style.display = "none"), 700);
});

/* =========================================================================
   Redimensionnement
   ========================================================================= */
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  frameCamera();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});
