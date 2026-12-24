/* =========================================================================
   Orchestrateur — expérience de Noël immersive
   ========================================================================= */
import "./styles.css";
import "@fontsource/cinzel/500.css";
import "@fontsource/cinzel/600.css";
import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/great-vibes/400.css";

import * as THREE from "three";
import { gsap } from "gsap";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Timer } from "three/addons/misc/Timer.js";

import { DEFAULT_GIFTS, resolveGift, DEV } from "./config.js";
import { store, canOpen } from "./store.js";
import { Environment } from "./environment.js";
import { buildGift, GIFT_DIMS } from "./gifts.js";
import { Cinematic } from "./sequences.js";
import { UI } from "./ui.js";
import { Sound } from "./sound.js";

/* -------------------------------------------- détection de la qualité */
function detectQuality() {
  const coarse = matchMedia("(pointer: coarse)").matches;
  const w = Math.min(window.innerWidth, window.innerHeight);
  const cores = navigator.hardwareConcurrency || 4;
  let tier;
  if (!coarse && window.innerWidth >= 1280) tier = "high";
  else if (window.innerWidth >= 820 && cores > 4) tier = "mid";
  else tier = coarse ? "low" : "mid";

  const presets = {
    high: { tier: "high", snow: [900, 500, 120], shadowMap: 2048, transmission: true, burst: 90, pixelRatioCap: 2, msaa: 4 },
    mid: { tier: "mid", snow: [600, 320, 80], shadowMap: 1024, transmission: false, burst: 60, pixelRatioCap: 2, msaa: 2 },
    // mobile : on vise la netteté (ratio 2) ; la qualité dynamique rabaissera
    // si besoin, mais jamais sous 1.5 (sinon ça devient flou).
    low: { tier: "low", snow: [320, 180, 48], shadowMap: 1024, transmission: false, burst: 38, pixelRatioCap: 2, msaa: 2 },
  };
  return presets[tier];
}

/* --------------------------------------- étalonnage (vignette + grain) */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 1.08 },
    uGrain: { value: 0.045 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      // vignette douce
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.9, 0.25, length(d) * uVignette);
      c.rgb *= mix(0.72, 1.0, v);
      // grain fin, animé
      float g = (hash(vUv * vec2(1920.0, 1080.0) + uTime) - 0.5) * uGrain;
      c.rgb += g;
      gl_FragColor = c;
    }
  `,
};

/* ================================ BOOT ================================= */
function fail(msg) {
  const fb = document.getElementById("fallback");
  if (fb) {
    fb.hidden = false;
    const p = fb.querySelector(".fallback-reason");
    if (p && msg) p.textContent = msg;
  }
  const loader = document.getElementById("loader");
  if (loader) loader.style.display = "none";
}

let renderer;
try {
  const canvas = document.getElementById("scene");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
} catch (e) {
  console.error(e);
  fail("Votre navigateur n'a pas pu initialiser le rendu 3D.");
}

if (renderer) boot().catch((err) => { console.error(err); fail("Erreur au démarrage de la scène."); });

// Charge une texture (chemin public/ ou dataURL) ; null si échec.
function loadTexture(url) {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(url, (t) => resolve(t), undefined, () => resolve(null));
  });
}

// Config PUBLIÉE (committée) : visible par tous les visiteurs, contrairement
// au localStorage qui ne vit que sur l'appareil de celui qui a édité.
async function loadSiteConfig() {
  try {
    const r = await fetch(import.meta.env.BASE_URL + "gifts-config.json", { cache: "no-cache" });
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j?.gifts) && j.gifts.length ? j.gifts : null;
  } catch {
    return null;
  }
}

async function boot() {
  const quality = detectQuality();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 120);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  /* --- décor --- */
  const env = new Environment(scene, renderer, quality);

  /* --- définitions des cadeaux ---------------------------------------------
     Priorité : édition locale (localStorage) > config publiée (fichier
     committé, visible par tous) > défauts du code.                          */
  const siteDefs = await loadSiteConfig();
  const giftDefs = store.getGiftDefs() || siteDefs || DEFAULT_GIFTS;
  const GIFTS = giftDefs.map(resolveGift);
  const total = GIFTS.length;

  // précharge la police manuscrite si une lettre est présente (borné : ne doit
  // jamais bloquer le démarrage)
  if (GIFTS.some((g) => g.reveal === "letter")) {
    const fonts = Promise.all([
      document.fonts.load("76px 'Great Vibes'"),
      document.fonts.load("58px 'Great Vibes'"),
      document.fonts.load("italic 44px 'Cormorant Garamond'"),
    ]);
    await Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  }

  /* --- images personnalisées (store > config), préchargées --- */
  const imageUrls = GIFTS.map((cfg) => {
    const custom = store.getImage(cfg.id);
    if (custom) return custom; // dataURL (édition locale)
    if (cfg.image) return cfg.image.startsWith("data:") ? cfg.image : import.meta.env.BASE_URL + cfg.image;
    return null;
  });
  const imageTextures = await Promise.all(
    imageUrls.map((u) => (u ? loadTexture(u) : Promise.resolve(null))),
  );

  /* --- présents --- */
  const gifts = GIFTS.map((cfg, i) => {
    const g = buildGift(cfg, i, total, quality, imageTextures[i]);
    scene.add(g);
    return g;
  });

  /* --- cadrage adaptatif (portrait vs paysage) --- */
  const view = { overview: { pos: {}, target: {} }, focusDist: 3.5 };
  function updateView() {
    const aspect = window.innerWidth / window.innerHeight;
    const portrait = aspect < 1;
    const extra = Math.max(0, total - 3) * 0.7; // recule si plus de présents
    view.overview.pos = { x: 0, y: portrait ? 2.4 : 2.0, z: (portrait ? 8.6 : 6.2) + extra };
    view.overview.target = { x: 0, y: 0.55, z: 0 };
    view.focusDist = portrait ? 4.3 : 3.2;
  }
  updateView();

  /* --- caméra pilotée par un rig --- */
  const rig = {
    pos: new THREE.Vector3(view.overview.pos.x, view.overview.pos.y, view.overview.pos.z),
    target: new THREE.Vector3(view.overview.target.x, view.overview.target.y, view.overview.target.z),
  };

  /* --- post-processing --- */
  const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
    type: THREE.HalfFloatType,
    samples: quality.msaa,
  });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatioCap));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    quality.tier === "high" ? 0.62 : 0.54, // strength
    0.55, // radius (serré : moins de flou)
    0.9, // threshold élevé : seuls lune/fenêtres/étincelles bloomer, pas les images
  );
  composer.addPass(bloom);
  const gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());

  /* --- son + UI --- */
  const sound = new Sound(store.getSound());
  const ui = new UI({
    giftCount: gifts.length,
    giftMeta: GIFTS.map((g) => ({ id: g.id, title: g.title })),
    giftDefs,
    onSoundToggle: (on) => sound.setEnabled(on),
    onDevUnlock: (on) => {
      store.setDevUnlock(on);
      ui.refreshLock();
    },
    onVisitorPreview: (on) => {
      store.setPreviewLocked(on);
      ui.refreshLock();
      ui.flashHint(on ? "Mode visiteur : présents verrouillés" : "Mode privé rétabli");
    },
    onDevReset: () => resetAll(),
    onDevOpenAll: () => openAllDev(),
  });

  /* --- contrôleur cinématographique --- */
  const cine = new Cinematic({ scene, camera, rig, env, gifts, ui, sound, quality, view });
  cine.onReveal = (gift) => onReveal(gift);

  /* --- état déjà ouvert (persistance) --- */
  const opened = store.getOpened();
  opened.forEach((i) => { if (gifts[i]) cine.openGift(gifts[i], { instant: true }); });
  ui.setOpened(store.getOpened());

  /* --- interactions --- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
  let down = { x: 0, y: 0, t: 0 };
  let awaitingContinue = false;

  function setPointer(e) {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  renderer.domElement.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    parallax.tx = (e.clientX / window.innerWidth) * 2 - 1;
    parallax.ty = 1 - (e.clientY / window.innerHeight) * 2;
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return; // glissement ignoré
    if (cine.busy) return;
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(gifts, true);
    let gift = null;
    if (hits.length) {
      let o = hits[0].object;
      while (o && o.userData.index === undefined) o = o.parent;
      gift = o;
    }

    if (gift) {
      const st = gift.userData.status;
      if (st === "open") {
        awaitingContinue = true;
        cine.focusOpened(gift); // zoom sur lui + message, sans réouvrir
        ui.flashHint("Touchez l'écran pour revenir");
      } else if (canOpen()) {
        cine.openGift(gift);
      } else {
        cine.teaseLocked(gift); // zoom + frémissement + message patience
        if (navigator.vibrate) navigator.vibrate([18, 40, 18]);
      }
    } else if (awaitingContinue) {
      continueFromMessage();
    }
  });

  function continueFromMessage() {
    awaitingContinue = false;
    const allOpen = gifts.every((g) => g.userData.status === "open");
    if (allOpen) cine.playFinale();
    else cine.returnToOverview();
  }

  function onReveal(gift) {
    store.addOpened(gift.userData.index);
    ui.setOpened(store.getOpened());
    if (navigator.vibrate) navigator.vibrate(30);
    const allOpen = gifts.every((g) => g.userData.status === "open");
    awaitingContinue = true;
    gift.userData._floatBase = GIFT_DIMS.H * 0.45 + 1.15;
    if (allOpen) {
      ui.flashHint("Touchez l'écran pour la surprise finale");
    }
  }

  function resetAll() {
    store.resetOpened();
    location.reload();
  }
  function openAllDev() {
    gifts.forEach((g) => {
      if (g.userData.status !== "open") cine.openGift(g, { instant: true });
      store.addOpened(g.userData.index);
    });
    ui.setOpened(store.getOpened());
    cine.playFinale();
  }

  /* --- compte à rebours --- */
  ui.updateCountdown();
  setInterval(() => ui.updateCountdown(), 1000);

  /* --- resize --- */
  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatioCap));
    renderer.setSize(w, h);
    composer.setSize(w, h);
    updateView();
    if (cine.idle && !cine.busy) {
      rig.pos.set(view.overview.pos.x, view.overview.pos.y, view.overview.pos.z);
      rig.target.set(view.overview.target.x, view.overview.target.y, view.overview.target.z);
    }
  }
  window.addEventListener("resize", onResize);

  /* --- boucle de rendu --- */
  const timer = new Timer();
  const camPos = new THREE.Vector3();
  let perfAccum = 0, perfFrames = 0, degraded = false;

  function tick() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = timer.getElapsed();

    // parallaxe lissée
    parallax.x += (parallax.tx - parallax.x) * Math.min(dt * 3, 1);
    parallax.y += (parallax.ty - parallax.y) * Math.min(dt * 3, 1);

    env.update(dt, t, { x: parallax.x, y: parallax.y });

    // flottement présents / trésors
    for (const g of gifts) {
      const u = g.userData;
      if (u.status === "closed" && cine.idle && !cine.busy) {
        u.bob.position.y = Math.sin(t * 1.2 + u.index * 1.3) * 0.045;
      }
      if (u.status === "open") {
        const tm = u.treasure.userData;
        // rotation idoine au type : étoile = scintille dans son plan,
        // cœur = oscille doucement, gemme = pivote en 3D
        if (tm.type === "photo" || tm.type === "letter") tm.mesh.rotation.y = Math.sin(t * 0.7 + u.index) * 0.16;
        else if (tm.type === "star") tm.mesh.rotation.z += dt * 0.45;
        else if (tm.type === "heart") tm.mesh.rotation.z = Math.PI + Math.sin(t * 1.3 + u.index) * 0.12;
        else tm.mesh.rotation.y += dt * 0.5;
        if (u._floatBase !== undefined && !cine.busy) {
          u.treasure.position.y = u._floatBase + Math.sin(t * 1.6 + u.index) * 0.07;
          const lm = tm.lightMax ?? 1.5;
          tm.light.intensity = lm * (0.9 + Math.sin(t * 3 + u.index) * 0.14);
        }
      }
    }

    // caméra : rig + parallaxe + dérive d'inactivité
    const idleAmp = cine.idle ? 1 : 0;
    const driftX = Math.sin(t * 0.11) * 0.34 * idleAmp + parallax.x * 0.45;
    const driftY = Math.sin(t * 0.14) * 0.12 * idleAmp + parallax.y * 0.28;
    camPos.set(rig.pos.x + driftX, rig.pos.y + driftY, rig.pos.z);
    camera.position.lerp(camPos, Math.min(dt * 6, 1));
    camera.lookAt(rig.target.x, rig.target.y + parallax.y * 0.1, rig.target.z);

    gradePass.uniforms.uTime.value = t;
    composer.render();

    // qualité dynamique : si ça rame, on baisse le pixel ratio une fois
    perfAccum += dt; perfFrames++;
    if (perfFrames >= 90) {
      const avg = perfAccum / perfFrames;
      // si ça rame vraiment, on rabaisse le pixel ratio — mais jamais sous 1.5
      // (en dessous, l'image devient floue, ce qu'on veut éviter)
      if (!degraded && avg > 0.032) {
        degraded = true;
        const pr = Math.max(1.5, Math.min(window.devicePixelRatio, quality.pixelRatioCap) - 0.3);
        renderer.setPixelRatio(pr);
        composer.setPixelRatio(pr);
      }
      perfAccum = 0; perfFrames = 0;
    }
  }

  renderer.setAnimationLoop(tick);

  /* --- préchauffage des shaders puis intro --- */
  renderer.compileAsync(scene, camera).then(() => {
    ui.hideLoader();
    const allOpen = gifts.length > 0 && gifts.every((g) => g.userData.status === "open");
    cine.playIntro(allOpen);
    if (allOpen) {
      ui.revealTitle();
      awaitingContinue = true;
      ui.flashHint("Touchez l'écran pour la surprise finale");
    }
  });

  // expose pour debug éventuel en dev
  if (DEV) window.__xmas = { scene, camera, cine, env, gifts, quality, gsap };
}
