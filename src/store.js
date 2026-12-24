/* =========================================================================
   Persistance locale (localStorage) + logique temporelle
   -------------------------------------------------------------------------
   AVERTISSEMENT DE SÉCURITÉ : le verrouillage est entièrement côté client.
   Ce n'est PAS une protection réelle. N'importe qui peut lire les messages
   dans le code source livré, ou modifier l'horloge de sa machine / le
   localStorage pour déverrouiller en avance. À n'utiliser que pour
   l'effet « surprise », jamais pour protéger un secret.
   ========================================================================= */
import { STORAGE, TARGET, DEV } from "./config.js";

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* mode privé / quota : on ignore silencieusement */
  }
}
function safeRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const store = {
  getOpened() {
    try {
      return JSON.parse(safeGet(STORAGE.opened)) || [];
    } catch {
      return [];
    }
  },
  addOpened(id) {
    const list = store.getOpened();
    if (!list.includes(id)) {
      list.push(id);
      safeSet(STORAGE.opened, JSON.stringify(list));
    }
  },
  isOpened(id) {
    return store.getOpened().includes(id);
  },
  resetOpened() {
    safeRemove(STORAGE.opened);
  },

  getDevUnlock() {
    return safeGet(STORAGE.unlock) === "1";
  },
  setDevUnlock(on) {
    on ? safeSet(STORAGE.unlock, "1") : safeRemove(STORAGE.unlock);
  },

  // Mode privé (propriétaire) : activé UNIQUEMENT par mot de passe, en dev
  // comme en prod. Par défaut, tout le monde est « visiteur » (ouverture des
  // présents seulement après minuit). Autorise l'ouverture anticipée + édition.
  getOwner() {
    return safeGet(STORAGE.owner) === "1";
  },
  setOwner(on) {
    on ? safeSet(STORAGE.owner, "1") : safeRemove(STORAGE.owner);
  },

  // Simulation « visiteur verrouillé » : force l'état avant-Noël même en mode
  // privé, pour tester le blocage (secousse + message).
  getPreviewLocked() {
    return safeGet(STORAGE.preview) === "1";
  },
  setPreviewLocked(on) {
    on ? safeSet(STORAGE.preview, "1") : safeRemove(STORAGE.preview);
  },

  // Définitions de cadeaux personnalisées (sinon on retombe sur la config)
  getGiftDefs() {
    try {
      const v = JSON.parse(safeGet(STORAGE.gifts));
      return Array.isArray(v) && v.length ? v : null;
    } catch {
      return null;
    }
  },
  setGiftDefs(arr) {
    safeSet(STORAGE.gifts, JSON.stringify(arr));
  },
  clearGiftDefs() {
    safeRemove(STORAGE.gifts);
  },

  getSound() {
    return safeGet(STORAGE.sound) === "1";
  },
  setSound(on) {
    on ? safeSet(STORAGE.sound, "1") : safeRemove(STORAGE.sound);
  },

  // Photo personnalisée d'un présent (dataURL, redimensionnée avant stockage)
  getImage(id) {
    return safeGet(STORAGE.imgPrefix + id);
  },
  setImage(id, dataUrl) {
    safeSet(STORAGE.imgPrefix + id, dataUrl);
  },
  clearImage(id) {
    safeRemove(STORAGE.imgPrefix + id);
  },
};

/* L'heure cible est-elle atteinte ? */
export function timeReached(now = Date.now()) {
  return now >= TARGET.getTime();
}

/* Les présents sont-ils ouvrables ?
   - visiteur : seulement à partir de minuit le 25 décembre ;
   - mode privé (propriétaire / développement) : toujours.                   */
export function canOpen() {
  if (store.getPreviewLocked()) return false; // simulation visiteur
  return store.getOwner() || timeReached();
}

/* Affiche-t-on l'ambiance « C'est Noël » plutôt que le compte à rebours ?  */
export function isUnlockedVisually() {
  if (store.getPreviewLocked()) return false; // simulation visiteur
  return timeReached() || (store.getOwner() && store.getDevUnlock());
}

/* Détail du compte à rebours restant. */
export function countdownParts(now = Date.now()) {
  let diff = Math.max(0, TARGET.getTime() - now);
  const days = Math.floor(diff / 86400000);
  diff -= days * 86400000;
  const hours = Math.floor(diff / 3600000);
  diff -= hours * 3600000;
  const mins = Math.floor(diff / 60000);
  diff -= mins * 60000;
  const secs = Math.floor(diff / 1000);
  return { days, hours, mins, secs, done: TARGET.getTime() - now <= 0 };
}
