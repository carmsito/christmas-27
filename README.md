# 🎄 Joyeux Noël — site cadeaux 3D

Page unique statique (HTML/CSS/JS + [Three.js](https://threejs.org/)) pensée **mobile**.
Trois cadeaux 3D s'ouvrent avec une animation (couvercle qui s'envole, confettis,
trésor lumineux) une fois le **25 décembre à minuit, heure de Paris**, atteint.

## Fonctionnement

- **Compte à rebours** vers le 25 décembre 00:00 (heure de Paris / CET).
- Avant minuit, les cadeaux sont **verrouillés** : un tap les fait trembler.
- Après minuit, un tap ouvre le cadeau et révèle son message.
- L'état « ouvert » est mémorisé dans le navigateur (`localStorage`).

## Mode test (temporaire) 🔧

En haut de `main.js` :

```js
const TEST_MODE = true; // true = le compte à rebours n'empêche pas d'ouvrir
```

Tant que `TEST_MODE = true`, le compte à rebours reste affiché mais **ne bloque
pas** l'ouverture : un tap ouvre le cadeau immédiatement. **Passe-le à `false`
pour la vraie mise en ligne** (les cadeaux seront alors verrouillés jusqu'au
25 décembre à minuit, heure de Paris).

Bouton ⚙️ en bas à gauche :

- **Déverrouiller maintenant** : affiche l'entête « C'est Noël » (aperçu de l'état de minuit).
- **Réinitialiser les cadeaux** : referme les 3 cadeaux.

> ⚠️ Pense à mettre `TEST_MODE = false` et à masquer / retirer ce panneau avant
> la mise en ligne « réelle ».
> Pour supprimer le panneau : enlève le bloc `#test-panel` + `#test-toggle` dans
> `index.html` et la section « Panneau de test » dans `main.js`.

## Personnaliser les cadeaux

Tout est dans le tableau `GIFTS` en haut de `main.js` :
couleur de la boîte, du ruban, lueur, forme révélée (`star` / `heart` / `gem`),
emoji, titre et message.

## Déploiement GitHub Pages

1. Pousse ces fichiers à la racine de la branche `main`.
2. Repo → **Settings → Pages** → *Source : Deploy from a branch* → branche `main`, dossier `/ (root)`.
3. Le site est dispo sur `https://<utilisateur>.github.io/<repo>/`.

Aucune étape de build : les fichiers sont servis tels quels (Three.js est chargé via CDN).

## Test en local

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

(Un serveur est nécessaire car les modules ES ne se chargent pas via `file://`.)
