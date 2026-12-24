/* =========================================================================
   Mise en scène cinématographique (GSAP)
   -------------------------------------------------------------------------
   - Intro : apparition progressive du décor, mouvement de caméra maîtrisé,
     révélation des présents et de la typographie.
   - Ouverture : séquence orchestrée en plusieurs temps (anticipation,
     nœud qui se défait, couvercle qui s'entrouvre, lumière, particules,
     trésor qui s'élève, message intégré), avec une RÉVÉLATION DIFFÉRENTE
     par présent.
   - Final : scène de clôture après les trois ouvertures.
   La caméra est pilotée via un « rig » (pos + target) que la boucle de
   rendu lit chaque frame (le parallaxe s'ajoute par-dessus).
   ========================================================================= */
import * as THREE from "three";
import { gsap } from "gsap";
import { GIFT_DIMS } from "./gifts.js";
import { makeSparkle, makeSoftCircle } from "./textures.js";

const sparkleTex = makeSparkle();
const softTex = makeSoftCircle();

/* --------------------------------------------------------------- FX pool */
// Éclat de particules « magiques » qui jaillissent de l'intérieur.
function spawnBurst(scene, origin, color, count, { up = 3.2, spread = 1.6, size = 0.16, life = 1.8 } = {}) {
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const base = new THREE.Color(color);
  const gold = new THREE.Color(0xffe6a6);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = origin.x + (Math.random() - 0.5) * 0.25;
    pos[i * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.2;
    pos[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.25;
    const a = Math.random() * Math.PI * 2;
    const s = 0.4 + Math.random() * spread;
    vel[i * 3] = Math.cos(a) * s;
    vel[i * 3 + 1] = up * (0.5 + Math.random());
    vel[i * 3 + 2] = Math.sin(a) * s;
    const c = Math.random() > 0.5 ? base : gold;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size, map: sparkleTex, vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.layers.enable(1);
  scene.add(points);

  const state = { t: 0 };
  gsap.to(state, {
    t: 1, duration: life, ease: "none",
    onUpdate: () => {
      const dt = 0.016;
      for (let i = 0; i < count; i++) {
        vel[i * 3 + 1] -= 3.5 * dt;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 1 - state.t;
    },
    onComplete: () => {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
    },
  });
  return points;
}

// Onde lumineuse en expansion (révélation du cœur).
function spawnRing(scene, origin, color, { maxR = 2.4, life = 1.4 } = {}) {
  const geo = new THREE.RingGeometry(0.1, 0.16, 48);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.position.copy(origin);
  ring.rotation.x = -Math.PI / 2;
  ring.layers.enable(1);
  scene.add(ring);
  gsap.to(ring.scale, { x: maxR * 6, y: maxR * 6, z: 1, duration: life, ease: "power2.out" });
  gsap.to(mat, {
    opacity: 0, duration: life, ease: "power2.in",
    onComplete: () => { scene.remove(ring); geo.dispose(); mat.dispose(); },
  });
}

// Flash additif bref (révélation du cristal).
function spawnFlash(scene, origin, color, { size = 3, life = 0.6 } = {}) {
  const mat = new THREE.SpriteMaterial({
    map: softTex, color, transparent: true, opacity: 0.0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const s = new THREE.Sprite(mat);
  s.position.copy(origin);
  s.scale.setScalar(size);
  s.layers.enable(1);
  scene.add(s);
  gsap.timeline({ onComplete: () => { scene.remove(s); mat.dispose(); } })
    .to(mat, { opacity: 0.9, duration: life * 0.25, ease: "power2.out" })
    .to(s.scale, { x: size * 2.2, y: size * 2.2, duration: life, ease: "power2.out" }, 0)
    .to(mat, { opacity: 0, duration: life * 0.75, ease: "power2.in" }, life * 0.25);
}

/* ============================ Contrôleur =============================== */
export class Cinematic {
  constructor({ scene, camera, rig, env, gifts, ui, sound, quality, view }) {
    this.scene = scene;
    this.camera = camera;
    this.rig = rig;
    this.env = env;
    this.gifts = gifts;
    this.ui = ui;
    this.sound = sound;
    this.quality = quality;
    this.view = view;
    this.idle = true; // dérive/parallaxe actifs
    this.busy = false;
    this.onStateChange = null;
    this._tmp = new THREE.Vector3();
  }

  _giftWorld(gift) {
    return gift.getWorldPosition(this._tmp.clone());
  }

  /* ---------------------------------------------------- INTRO cinéma */
  playIntro(skip = false) {
    const { rig, env, gifts, ui } = this;

    // état initial
    env.lights.warm.intensity = 0;
    env.lights.rim.intensity = 0;
    const windowMat = env.village.children.find((c) => c.material?.isMeshBasicMaterial)?.material;
    if (windowMat) windowMat.color.multiplyScalar(0.15);
    env.setAuroraOpacity(0);
    gifts.forEach((g) => {
      g.userData.bob.scale.setScalar(0.001);
      g.userData.bob.position.y = 0;
    });

    const ov = this.view.overview;
    if (skip) {
      rig.pos.set(ov.pos.x, ov.pos.y, ov.pos.z);
      rig.target.set(ov.target.x, ov.target.y, ov.target.z);
      gifts.forEach((g) => g.userData.bob.scale.setScalar(1));
      if (windowMat) windowMat.color.multiplyScalar(6.6);
      env.lights.warm.intensity = 18;
      env.lights.rim.intensity = 9;
      env.setAuroraOpacity(0.55);
      ui.showHeader();
      return gsap.timeline();
    }

    rig.pos.set(0.5, 7.5, 14);
    rig.target.set(0, 2.4, -3);
    this.idle = false;
    ui.hideHeader();

    const tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      onComplete: () => { this.idle = true; ui.showHeader(); },
    });
    this.introTl = tl;

    // descente caméra (plan d'établissement -> cadrage héros)
    tl.to(rig.pos, { x: ov.pos.x, y: ov.pos.y, z: ov.pos.z, duration: 4.4 }, 0);
    tl.to(rig.target, { x: ov.target.x, y: ov.target.y, z: ov.target.z, duration: 4.4 }, 0);

    // le village s'allume
    if (windowMat) {
      const c = windowMat.color;
      tl.to(c, { r: c.r * 6.6, g: c.g * 6.6, b: c.b * 6.6, duration: 2.2, ease: "power1.out" }, 1.0);
    }
    tl.to(env.lights.warm, { intensity: 18, duration: 2.4 }, 1.0);
    tl.to(env.lights.rim, { intensity: 9, duration: 2.4 }, 1.4);

    // aurore qui se déploie
    tl.to(env.aurora.userData.uniforms.uOpacity, { value: 0.55, duration: 3, ease: "sine.inOut" }, 1.2);

    // révélation des présents (stagger, léger rebond)
    gifts.forEach((g, i) => {
      tl.fromTo(
        g.userData.bob.scale,
        { x: 0.001, y: 0.001, z: 0.001 },
        { x: 1, y: 1, z: 1, duration: 1.3, ease: "back.out(1.6)" },
        2.3 + i * 0.28,
      );
      tl.fromTo(
        g.userData.bob.position,
        { y: 1.6 },
        { y: 0, duration: 1.3, ease: "bounce.out" },
        2.3 + i * 0.28,
      );
    });

    // petite poussière d'accueil
    tl.add(() => {
      gifts.forEach((g) => {
        const p = this._giftWorld(g);
        p.y += 0.4;
        spawnBurst(this.scene, p, g.userData.cfg.glow, 24, { up: 1.5, spread: 0.8, size: 0.1, life: 1.4 });
      });
    }, 3.1);

    // titre
    tl.add(() => ui.revealTitle(), 3.6);
    return tl;
  }

  /* ------------------------------------------- OUVERTURE d'un présent */
  openGift(gift, { instant = false } = {}) {
    const u = gift.userData;
    if (u.status === "open") {
      this.ui.showMessage(u.cfg, this._giftWorld(gift));
      return;
    }
    if (this.busy || u.status === "opening") return;

    if (instant) {
      this._setOpenedInstant(gift);
      return;
    }

    this.introTl?.kill(); // si l'on ouvre avant la fin de l'intro
    this.busy = true;
    this.idle = false;
    u.status = "opening";
    this.ui.hideHeader();
    if (this.onStateChange) this.onStateChange();

    const world = this._giftWorld(gift);
    const scale = u.layout.scale;
    const topY = world.y + GIFT_DIMS.H * scale;

    // cadrage du présent choisi
    const focusTarget = { x: world.x, y: world.y + 0.75 * scale, z: world.z };
    const focusPos = { x: world.x * 0.55, y: world.y + 1.45 * scale, z: world.z + this.view.focusDist };

    const tl = gsap.timeline({
      onComplete: () => {
        u.status = "open";
        this.busy = false;
        if (this.onReveal) this.onReveal(gift);
      },
    });

    // 2-3. caméra s'approche, les autres passent au second plan
    tl.to(this.rig.pos, { ...focusPos, duration: 1.7, ease: "power3.inOut" }, 0);
    tl.to(this.rig.target, { ...focusTarget, duration: 1.7, ease: "power3.inOut" }, 0);
    // les autres présents se DÉGAGENT (s'écartent et plongent hors cadre)
    this.gifts.forEach((other, oi) => {
      if (other === gift) return;
      const dir = other.position.x >= gift.position.x ? 1 : -1;
      const d = Math.abs(oi - gift.userData.index);
      tl.to(other.userData.bob.position, { x: dir * 0.8, y: -2.6, duration: 0.85, ease: "power2.in" }, 0.05 + d * 0.06);
      tl.to(other.userData.bob.rotation, { z: dir * 0.5, duration: 0.85, ease: "power2.in" }, "<");
    });
    tl.to(this.env.aurora.userData.uniforms.uOpacity, { value: 0.28, duration: 1.2 }, 0);
    // la neige/bokeh de premier plan s'efface pour ne pas masquer le présent
    tl.to(this.env.foregroundNear, { opacity: 0.04, duration: 1.1 }, 0);
    tl.to(this.env.foregroundBokeh, { opacity: 0.1, duration: 1.1 }, 0);

    // 4. anticipation (le présent se ramasse puis frémit)
    tl.to(u.bob.scale, { y: 0.92 * 1, x: 1.04, z: 1.04, duration: 0.5, ease: "power2.in" }, 1.1)
      .to(u.bob.scale, { y: 1, x: 1, z: 1, duration: 0.35, ease: "power2.out" }, ">")
      .to(u.bob.rotation, { y: u.bob.rotation.y + 0.12, duration: 0.12, yoyo: true, repeat: 3 }, "<");

    // 5-6. le nœud se défait, le ruban du couvercle se détend
    tl.add(() => this.sound?.chime(this._rootFreq(u.cfg)), 1.5);
    tl.to(u.bow.scale, { x: 1.25, y: 1.25, z: 1.25, duration: 0.25, ease: "power2.out" }, 1.95)
      .to(u.bow.rotation, { z: u.bow.rotation.z + 0.6, duration: 0.8, ease: "power1.in" }, "<")
      .to(u.bow.position, { y: u.bow.position.y + 0.5, duration: 0.8, ease: "power2.in" }, "<")
      .to(u.bow.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.6, ease: "power2.in" }, "<0.2");
    // les rubans du couvercle « glissent »
    tl.to(u.lidRibbons.scale, { x: 1.0, y: 0.1, z: 1.0, duration: 0.5, ease: "power2.in" }, 2.0);

    // 7. le couvercle s'entrouvre puis se soulève et bascule
    tl.to(u.lid.position, { y: u.lid.position.y + 0.12, duration: 0.35, ease: "power2.out" }, 2.4)
      .to(u.lid.position, {
        y: topY + 1.7, z: -0.6 * scale, duration: 1.3, ease: "power2.inOut",
      }, ">")
      .to(u.lid.rotation, { x: -0.5, z: 0.35, duration: 1.3, ease: "power2.inOut" }, "<");

    // 8. la lumière émane de l'intérieur
    tl.to(u.innerLight, { intensity: 6, duration: 0.6, ease: "power2.out" }, 2.6)
      .to(u.innerGlow, { emissiveIntensity: 2.4, duration: 0.6, ease: "power2.out" }, "<");

    // 9. particules magiques + révélation spécifique
    tl.add(() => {
      const o = new THREE.Vector3(world.x, topY + 0.2, world.z);
      this._reveal(u.cfg, o);
    }, 2.75);

    // 10-11. le trésor s'élève et prend vie (révélation lisible, face caméra)
    tl.add(() => { u.treasure.visible = true; }, 2.8);
    tl.fromTo(u.treasure.scale, { x: 0.001, y: 0.001, z: 0.001 },
      { x: 1, y: 1, z: 1, duration: 1.0, ease: "back.out(1.7)" }, 2.85);
    tl.to(u.treasure.position, { y: GIFT_DIMS.H * 0.45 + 1.15, duration: 1.4, ease: "power2.out" }, 2.85);
    tl.to(u.treasure.userData.light, { intensity: u.treasure.userData.lightMax, duration: 1.0, ease: "power2.out" }, 2.9);
    this._treasureFlourish(u.treasure, tl, 2.85);

    // 12. message intégré à la scène
    tl.add(() => this.ui.showMessage(u.cfg, new THREE.Vector3(world.x, world.y + 1.2, world.z)), 3.5);

    // dim de la lumière interne une fois le trésor sorti
    tl.to(u.innerLight, { intensity: 2.2, duration: 1.2 }, 3.8);
    tl.to(u.innerGlow, { emissiveIntensity: 1.1, duration: 1.2 }, "<");

    return tl;
  }

  // Flourish d'apparition du trésor, propre à son type (reste lisible)
  _treasureFlourish(treasure, tl, at) {
    const mesh = treasure.userData.mesh;
    if (treasure.userData.type === "photo" || treasure.userData.type === "letter") {
      // photo / lettre : se présente face caméra, avec un léger pivot d'arrivée
      tl.fromTo(mesh.rotation, { y: -0.6 }, { y: 0, duration: 1.6, ease: "power3.out" }, at);
    } else if (treasure.userData.type === "star") {
      // l'étoile scintille en tournant dans son plan (face caméra)
      tl.fromTo(mesh.rotation, { z: -Math.PI * 1.5 }, { z: 0, duration: 1.8, ease: "back.out(1.4)" }, at);
    } else if (treasure.userData.type === "heart") {
      // le cœur bat, sans tourner
      tl.fromTo(mesh.scale, { x: 1, y: 1, z: 1 }, { x: 1.16, y: 1.16, z: 1.16, duration: 0.3, yoyo: true, repeat: 3, ease: "sine.inOut" }, at + 0.5);
    } else {
      // la gemme pivote en 3D pour montrer ses facettes
      tl.fromTo(mesh.rotation, { y: -Math.PI }, { y: Math.PI * 0.5, duration: 2.0, ease: "power2.out" }, at);
    }
  }

  // Révélation différente selon le présent
  _reveal(cfg, origin) {
    const glow = cfg.glow;
    if (cfg.reveal === "star") {
      spawnBurst(this.scene, origin, glow, this.quality.burst, { up: 4, spread: 2.2, size: 0.18, life: 2.1 });
      // pluie d'étincelles dorées retombantes
      spawnBurst(this.scene, origin, 0xffe6a6, Math.round(this.quality.burst * 0.6), { up: 5.5, spread: 1.0, size: 0.12, life: 2.4 });
    } else if (cfg.reveal === "heart") {
      spawnBurst(this.scene, origin, glow, this.quality.burst, { up: 2.6, spread: 1.8, size: 0.16, life: 1.9 });
      spawnRing(this.scene, origin, 0xff9bb0, { maxR: 2.6, life: 1.4 });
      gsap.delayedCall(0.25, () => spawnRing(this.scene, origin, 0xffd1dc, { maxR: 2.0, life: 1.2 }));
    } else {
      spawnFlash(this.scene, origin, 0xcfefff, { size: 3.2, life: 0.7 });
      spawnBurst(this.scene, origin, glow, this.quality.burst, { up: 3.4, spread: 2.0, size: 0.14, life: 2.0 });
    }
  }

  _rootFreq(cfg) {
    return cfg.reveal === "star" ? 523.25 : cfg.reveal === "heart" ? 440 : 587.33;
  }

  _setOpenedInstant(gift) {
    const u = gift.userData;
    u.status = "open";
    u.bow.visible = false;
    u.lid.position.y += GIFT_DIMS.H + 1.7;
    u.lid.rotation.set(-0.5, 0, 0.35);
    u.lid.visible = false;
    u.innerLight.intensity = 2.0;
    u.innerGlow.emissiveIntensity = 1.0;
    u.treasure.visible = true;
    u.treasure.scale.setScalar(1);
    u.treasure.position.y = GIFT_DIMS.H * 0.45 + 1.15;
    u.treasure.userData.light.intensity = 2.0;
  }

  /* ---- retour vers l'ensemble après une ouverture (s'il en reste) ---- */
  returnToOverview() {
    this.ui.hideMessage();
    const tl = gsap.timeline({ onComplete: () => { this.idle = true; } });
    const ov = this.view.overview;
    tl.to(this.rig.pos, { x: ov.pos.x, y: ov.pos.y, z: ov.pos.z, duration: 1.8, ease: "power3.inOut" }, 0);
    tl.to(this.rig.target, { x: ov.target.x, y: ov.target.y, z: ov.target.z, duration: 1.8, ease: "power3.inOut" }, 0);
    // tous les présents dégagés reviennent en place
    this.gifts.forEach((g) => {
      tl.to(g.userData.bob.position, { x: 0, y: 0, duration: 1.1, ease: "back.out(1.2)" }, 0.1);
      tl.to(g.userData.bob.rotation, { z: 0, duration: 1.0, ease: "power2.out" }, "<");
      if (g.userData.status !== "open") g.userData.bob.scale.set(1, 1, 1);
    });
    tl.to(this.env.aurora.userData.uniforms.uOpacity, { value: 0.55, duration: 1.5 }, 0);
    tl.to(this.env.foregroundNear, { opacity: this.env._fgBase.near, duration: 1.5 }, 0);
    tl.to(this.env.foregroundBokeh, { opacity: this.env._fgBase.bokeh, duration: 1.5 }, 0);
    tl.add(() => this.ui.showHeader(), 1.0);
    return tl;
  }

  /* ------------------------- présent verrouillé (visiteur, avant Noël) */
  // Zoom vers le présent qui frémit (essaie de s'ouvrir) + message patience,
  // puis retour à l'ensemble. Donne du corps au blocage.
  teaseLocked(gift) {
    if (this.busy) return;
    this.busy = true;
    this.idle = false;
    this.ui.hideHeader();
    const u = gift.userData;
    const world = this._giftWorld(gift);
    const scale = u.layout.scale;
    const ov = this.view.overview;

    const focusTarget = { x: world.x, y: world.y + 0.55 * scale, z: world.z };
    const focusPos = { x: world.x * 0.5, y: world.y + 1.25 * scale, z: world.z + this.view.focusDist + 0.3 };
    const bobZ = u.bob.rotation.z;
    const lidY = u.lid.position.y;

    const tl = gsap.timeline({
      onComplete: () => { this.busy = false; this.idle = true; this.ui.showHeader(); },
    });
    // zoom
    tl.to(this.rig.pos, { ...focusPos, duration: 0.9, ease: "power3.out" }, 0);
    tl.to(this.rig.target, { ...focusTarget, duration: 0.9, ease: "power3.out" }, 0);
    // le présent frémit : le couvercle sursaute, légère secousse — il résiste
    tl.add(() => {
      this.ui.flashHint("Un peu de patience… rendez-vous à minuit");
      if (this.sound) this.sound.chime(220); // note basse, « fermé »
    }, 0.65);
    tl.to(u.lid.position, { y: lidY + 0.07, duration: 0.1, yoyo: true, repeat: 3, ease: "power1.inOut" }, 0.7);
    tl.to(u.bob.rotation, { z: bobZ + 0.055, duration: 0.07, yoyo: true, repeat: 6, ease: "none" }, 0.7);
    tl.set(u.lid.position, { y: lidY });
    tl.set(u.bob.rotation, { z: bobZ });
    // retour
    tl.to(this.rig.pos, { x: ov.pos.x, y: ov.pos.y, z: ov.pos.z, duration: 1.2, ease: "power2.inOut" }, 1.6);
    tl.to(this.rig.target, { x: ov.target.x, y: ov.target.y, z: ov.target.z, duration: 1.2, ease: "power2.inOut" }, 1.6);
    return tl;
  }

  /* --------------------- re-focus d'un présent déjà ouvert (sans réouvrir) */
  focusOpened(gift) {
    if (this.busy) return;
    this.busy = true;
    this.idle = false;
    this.ui.hideHeader();
    const u = gift.userData;
    const world = this._giftWorld(gift);
    const scale = u.layout.scale;
    const focusTarget = { x: world.x, y: world.y + 0.95 * scale, z: world.z };
    const focusPos = { x: world.x * 0.55, y: world.y + 1.5 * scale, z: world.z + this.view.focusDist };

    const tl = gsap.timeline({ onComplete: () => { this.busy = false; } });
    tl.to(this.rig.pos, { ...focusPos, duration: 1.3, ease: "power3.inOut" }, 0);
    tl.to(this.rig.target, { ...focusTarget, duration: 1.3, ease: "power3.inOut" }, 0);
    // dégager les autres présents
    this.gifts.forEach((other, oi) => {
      if (other === gift) return;
      const dir = other.position.x >= gift.position.x ? 1 : -1;
      const d = Math.abs(oi - u.index);
      tl.to(other.userData.bob.position, { x: dir * 0.8, y: -2.6, duration: 0.85, ease: "power2.in" }, 0.05 + d * 0.06);
      tl.to(other.userData.bob.rotation, { z: dir * 0.5, duration: 0.85, ease: "power2.in" }, "<");
    });
    tl.to(this.env.foregroundNear, { opacity: 0.04, duration: 1.1 }, 0);
    tl.to(this.env.foregroundBokeh, { opacity: 0.1, duration: 1.1 }, 0);
    tl.to(this.env.aurora.userData.uniforms.uOpacity, { value: 0.28, duration: 1.2 }, 0);
    tl.add(() => this.ui.showMessage(u.cfg, world), 0.75);
    return tl;
  }

  /* ----------------------------------------------------- FINAL */
  playFinale() {
    this.busy = true;
    this.idle = false;
    this.ui.hideHeader();
    this.ui.hideMessage();
    this.sound?.finale();

    const tl = gsap.timeline({ onComplete: () => { this.idle = true; this.busy = false; } });

    // recul cinématographique
    const ov = this.view.overview;
    tl.to(this.rig.pos, { x: 0, y: ov.pos.y + 0.9, z: ov.pos.z + 2, duration: 3.2, ease: "power2.inOut" }, 0);
    tl.to(this.rig.target, { x: 0, y: 1.4, z: -1, duration: 3.2, ease: "power2.inOut" }, 0);

    // intensification de l'ambiance
    tl.to(this.env.aurora.userData.uniforms.uOpacity, { value: 0.95, duration: 2.5, ease: "sine.inOut" }, 0);
    tl.to(this.env.foregroundNear, { opacity: this.env._fgBase.near, duration: 2 }, 0);
    tl.to(this.env.foregroundBokeh, { opacity: this.env._fgBase.bokeh, duration: 2 }, 0);
    tl.to(this.env.lights.warm, { intensity: 26, duration: 2.5 }, 0);
    tl.to(this.scene.fog, { density: 0.02, duration: 3 }, 0);

    // les trésors s'élèvent et tournoient ensemble (et tout présent dégagé revient)
    this.gifts.forEach((g, i) => {
      const u = g.userData;
      if (u.status !== "open") this._setOpenedInstant(g);
      tl.to(u.bob.position, { x: 0, y: 0, duration: 1.4, ease: "back.out(1.1)" }, 0.2 + i * 0.1);
      tl.to(u.bob.rotation, { z: 0, duration: 1.2, ease: "power2.out" }, "<");
      tl.to(u.treasure.position, { y: GIFT_DIMS.H * 0.45 + 1.7, duration: 2.4, ease: "power2.inOut" }, 0.5 + i * 0.15);
      tl.to(u.treasure.userData.light, { intensity: 2.2, duration: 2 }, "<");
    });

    // pluie d'étoiles + étoile filante
    tl.add(() => {
      for (const g of this.gifts) {
        const p = this._giftWorld(g);
        p.y += 1.4;
        spawnBurst(this.scene, p, g.userData.cfg.glow, this.quality.burst, { up: 4, spread: 2.4, size: 0.16, life: 2.6 });
      }
      this._shootingStar();
    }, 1.2);

    // titre final
    tl.add(() => this.ui.revealFinale(), 2.4);
    return tl;
  }

  _shootingStar() {
    const start = new THREE.Vector3(-16, 14, -18);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: softTex, color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.position.copy(start);
    s.scale.setScalar(1.2);
    s.layers.enable(1);
    this.scene.add(s);
    gsap.timeline({ onComplete: () => { this.scene.remove(s); s.material.dispose(); } })
      .to(s.position, { x: 12, y: 6, z: -14, duration: 1.6, ease: "power1.in" }, 0)
      .to(s.material, { opacity: 0, duration: 0.5, ease: "power2.in" }, 1.1);
  }
}
