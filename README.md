# Joyeux Noël — expérience 3D immersive

Une single-page **100 % statique** (Vite + Three.js + GSAP) : une nuit de Noël
féerique où trois présents (ou plus) s'ouvrent dans une mise en scène
cinématographique, et révèlent une forme, une **photo** ou une **lettre
manuscrite**.

Pensée **mobile d'abord**, déployable telle quelle sur **GitHub Pages**.

## Lancer en local

```bash
npm install
npm run dev      # http://localhost:8731/
```

En développement, le **mode privé** (propriétaire) est actif automatiquement :
on peut ouvrir les présents avant l'heure et accéder au gestionnaire.

## Construire / prévisualiser

```bash
npm run build    # produit dist/ (statique)
npm run preview
```

## Déploiement GitHub Pages

- Le `base` est fixé à `/christmas-27/` (nom du dépôt) dans `vite.config.js`.
- Workflow prêt : `.github/workflows/deploy.yml`.
  1. Pousser sur `main`.
  2. Repo → **Settings → Pages → Source : GitHub Actions**.
  3. Le site se publie sur `https://<utilisateur>.github.io/christmas-27/`.

Aucun backend, aucune base de données, aucune clé API. Tout (polices, textures,
sons) est bundlé ou généré procéduralement.

## Verrouillage temporel

Les présents se déverrouillent le **25 décembre à 00:00, heure de Paris**
(`src/config.js` → `getTargetDate`). Avant l'heure, un visiteur qui touche un
présent déclenche une petite animation + un message ; aucune ouverture.

> ⚠️ **Ce n'est pas une sécurité réelle.** Le verrouillage est entièrement
> côté client : les messages sont dans le code livré et l'horloge locale peut
> être modifiée. À n'utiliser que pour l'effet de surprise.

## Espace privé (propriétaire)

Accès : **appui long dans le coin haut-droit** de l'écran (ou bouton « privé »
en développement). En production, un **mot de passe** est demandé
(`OWNER_PASSWORD` dans `src/config.js`, `123` par défaut — à changer ;
rappel : non sécurisé car présent dans le bundle).

Une fois entré, on peut :

- **Ajouter / supprimer** des présents (nombre quelconque, disposition auto).
- Choisir pour chacun : **type de révélation** (étoile, cœur, gemme, photo,
  lettre), **emballage** (palette), **titre**, **message**.
- Pour une **photo** : téléverser une image (redimensionnée, stockée en
  `localStorage`).
- Pour une **lettre** : saisir le texte (rendu sur parchemin, écriture de
  style).
- Aperçu « c'est Noël », tout ouvrir, refermer.

Enregistrer → la page se recharge avec la nouvelle configuration.

### Images par fichier (alternative)

On peut aussi déposer des fichiers dans `public/gifts/` et renseigner le chemin
dans `src/config.js` (`image: "gifts/mon-image.jpg"`). Utile pour livrer des
images avec le site plutôt que par appareil.

## Personnalisation rapide (code)

Tout le contenu est dans `src/config.js` :

- `DEFAULT_GIFTS` — les présents par défaut (type, palette, titre, message).
- `PALETTES` — les emballages réutilisables (papier damassé + ruban + lueur).
- `getTargetDate` / `OWNER_PASSWORD` / `COPY` — date, mot de passe, textes.

## Architecture

```
src/
  config.js       contenu & réglages (présents, palettes, date, textes)
  store.js        persistance localStorage + logique temporelle
  textures.js     textures procédurales (damas gaufré, parchemin, neige…)
  gifts.js        modélisation 3D des présents (boîte ouverte, nœud, trésors)
  environment.js  décor nocturne (village, sapins, neige, lune, aurore…)
  sequences.js    mise en scène GSAP (intro, ouverture, final)
  ui.js           interface (compte à rebours, messages, espace privé)
  sound.js        carillons procéduraux (WebAudio), optionnels
  main.js         orchestrateur, rendu, post-processing, interactions
tools/            scripts de capture Playwright (dev uniquement)
```

## Mobile & performances

Trois niveaux de qualité détectés automatiquement (ombres, neige,
post-processing, pixel ratio), pixel ratio adaptatif, repli statique si la 3D
n'est pas disponible.
