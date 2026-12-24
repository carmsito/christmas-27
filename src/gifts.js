/* =========================================================================
   Modélisation procédurale des présents
   -------------------------------------------------------------------------
   Chaque présent est un assemblage riche : corps à arêtes arrondies, papier
   damassé gaufré, rubans croisés en relief, couvercle INDÉPENDANT, nœud
   élégant, intérieur réellement modélisé et sa source lumineuse, plus un
   trésor caché à la révélation unique. Rien n'est un simple cube.
   ========================================================================= */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  makePaperColorTexture,
  makePaperNormalTexture,
  makePearlTexture,
  makeLetterTexture,
} from "./textures.js";

/* Dimensions de référence d'un présent (le corps). */
const W = 1.0;
const H = 0.78;
const D = 1.0;
const LID_H = 0.2;
const LID_OVER = 0.06; // débord du couvercle
const RADIUS = 0.055;

/* Disposition dynamique : les présents forment un arc composé (le centre en
   « héros », légèrement avancé et plus grand), pour un nombre quelconque.   */
export function computeLayout(i, n) {
  if (n <= 1) return { pos: [0, 0, 0.35], rotY: -0.05, scale: 1.16 };
  const spread = Math.min(1.95, 4.8 / n);
  const span = (n - 1) * spread;
  const x = -span / 2 + i * spread;
  const mid = (n - 1) / 2;
  const d = i - mid;
  const centerness = 1 - Math.min(1, Math.abs(d) / (mid || 1));
  const z = -0.4 + centerness * 0.95;
  const rotY = -d * 0.26;
  const scale = 0.94 + centerness * 0.22;
  return { pos: [x, 0, z], rotY, scale };
}

/* ---------------------------------------------------------------- matières */
function buildMaterials(cfg, quality) {
  const paperMap = makePaperColorTexture(cfg.paper, cfg.id.length);
  const paperNormal = makePaperNormalTexture(cfg.id.length);
  const repeat = 1.35;
  paperMap.repeat.set(repeat, repeat);
  paperNormal.repeat.set(repeat, repeat);

  const paper = new THREE.MeshPhysicalMaterial({
    map: paperMap,
    normalMap: paperNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: cfg.paperFinish.roughness,
    metalness: 0.0,
    sheen: cfg.paperFinish.sheen,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(cfg.paperFinish.sheenColor),
    clearcoat: 0.12,
    clearcoatRoughness: 0.6,
    envMapIntensity: 1.1,
  });

  const ribbonParams = {
    color: new THREE.Color(cfg.ribbon.color),
    metalness: cfg.ribbon.metalness,
    roughness: cfg.ribbon.roughness,
    clearcoat: cfg.ribbon.clearcoat ?? 0.8,
    clearcoatRoughness: 0.18,
    anisotropy: 0.5, // lustre satiné directionnel
    anisotropyRotation: Math.PI / 2,
    envMapIntensity: 1.6,
  };
  if (cfg.ribbon.pearl) {
    ribbonParams.map = makePearlTexture();
    ribbonParams.iridescence = 0.6;
    ribbonParams.iridescenceIOR = 1.3;
  }
  const ribbon = new THREE.MeshPhysicalMaterial(ribbonParams);

  // Intérieur : parois sombres + fond qui s'illumine à l'ouverture
  const innerWall = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.paper.base).multiplyScalar(0.35),
    roughness: 0.9,
    metalness: 0,
    side: THREE.BackSide,
  });
  const innerGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.glow),
    emissive: new THREE.Color(cfg.glow),
    emissiveIntensity: 0,
    roughness: 0.4,
    toneMapped: true,
  });

  // tapisserie intérieure claire (donne l'effet « boîte ouverte garnie »)
  const liner = new THREE.MeshStandardMaterial({ color: 0xece2cf, roughness: 0.85, metalness: 0 });

  return { paper, ribbon, innerWall, innerGlow, liner, quality };
}

/* --------------------------------------------------------------- rubans */
function crossRibbons(width, height, depth, mat, thickness = 0.1) {
  const g = new THREE.Group();
  const t = thickness;
  const bandX = new THREE.Mesh(
    new RoundedBoxGeometry(t, height + 0.004, depth + 0.02, 3, t * 0.4),
    mat,
  );
  const bandZ = new THREE.Mesh(
    new RoundedBoxGeometry(width + 0.02, height + 0.006, t, 3, t * 0.4),
    mat,
  );
  g.add(bandX, bandZ);
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/* --------------------------------------------- conteneur (boîte ouverte) */
// Base d'une boîte cadeau : fond + 4 parois, DESSUS OUVERT, intérieur tapissé.
// Le couvercle (séparé) la referme ; une fois retiré, on voit réellement dedans.
function createOpenBox(outerMat, linerMat) {
  const g = new THREE.Group();
  const t = 0.085;
  const wallFB = new RoundedBoxGeometry(W, H, t, 3, 0.03);
  const wallLR = new RoundedBoxGeometry(t, H, D - t * 1.7, 3, 0.03);

  const floor = new THREE.Mesh(new RoundedBoxGeometry(W, 0.14, D, 3, 0.03), outerMat);
  floor.position.y = 0.07;

  const mk = (geo, x, z) => {
    const m = new THREE.Mesh(geo, outerMat);
    m.position.set(x, H / 2, z);
    return m;
  };
  const walls = [
    mk(wallFB, 0, D / 2 - t / 2),
    mk(wallFB, 0, -(D / 2 - t / 2)),
    mk(wallLR, -(W / 2 - t / 2), 0),
    mk(wallLR, W / 2 - t / 2, 0),
  ];

  // Tapisserie intérieure (plans orientés vers le centre)
  const inW = W - 2 * t, inD = D - 2 * t, inH = H - 0.12;
  const yc = 0.12 + inH / 2;
  const linerFB = new THREE.PlaneGeometry(inW, inH);
  const linerLR = new THREE.PlaneGeometry(inD, inH);
  const liner = (geo, x, z, ry) => {
    const m = new THREE.Mesh(geo, linerMat);
    m.position.set(x, yc, z);
    m.rotation.y = ry;
    return m;
  };
  const liners = [
    liner(linerFB, 0, D / 2 - t - 0.002, Math.PI),
    liner(linerFB, 0, -(D / 2 - t) + 0.002, 0),
    liner(linerLR, -(W / 2 - t) + 0.002, 0, Math.PI / 2),
    liner(linerLR, W / 2 - t - 0.002, 0, -Math.PI / 2),
  ];

  [floor, ...walls].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  });
  liners.forEach((m) => g.add(m));
  return g;
}

// Rubans qui descendent sur les 4 faces (ne barrent PAS l'ouverture du dessus).
function sideRibbons(mat, w = 0.12) {
  const g = new THREE.Group();
  const sFB = new RoundedBoxGeometry(w, H + 0.012, 0.04, 2, 0.018);
  const sLR = new RoundedBoxGeometry(0.04, H + 0.012, w, 2, 0.018);
  const place = (geo, x, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, H / 2, z);
    m.castShadow = true;
    g.add(m);
  };
  place(sFB, 0, D / 2 + 0.01);
  place(sFB, 0, -(D / 2 + 0.01));
  place(sLR, -(W / 2 + 0.01), 0);
  place(sLR, W / 2 + 0.01, 0);
  return g;
}

/* ------------------------------------------------------------- nœuds */
// Profil de ruban (rectangle à coins arrondis) pour un vrai ruban satin.
function ribbonProfile(width, thick) {
  const w = width / 2;
  const t = thick / 2;
  const r = Math.min(t * 0.85, width * 0.14);
  const s = new THREE.Shape();
  s.moveTo(-w + r, -t);
  s.lineTo(w - r, -t);
  s.quadraticCurveTo(w, -t, w, -t + r);
  s.lineTo(w, t - r);
  s.quadraticCurveTo(w, t, w - r, t);
  s.lineTo(-w + r, t);
  s.quadraticCurveTo(-w, t, -w, t - r);
  s.lineTo(-w, -t + r);
  s.quadraticCurveTo(-w, -t, -w + r, -t);
  return s;
}

// Ruban : profil plat balayé le long d'une courbe (méthode « sweep »).
function sweptRibbon(pts, mat, width = 0.13, thick = 0.028) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const steps = Math.max(26, pts.length * 12);
  const geo = new THREE.ExtrudeGeometry(ribbonProfile(width, thick), {
    steps, bevelEnabled: false, extrudePath: curve,
  });
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

// Petite pampille (médaillon suspendu) comme sur la réf. bleu nuit/or.
function createCharm(mat) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 10, 22), mat);
  ring.position.y = 0.03;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 26), mat);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = -0.03;
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 12), mat);
  bead.position.y = -0.03;
  bead.position.z = 0.01;
  g.add(ring, disc, bead);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// Nœud satin : boucles balayées + pans qui s'enroulent + cœur + pampille.
function createSatinBow(mat) {
  const g = new THREE.Group();
  const loop = (dir) => [
    [0, 0.0, 0.0],
    [dir * 0.1, 0.14, 0.05],
    [dir * 0.25, 0.12, 0.02],
    [dir * 0.28, -0.02, -0.03],
    [dir * 0.14, -0.07, 0.0],
    [0.0, 0.0, 0.03],
  ];
  g.add(sweptRibbon(loop(1), mat, 0.15, 0.03));
  g.add(sweptRibbon(loop(-1), mat, 0.15, 0.03));
  // deux petites boucles intérieures, plus dressées
  const inner = (dir) => [
    [0, 0.0, 0.02],
    [dir * 0.05, 0.1, 0.05],
    [dir * 0.12, 0.08, 0.03],
    [dir * 0.1, 0.0, 0.0],
    [0, 0.0, 0.02],
  ];
  g.add(sweptRibbon(inner(1), mat, 0.1, 0.026));
  g.add(sweptRibbon(inner(-1), mat, 0.1, 0.026));
  // pans qui s'enroulent sur le dessus du couvercle (vers l'avant)
  g.add(sweptRibbon([[0.03, 0.0, 0.05], [0.12, -0.02, 0.16], [0.05, -0.03, 0.26], [0.14, -0.04, 0.34]], mat, 0.12, 0.026));
  g.add(sweptRibbon([[-0.03, 0.0, 0.05], [-0.1, -0.02, 0.17], [-0.04, -0.03, 0.27], [-0.13, -0.04, 0.35]], mat, 0.12, 0.026));
  // cœur du nœud
  const knot = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.09, 0.1, 4, 0.03), mat);
  knot.position.y = 0.02;
  knot.castShadow = true;
  g.add(knot);
  // pampille suspendue à l'avant
  const charm = createCharm(mat);
  charm.position.set(0, -0.06, 0.12);
  g.add(charm);
  return g;
}

/* ----------------------------------------------------------- trésors */
function starShape(outer = 0.42, inner = 0.18, pts = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < pts * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    i === 0 ? s.moveTo(x, y) : s.lineTo(x, y);
  }
  s.closePath();
  return s;
}
function heartShape() {
  const s = new THREE.Shape();
  const k = 0.013;
  s.moveTo(25 * k, 25 * k);
  s.bezierCurveTo(25 * k, 25 * k, 20 * k, 0, 0, 0);
  s.bezierCurveTo(-30 * k, 0, -30 * k, 35 * k, -30 * k, 35 * k);
  s.bezierCurveTo(-30 * k, 55 * k, -10 * k, 77 * k, 25 * k, 95 * k);
  s.bezierCurveTo(60 * k, 77 * k, 80 * k, 55 * k, 80 * k, 35 * k);
  s.bezierCurveTo(80 * k, 35 * k, 80 * k, 0, 50 * k, 0);
  s.bezierCurveTo(35 * k, 0, 25 * k, 25 * k, 25 * k, 25 * k);
  return s;
}

// Trésor encadré : la « forme » devient une PHOTO ou une LETTRE (parchemin),
// présentée dans un cadre assorti au ruban, qui s'élève face caméra.
function createFramedTreasure(cfg, tex, type) {
  const group = new THREE.Group();
  const card = new THREE.Group();

  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let aspect = 1;
  const img = tex.image;
  if (img && img.width && img.height) aspect = img.width / img.height;
  const maxDim = type === "letter" ? 0.98 : 0.84;
  let w = maxDim, h = maxDim;
  if (aspect >= 1) h = maxDim / aspect;
  else w = maxDim * aspect;

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.ribbon.color),
    metalness: cfg.ribbon.pearl ? 0.4 : 1,
    roughness: 0.26,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
    emissive: new THREE.Color(cfg.glow),
    emissiveIntensity: 0.05,
    envMapIntensity: 1.6,
  });
  const border = type === "letter" ? 0.09 : 0.14;
  const frame = new THREE.Mesh(new RoundedBoxGeometry(w + border, h + border, 0.06, 4, 0.03), frameMat);
  frame.castShadow = true;
  card.add(frame);

  // Image/lettre NON émissive : affichée nette, sans glow. On PLAFONNE sa
  // luminance (color < 1) pour qu'elle reste SOUS le seuil de bloom — ainsi
  // même une image très claire ne se transforme jamais en tache lumineuse.
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xededed, toneMapped: true });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
  face.position.z = 0.035;
  card.add(face);

  group.add(card);
  // lumière faible : la photo/lettre se suffit à elle-même (sinon ça bloome)
  const light = new THREE.PointLight(new THREE.Color(cfg.glow), 0, 6, 2);
  group.add(light);
  group.userData = { mesh: card, light, type, lightMax: 0.3 };
  return group;
}

function createTreasure(cfg, quality, imageTex) {
  if (imageTex) return createFramedTreasure(cfg, imageTex, "photo");
  if (cfg.reveal === "letter") {
    return createFramedTreasure(cfg, makeLetterTexture(cfg.title, cfg.letter || cfg.message), "letter");
  }

  const group = new THREE.Group();
  const t = cfg.treasure;
  let mesh;

  if (cfg.reveal === "star") {
    const geo = new THREE.ExtrudeGeometry(starShape(0.52, 0.22), {
      depth: 0.18, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, steps: 1,
    });
    geo.center();
    mesh = new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({
        color: t.color, metalness: 1, roughness: 0.16,
        emissive: new THREE.Color(cfg.glow), emissiveIntensity: 0.25,
        clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.6,
      }),
    );
  } else if (cfg.reveal === "heart") {
    const geo = new THREE.ExtrudeGeometry(heartShape(), {
      depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, steps: 1,
    });
    geo.center();
    mesh = new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({
        color: t.color, metalness: 0.9, roughness: 0.22,
        emissive: new THREE.Color(cfg.glow), emissiveIntensity: 0.3,
        clearcoat: 1, clearcoatRoughness: 0.15,
        iridescence: 0.5, iridescenceIOR: 1.4, envMapIntensity: 1.5,
      }),
    );
    mesh.rotation.z = Math.PI; // pointe vers le bas
  } else {
    // gem : cristal facetté
    const geo = new THREE.OctahedronGeometry(0.46, 0);
    geo.scale(0.85, 1.3, 0.85);
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: t.color, metalness: 0, roughness: 0.03,
      transmission: quality.transmission ? 0.92 : 0,
      opacity: quality.transmission ? 1 : 0.85,
      transparent: !quality.transmission,
      thickness: 0.6, ior: 1.8, dispersion: quality.transmission ? 1.2 : 0,
      emissive: new THREE.Color(cfg.glow), emissiveIntensity: 0.22,
      clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.0,
      flatShading: true,
    });
    mesh = new THREE.Mesh(geo, gemMat);
  }
  mesh.castShadow = false;
  group.add(mesh);

  // Lumière propre au trésor
  const light = new THREE.PointLight(new THREE.Color(cfg.glow), 0, 6, 2);
  group.add(light);

  group.userData = { mesh, light, type: cfg.reveal, lightMax: 1.6 };
  return group;
}

/* -------------------------------------------------------- assemblage */
export function buildGift(cfg, index, total, quality, imageTex = null) {
  const mats = buildMaterials(cfg, quality);
  const root = new THREE.Group();
  const L = computeLayout(index, total);
  root.position.set(L.pos[0], L.pos[1], L.pos[2]);
  root.rotation.y = L.rotY;
  root.scale.setScalar(L.scale);

  // socle pivot (pour le flottement sans casser le layout)
  const bob = new THREE.Group();
  root.add(bob);

  /* --- corps : conteneur à dessus ouvert --- */
  const body = createOpenBox(mats.paper, mats.liner);
  bob.add(body);

  const bodyRibbons = sideRibbons(mats.ribbon, 0.12);
  bob.add(bodyRibbons);

  /* --- intérieur : fond lumineux + source --- */
  const inner = new THREE.Group();
  const glowDisc = new THREE.Mesh(
    new THREE.CircleGeometry((W - 0.22) / 2, 32),
    mats.innerGlow,
  );
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.position.y = 0.135;
  inner.add(glowDisc);
  // source lumineuse interne (éteinte au départ)
  const innerLight = new THREE.PointLight(new THREE.Color(cfg.glow), 0, 4, 2);
  innerLight.position.set(0, 0.25, 0);
  inner.add(innerLight);
  bob.add(inner);

  /* --- couvercle INDÉPENDANT --- */
  const lid = new THREE.Group();
  const lidBox = new THREE.Mesh(
    new RoundedBoxGeometry(W + LID_OVER, LID_H, D + LID_OVER, 5, RADIUS),
    mats.paper,
  );
  lidBox.castShadow = true;
  lidBox.receiveShadow = true;
  lid.add(lidBox);
  const lidRibbons = crossRibbons(W + LID_OVER, LID_H, D + LID_OVER, mats.ribbon, 0.1);
  lid.add(lidRibbons);
  const bow = createSatinBow(mats.ribbon);
  bow.position.y = LID_H / 2 + 0.02;
  lid.add(bow);
  lid.position.y = H + LID_H / 2 - 0.01;
  bob.add(lid);

  /* --- trésor caché --- */
  const treasure = createTreasure(cfg, quality, imageTex);
  treasure.position.y = H * 0.45;
  treasure.scale.setScalar(0.001);
  treasure.visible = false;
  bob.add(treasure);

  root.userData = {
    index,
    id: cfg.id,
    cfg,
    layout: L,
    bob,
    body,
    bodyRibbons,
    inner,
    innerGlow: mats.innerGlow,
    innerLight,
    lid,
    lidBox,
    lidRibbons,
    bow,
    treasure,
    status: "closed", // closed | opening | open
    materials: mats,
  };

  return root;
}

export const GIFT_DIMS = { W, H, D, LID_H };
