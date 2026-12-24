/* =========================================================================
   Configuration centralisée — contenu métier & direction artistique
   -------------------------------------------------------------------------
   C'est le seul fichier à éditer pour personnaliser les cadeaux, les
   messages, les couleurs et la date d'ouverture. Rien de visuel n'est
   codé en dur ailleurs.
   ========================================================================= */

/* --- Mode développement ---------------------------------------------------
   `import.meta.env.DEV` vaut true avec `npm run dev` et false dans le build
   de production (`npm run build`). Le panneau de test et l'ouverture
   immédiate n'existent donc QUE pendant le développement : le build publié
   sur GitHub Pages reste verrouillé jusqu'au 25 décembre.                    */
export const DEV = import.meta.env.DEV;

/* --- Date cible : 25 décembre 00:00, heure de Paris -----------------------
   Paris est en CET (UTC+1) en hiver, donc 25 déc. 00:00 Paris == 24 déc.
   23:00 UTC. On vise l'année courante, puis l'année suivante une fois la
   date passée (rollover automatique).                                        */
export function getTargetDate(now = new Date()) {
  const year = now.getUTCFullYear();
  let target = new Date(Date.UTC(year, 11, 24, 23, 0, 0)); // 24 déc 23:00 UTC
  if (now.getTime() >= target.getTime()) {
    target = new Date(Date.UTC(year + 1, 11, 24, 23, 0, 0));
  }
  return target;
}

export const TARGET = getTargetDate();

/* --- Clés de persistance locale ------------------------------------------ */
export const STORAGE = {
  opened: "xmas27.opened.v2",
  unlock: "xmas27.devUnlock.v2",
  owner: "xmas27.owner.v2",
  sound: "xmas27.sound.v2",
  imgPrefix: "xmas27.img.", // + id du cadeau -> dataURL de la photo
  gifts: "xmas27.gifts.v2", // définitions de cadeaux personnalisées (JSON)
  preview: "xmas27.previewLocked.v2", // simulation « visiteur verrouillé »
};

/* --- Mot de passe du mode privé (propriétaire) ----------------------------
   AVERTISSEMENT : contrôle 100% CÔTÉ CLIENT, donc PAS une sécurité réelle
   (le mot de passe est dans le code livré). Il sert juste à éviter qu'un
   visiteur ouvre les cadeaux en avance ou modifie la configuration. En
   développement (npm run dev), le mode privé est automatiquement actif.    */
export const OWNER_PASSWORD = "123";

/* --- Textes d'ambiance (typographie intégrée à la scène) ------------------ */
export const COPY = {
  title: "Joyeux Noël",
  countdownLabel: "Ouverture dans",
  countdownSub: "le 25 décembre à minuit, heure de Paris",
  unlockedTitle: "C'est Noël",
  unlockedSub: "Approche-toi d'un présent pour l'ouvrir",
  lockedHint: "Encore un peu de patience… minuit approche",
  finaleTitle: "Joyeux Noël",
  finaleSub: "Que la magie de cette nuit t'accompagne toute l'année",
};

/* =========================================================================
   Palettes d'emballage réutilisables (direction « nuit · or · bordeaux »)
   -------------------------------------------------------------------------
   Un cadeau = une PALETTE (papier/ruban/lueur) + un TYPE de révélation. Cela
   permet d'ajouter de nouveaux présents cohérents depuis l'espace privé.
   ========================================================================= */
export const PALETTES = [
  {
    name: "Nuit & Or",
    paper: { base: "#1b2450", accent: "#caa24a" },
    paperFinish: { roughness: 0.52, sheen: 0.9, sheenColor: "#5a6bb0" },
    ribbon: { color: "#d9b25a", metalness: 1.0, roughness: 0.28, clearcoat: 1 },
    glow: "#ffd98a",
  },
  {
    name: "Bordeaux & Or",
    paper: { base: "#5a1526", accent: "#d8a24e" },
    paperFinish: { roughness: 0.5, sheen: 1.0, sheenColor: "#8a2540" },
    ribbon: { color: "#e8c074", metalness: 1.0, roughness: 0.3, clearcoat: 1 },
    glow: "#ff9bb0",
  },
  {
    name: "Sapin & Nacre",
    paper: { base: "#123a30", accent: "#c7a24c" },
    paperFinish: { roughness: 0.48, sheen: 0.85, sheenColor: "#2e6f5b" },
    ribbon: { color: "#eef2f0", metalness: 0.35, roughness: 0.22, clearcoat: 1, pearl: true },
    glow: "#8fe6ff",
  },
  {
    name: "Prune & Or",
    paper: { base: "#3a1f4d", accent: "#cda24e" },
    paperFinish: { roughness: 0.5, sheen: 0.9, sheenColor: "#6a4a86" },
    ribbon: { color: "#dcb36a", metalness: 1.0, roughness: 0.3, clearcoat: 1 },
    glow: "#e8c0ff",
  },
  {
    name: "Ardoise & Argent",
    paper: { base: "#20293a", accent: "#b9c4d6" },
    paperFinish: { roughness: 0.5, sheen: 0.8, sheenColor: "#4a5a74" },
    ribbon: { color: "#e6ecf4", metalness: 0.6, roughness: 0.2, clearcoat: 1, pearl: true },
    glow: "#bfe0ff",
  },
];

/* Types de révélation proposés dans l'éditeur. */
export const GIFT_TYPES = [
  { value: "star", label: "Étoile" },
  { value: "heart", label: "Cœur" },
  { value: "gem", label: "Gemme" },
  { value: "photo", label: "Photo" },
  { value: "letter", label: "Lettre" },
];

const TREASURE_BY_TYPE = {
  star: { color: "#ffe6a6", accent: "#fff4d6", metalness: 1, roughness: 0.18 },
  heart: { color: "#ff6f91", accent: "#ffd1dc", metalness: 0.9, roughness: 0.2 },
  gem: { color: "#7fdfff", accent: "#d6f6ff", metalness: 0.2, roughness: 0.05, gem: true },
};

/* Présents par défaut (si aucune configuration personnalisée n'est stockée). */
export const DEFAULT_GIFTS = [
  { id: "etoile", type: "star", palette: 0, title: "Une étoile pour toi", message: "Que cette étoile illumine tout ton Noël.", image: null, letter: "" },
  { id: "coeur", type: "heart", palette: 1, title: "Avec tout mon cœur", message: "Joyeux Noël, du fond du cœur.", image: null, letter: "" },
  { id: "tresor", type: "gem", palette: 2, title: "Un petit trésor", message: "Parce que tu es précieux·se, à mes yeux.", image: null, letter: "" },
];

/* Fabrique la configuration complète d'un présent à partir de sa définition
   (type + palette) : c'est ce que consomme le constructeur 3D.             */
export function resolveGift(def) {
  const pal = PALETTES[def.palette] || PALETTES[0];
  return {
    id: def.id,
    reveal: def.type,
    title: def.title ?? "",
    message: def.message ?? "",
    letter: def.letter ?? "",
    image: def.image ?? null,
    paper: pal.paper,
    paperFinish: pal.paperFinish,
    ribbon: pal.ribbon,
    glow: pal.glow,
    treasure: TREASURE_BY_TYPE[def.type] || TREASURE_BY_TYPE.star,
  };
}
