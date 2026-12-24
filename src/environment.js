/* =========================================================================
   Décor nocturne hivernal — plusieurs plans, profondeur, atmosphère
   -------------------------------------------------------------------------
   Arrière-plan : ciel dégradé, aurore boréale subtile, lune et halo,
   étoiles. Plan médian : village enneigé aux fenêtres chaudes, sapins,
   lampadaires. Premier plan : neige à plusieurs profondeurs + bokeh chaud.
   Tout est pensé pour peu de draw calls (fusion + instanciation) et pour le
   parallaxe caméra.
   ========================================================================= */
import * as THREE from "three";
import * as BufferGeometryUtils from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { makeSoftCircle, makeSnowNormal } from "./textures.js";

export const BLOOM_LAYER = 1;

/* --- Ciel : dégradé peint (quad plein écran) ----------------------------- */
function makeSkyBackground() {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 512;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, "#05060e");
  g.addColorStop(0.35, "#0a1026");
  g.addColorStop(0.68, "#121a3a");
  g.addColorStop(0.86, "#1c2446");
  g.addColorStop(1.0, "#241d33"); // horizon légèrement chaud
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* --- Environment map : reflets nocturnes (équirectangulaire peinte) ------- */
function makeEnvMap() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#0a0f22");
  g.addColorStop(0.55, "#161d3a");
  g.addColorStop(1, "#2a2436");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  // halo chaud (village / cheminées)
  const warm = ctx.createRadialGradient(150, 180, 0, 150, 180, 160);
  warm.addColorStop(0, "rgba(255,180,90,0.55)");
  warm.addColorStop(1, "rgba(255,180,90,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, 512, 256);
  // lune froide
  const moon = ctx.createRadialGradient(400, 70, 0, 400, 70, 90);
  moon.addColorStop(0, "rgba(220,232,255,0.85)");
  moon.addColorStop(1, "rgba(220,232,255,0)");
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* --- Sol enneigé --------------------------------------------------------- */
function makeGround() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xafc0e4,
    roughness: 0.95,
    metalness: 0.0,
    normalMap: makeSnowNormal(),
    normalScale: new THREE.Vector2(0.4, 0.4),
  });
  mat.normalMap.wrapS = mat.normalMap.wrapT = THREE.RepeatWrapping;
  mat.normalMap.repeat.set(24, 24);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(40, 64), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.receiveShadow = true;
  g.add(disc);

  // Congères douces pour la profondeur — UNIQUEMENT derrière la ligne des
  // présents (z <= -3) et sur les côtés lointains, jamais devant (sinon elles
  // masquent les cadeaux). Hauteur limitée pour rester subtiles.
  const moundGeos = [];
  const tmp = new THREE.Matrix4();
  for (let i = 0; i < 16; i++) {
    const x = (Math.random() - 0.5) * 34;
    const z = -3.5 - Math.random() * 15; // toujours en arrière-plan
    if (Math.abs(x) < 3.2 && z > -5) continue; // garde le couloir central dégagé
    const s = 0.7 + Math.random() * 1.6;
    const geo = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    tmp.makeScale(s * (1.3 + Math.random()), s * (0.18 + Math.random() * 0.14), s * (1.3 + Math.random()));
    geo.applyMatrix4(tmp);
    tmp.makeTranslation(x, -0.02, z);
    geo.applyMatrix4(tmp);
    moundGeos.push(geo);
  }
  const mounds = new THREE.Mesh(
    BufferGeometryUtils.mergeGeometries(moundGeos),
    new THREE.MeshStandardMaterial({ color: 0xc2d2f0, roughness: 1, metalness: 0 }),
  );
  mounds.receiveShadow = true;
  mounds.castShadow = true;
  g.add(mounds);
  return g;
}

/* --- Village enneigé (fusionné) + fenêtres chaudes ----------------------- */
function makeVillage() {
  const group = new THREE.Group();
  const bodyGeos = [];
  const roofGeos = [];
  const windowGeos = [];
  const m = new THREE.Matrix4();

  const houseCount = 15;
  for (let i = 0; i < houseCount; i++) {
    const t = i / houseCount;
    const ang = -Math.PI * 0.95 + t * Math.PI * 1.9 + (Math.random() - 0.5) * 0.12;
    const radius = 10 + Math.random() * 7;
    const x = Math.cos(ang) * radius;
    const z = -6 - Math.abs(Math.sin(ang)) * radius * 0.5 - Math.random() * 3;
    const w = 1.4 + Math.random() * 1.6;
    const h = 1.6 + Math.random() * 1.8;
    const d = 1.4 + Math.random() * 1.4;
    const ry = Math.atan2(-x, 6 - z) + (Math.random() - 0.5) * 0.4;

    // corps
    const body = new THREE.BoxGeometry(w, h, d);
    m.makeRotationY(ry);
    m.setPosition(x, h / 2, z);
    body.applyMatrix4(m);
    bodyGeos.push(body);

    // toit (prisme) enneigé
    const roof = new THREE.CylinderGeometry(0.001, w * 0.8, h * 0.55, 4, 1);
    roof.rotateY(Math.PI / 4);
    const rm = new THREE.Matrix4().makeRotationY(ry);
    rm.multiply(new THREE.Matrix4().makeTranslation(0, 0, 0));
    const place = new THREE.Matrix4().makeRotationY(ry);
    place.setPosition(x, h + h * 0.27, z);
    roof.applyMatrix4(place);
    roofGeos.push(roof);

    // fenêtres chaudes (quelques carreaux sur la face avant)
    const cols = Math.random() > 0.5 ? 2 : 1;
    const rows = Math.random() > 0.5 ? 2 : 1;
    for (let cx = 0; cx < cols; cx++) {
      for (let cy = 0; cy < rows; cy++) {
        const win = new THREE.PlaneGeometry(0.22, 0.3);
        const lx = (cx - (cols - 1) / 2) * 0.42;
        const ly = h * 0.35 + cy * 0.5;
        const local = new THREE.Matrix4().makeTranslation(lx, ly, d / 2 + 0.01);
        const full = new THREE.Matrix4().makeRotationY(ry).multiply(local);
        full.setPosition(
          x + Math.sin(ry) * (d / 2 + 0.01) + Math.cos(ry) * lx,
          ly,
          z + Math.cos(ry) * (d / 2 + 0.01) - Math.sin(ry) * lx,
        );
        full.multiply(new THREE.Matrix4().makeRotationY(ry));
        win.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(
          x + Math.sin(ry) * (d / 2 + 0.02) + Math.cos(ry) * lx,
          ly,
          z + Math.cos(ry) * (d / 2 + 0.02) - Math.sin(ry) * lx,
        ));
        windowGeos.push(win);
      }
    }
  }

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2f45, roughness: 0.9, metalness: 0 });
  const bodies = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(bodyGeos), bodyMat);
  bodies.castShadow = true;
  bodies.receiveShadow = true;
  group.add(bodies);

  const roofMat = new THREE.MeshStandardMaterial({ color: 0xdce6ff, roughness: 1, metalness: 0 });
  const roofs = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(roofGeos), roofMat);
  roofs.castShadow = true;
  group.add(roofs);

  const windowMat = new THREE.MeshBasicMaterial({ color: 0xffcf8a });
  const windows = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(windowGeos), windowMat);
  windows.layers.enable(BLOOM_LAYER);
  group.add(windows);

  return group;
}

/* --- Sapins enneigés (instanciés) ---------------------------------------- */
function makeForest() {
  // une conifère = cônes empilés, neige sur les pointes (couleurs sommet)
  const parts = [];
  const tiers = [
    { y: 0.55, r: 0.55, h: 0.75 },
    { y: 1.05, r: 0.42, h: 0.65 },
    { y: 1.5, r: 0.28, h: 0.55 },
  ];
  for (const t of tiers) {
    const cone = new THREE.ConeGeometry(t.r, t.h, 7);
    cone.translate(0, t.y, 0);
    parts.push(cone);
  }
  const trunk = new THREE.CylinderGeometry(0.07, 0.09, 0.4, 6);
  trunk.translate(0, 0.2, 0);
  parts.push(trunk);
  const geo = BufferGeometryUtils.mergeGeometries(parts);

  // couleurs par sommet : vert profond -> neige sur le dessus de chaque cône
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const green = new THREE.Color(0x1d3a2e);
  const snow = new THREE.Color(0xeaf1ff);
  const trunkCol = new THREE.Color(0x3a2a1e);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    let col = green;
    if (y < 0.42) col = trunkCol;
    else {
      // neige près du sommet de chaque étage
      const frac = (y % 0.5) / 0.5;
      col = frac > 0.62 ? snow : green;
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const count = 60;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = 6 + Math.random() * 20;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r - 3;
    // éviter le devant de scène où sont les présents
    if (z > -3 && Math.abs(x) < 4) continue;
    dummy.position.set(x, 0, z);
    dummy.rotation.y = Math.random() * Math.PI;
    dummy.scale.setScalar(0.7 + Math.random() * 1.6);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/* --- Lune + halo --------------------------------------------------------- */
function makeMoon() {
  const g = new THREE.Group();
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xf4f7ff }),
  );
  moon.layers.enable(BLOOM_LAYER);
  g.add(moon);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSoftCircle("rgba(210,224,255,0.9)", "rgba(210,224,255,0)"),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.scale.setScalar(10);
  g.add(halo);
  g.position.set(-13, 12, -22);
  return g;
}

/* --- Étoiles ------------------------------------------------------------- */
function makeStars() {
  const N = 420;
  const pos = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = 34 + Math.random() * 24;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.5;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) + 6;
    pos[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 8;
    sizes[i] = Math.random() * 0.35 + 0.08;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.3,
    map: makeSoftCircle(),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.layers.enable(BLOOM_LAYER);
  return points;
}

/* --- Aurore boréale (shader subtil) -------------------------------------- */
function makeAurora() {
  const uniforms = { uTime: { value: 0 }, uOpacity: { value: 0.0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      // bruit simple
      float hash(float n){ return fract(sin(n)*43758.5453); }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.0-2.0*f);
        float a=hash(i.x+i.y*57.0), b=hash(i.x+1.0+i.y*57.0);
        float c=hash(i.x+(i.y+1.0)*57.0), d=hash(i.x+1.0+(i.y+1.0)*57.0);
        return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
      }
      void main(){
        float t = uTime * 0.05;
        float bands = 0.0;
        for(float k=0.0;k<3.0;k+=1.0){
          float y = vUv.y + noise(vec2(vUv.x*3.0 + t + k, k*1.7)) * 0.18;
          float w = smoothstep(0.5,0.0,abs(y-0.55-k*0.06));
          bands += w * (0.4 + 0.6*noise(vec2(vUv.x*6.0 - t*2.0, k)));
        }
        vec3 col = mix(vec3(0.1,0.7,0.5), vec3(0.4,0.3,0.8), vUv.y);
        col = mix(col, vec3(0.2,0.8,0.7), noise(vec2(vUv.x*4.0+t, vUv.y*2.0)));
        float fade = smoothstep(0.0,0.3,vUv.y) * smoothstep(1.0,0.6,vUv.y);
        float alpha = bands * fade * uOpacity * (0.4 + 0.3*sin(uTime*0.2));
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 20), mat);
  mesh.position.set(0, 13, -26);
  mesh.userData.uniforms = uniforms;
  mesh.layers.enable(BLOOM_LAYER);
  return mesh;
}

/* --- Neige multi-profondeur + bokeh chaud -------------------------------- */
function makeSnowLayer({ count, area, depth, size, color, opacity, speed }) {
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count);
  const sway = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * area;
    pos[i * 3 + 1] = Math.random() * 18;
    pos[i * 3 + 2] = depth + (Math.random() - 0.5) * 6;
    vel[i] = (0.4 + Math.random()) * speed;
    sway[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map: makeSoftCircle(),
    transparent: true,
    opacity,
    depthWrite: false,
    sizeAttenuation: true,
    blending: THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.userData = { vel, sway, area };
  points.frustumCulled = false;
  return points;
}

function makeBokeh() {
  const count = 60;
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count);
  const sway = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const warm = [new THREE.Color(0xffd79a), new THREE.Color(0xffb36b), new THREE.Color(0xfff0c8)];
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 16;
    pos[i * 3 + 1] = Math.random() * 8;
    pos[i * 3 + 2] = 2 + Math.random() * 4; // premier plan
    vel[i] = 0.1 + Math.random() * 0.25;
    sway[i] = Math.random() * Math.PI * 2;
    const c = warm[(Math.random() * warm.length) | 0];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.7,
    map: makeSoftCircle("rgba(255,240,210,0.6)", "rgba(255,240,210,0)"),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.userData = { vel, sway };
  points.frustumCulled = false;
  points.layers.enable(BLOOM_LAYER);
  return points;
}

/* ============================= classe Décor ============================== */
export class Environment {
  constructor(scene, renderer, quality) {
    this.scene = scene;
    this.quality = quality;

    scene.background = makeSkyBackground();
    this.envMap = makeEnvMap();
    scene.environment = this.envMap;
    scene.environmentIntensity = 0.75;
    scene.fog = new THREE.FogExp2(0x121a34, quality.tier === "low" ? 0.03 : 0.028);

    this.ground = makeGround();
    this.village = makeVillage();
    this.forest = makeForest();
    this.moon = makeMoon();
    this.stars = makeStars();
    this.aurora = makeAurora();

    this.snowLayers = [
      makeSnowLayer({ count: quality.snow[0], area: 34, depth: -12, size: 0.1, color: 0xdfeaff, opacity: 0.7, speed: 0.5 }),
      makeSnowLayer({ count: quality.snow[1], area: 26, depth: -2, size: 0.16, color: 0xffffff, opacity: 0.8, speed: 0.7 }),
      // premier plan : plus fin et plus discret (évite les grosses taches en gros plan)
      makeSnowLayer({ count: quality.snow[2], area: 24, depth: 3, size: 0.24, color: 0xffffff, opacity: 0.4, speed: 0.95 }),
    ];
    this.bokeh = makeBokeh();
    // opacités de base, pour pouvoir atténuer le premier plan pendant une ouverture
    this._fgBase = { near: this.snowLayers[2].material.opacity, bokeh: this.bokeh.material.opacity };

    this.group = new THREE.Group();
    this.group.add(
      this.ground, this.village, this.forest, this.moon, this.stars, this.aurora,
      ...this.snowLayers, this.bokeh,
    );
    scene.add(this.group);

    // lumières d'ambiance
    this.lights = this._makeLights();
    scene.add(this.lights.group);
  }

  _makeLights() {
    const group = new THREE.Group();
    // Clair de lune (clé froide, ombres douces)
    const moon = new THREE.DirectionalLight(0xbcd0ff, 1.5);
    moon.position.set(-9, 12, 4);
    moon.castShadow = true;
    moon.shadow.mapSize.set(this.quality.shadowMap, this.quality.shadowMap);
    moon.shadow.camera.near = 1;
    moon.shadow.camera.far = 40;
    moon.shadow.camera.left = -7;
    moon.shadow.camera.right = 7;
    moon.shadow.camera.top = 7;
    moon.shadow.camera.bottom = -7;
    moon.shadow.normalBias = 0.025;
    moon.shadow.bias = -0.0002;
    moon.shadow.radius = 3;
    group.add(moon, moon.target);

    // Remplissage hémisphérique (ciel/sol)
    const hemi = new THREE.HemisphereLight(0x3a4a86, 0x0a0c18, 0.55);
    group.add(hemi);

    // Chaleur du village (fill chaud, côté opposé à la lune)
    const warm = new THREE.PointLight(0xffb060, 18, 26, 2);
    warm.position.set(6, 3.2, 1);
    group.add(warm);

    // Lueur rasante dorée devant la scène (fait briller les ors)
    const rim = new THREE.PointLight(0xffd9a0, 16, 18, 2);
    rim.position.set(-0.5, 1.6, 5.5);
    group.add(rim);

    // Clé chaude dédiée aux présents, en légère plongée
    const key = new THREE.SpotLight(0xffe2b4, 26, 14, Math.PI / 5, 0.5, 2);
    key.position.set(2.2, 5.5, 4);
    key.target.position.set(0, 0.4, 0);
    group.add(key, key.target);

    return { group, moon, hemi, warm, rim, key };
  }

  update(dt, t, parallax) {
    // Neige qui tombe + dérive
    for (const layer of this.snowLayers) {
      const p = layer.geometry.attributes.position.array;
      const { vel, sway, area } = layer.userData;
      for (let i = 0; i < vel.length; i++) {
        p[i * 3 + 1] -= vel[i] * dt;
        p[i * 3] += Math.sin(t * 0.6 + sway[i]) * 0.12 * dt;
        if (p[i * 3 + 1] < -0.3) {
          p[i * 3 + 1] = 16 + Math.random() * 2;
          p[i * 3] = (Math.random() - 0.5) * area;
        }
      }
      layer.geometry.attributes.position.needsUpdate = true;
    }
    // Bokeh chaud qui s'élève doucement
    const bp = this.bokeh.geometry.attributes.position.array;
    const bu = this.bokeh.userData;
    for (let i = 0; i < bu.vel.length; i++) {
      bp[i * 3 + 1] += bu.vel[i] * dt;
      bp[i * 3] += Math.sin(t * 0.4 + bu.sway[i]) * 0.1 * dt;
      if (bp[i * 3 + 1] > 9) bp[i * 3 + 1] = -0.5;
    }
    this.bokeh.geometry.attributes.position.needsUpdate = true;

    // Aurore
    this.aurora.userData.uniforms.uTime.value = t;

    // Parallaxe : le fond réagit légèrement au regard
    if (parallax) {
      this.stars.position.x = parallax.x * 1.2;
      this.stars.position.y = parallax.y * 0.6;
      this.moon.position.x = -13 + parallax.x * 0.8;
    }
  }

  setAuroraOpacity(v) {
    this.aurora.userData.uniforms.uOpacity.value = v;
  }

  // Atténue la neige/bokeh de premier plan (0 = effacé, 1 = normal)
  get foregroundNear() {
    return this.snowLayers[2].material;
  }
  get foregroundBokeh() {
    return this.bokeh.material;
  }
}
