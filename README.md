# Labo

Petites applis autonomes (PWA statiques, sans serveur, utilisables hors ligne). Une appli par dossier de `public/`,
servie à `/<appli>/` par un Worker Cloudflare qui ne fait que distribuer des fichiers (assets seuls, sans build).

## Créer une appli

```
npm ci
npm run new -- <slug> "<Nom>" "<Description>"
```

`<slug>` : minuscules, chiffres et tirets, commence par une lettre (`^[a-z][a-z0-9-]*$`).
La commande copie `modele/` dans `public/<slug>/`, son test dans `tests/apps/<slug>.spec.js` et ajoute l'appli à `public/apps.json`.
Ensuite : modifier `public/<slug>/index.html`, puis `npm run icons -- <slug>` après un changement de `icon.svg`.

Règles de chaque appli (vérifiées par `tests/base.spec.js`) : tout sous `/<slug>/`, clés `localStorage` et `sessionStorage`
préfixés `<slug>:`, comme les caches et les bases IndexedDB, jamais de `localStorage.clear()`, un seul service worker de portée `/<slug>/`
(il ne touche jamais aux caches des autres), aucune requête vers une autre origine, aucune erreur console, pas de débordement horizontal.

## Lancer en local

```
npm ci
npx playwright install chromium webkit
npm test
```

`tests/server.mjs` sert une copie de `public/` plus le modèle (`modele-essai`), avec les mêmes en-têtes que `public/_headers`.
Pour voir le site à la main : `node tests/server.mjs`, puis http://127.0.0.1:4173 (le dossier servi est `.tmp/site`).

## Comment ça part en ligne

1. Une PR (normale, pas en brouillon) depuis une branche du dépôt, ouverte par `maxgloag`.
2. Le job `tests` vérifie le périmètre (`scripts/scope.mjs`), puis les tests.
3. Si la PR ne touche qu'une appli (`public/<slug>/**`, `tests/apps/<slug>.spec.js`, `public/apps.json`), `automerge.yml` active la fusion
   automatique : GitHub fusionne (squash) quand `tests` est vert.
4. Tout autre fichier (accueil, `_headers`, scripts, workflows, modèle, `CODEOWNERS`...) a pour propriétaire `maxgloag` : GitHub bloque la fusion.
   L'auteur des PR est `maxgloag` et ne peut pas approuver sa propre PR : Maxime la fusionne lui-même, avec le contournement administrateur.
5. Après la fusion sur `main`, Cloudflare déploie.

Une PR d'appli à la fois : deux ajouts en parallèle se gênent dans `apps.json`, et GitHub ne relance pas les tests sur `main`
après une fusion automatique.

La borne est tenue par GitHub (ruleset + `CODEOWNERS` lu depuis `main`), pas par un script. `scripts/scope.mjs` ajoute seulement :
pas plus d'une appli par PR, pas de suppression d'appli ni de son test, aucune entrée retirée de `apps.json`, pas de lien symbolique.

## Réglages faits une fois

GitHub (dépôt public `maxgloag/labo`), après la fusion de la première PR, car `CODEOWNERS` doit déjà être sur `main` :
- Settings > General : autoriser la fusion automatique (Allow auto-merge) ; ne laisser que Squash ; supprimer la branche après fusion.
- Settings > Rules > Rulesets > Import : `.github/ruleset-main.json` (suppression et force-push interdits, PR obligatoire avec revue du
  propriétaire du code, check `tests` obligatoire ; administrateur : contournement par PR seulement).
- Settings > Actions > General : droits des workflows en lecture par défaut.
- Vérifier que `.github/CODEOWNERS` ne signale aucune erreur de syntaxe (page du fichier sur GitHub).

Cloudflare : Workers & Pages > Create > relier le dépôt `maxgloag/labo`, Worker nommé `labo` (le même nom que dans `wrangler.jsonc`),
branche `main`, commande de build vide, commande de déploiement
`npx wrangler@4.173.1 deploy` (version figée, publiée depuis plus de 7 jours ; à changer à la main dans Cloudflare).
Prévisualisations des autres branches : désactivées (rien n'est construit avant la fusion).

À essayer une fois les réglages faits : une PR qui touche `public/index.html`, tests verts, doit rester bloquée.
