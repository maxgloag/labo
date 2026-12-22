# Labo

Petites applis statiques (PWA), une par dossier de `public/`. Vanilla JS (ESM), sans framework, sans build.
Seule dépendance : `@playwright/test` 1.66.0 (tests, jamais en ligne). Code, commentaires et commits en anglais ; textes d'interface en français.

## Règles d'une appli
- Statique : aucun serveur, aucun secret, aucune donnée perso envoyée, aucun appel vers une autre origine.
- Tout sous `/<slug>/` (manifeste : `id`, `start_url`, `scope`) ; clés `localStorage` et `sessionStorage` préfixées `<slug>:`,
  caches `<slug>-`, bases IndexedDB `<slug>` ; service worker de portée `/<slug>/` qui ne touche qu'à ses caches.
- Créer : `npm run new -- <slug> "<Nom>" "<Description>"`, puis `npm run icons -- <slug>`. Ne pas modifier `modele/` pour une seule appli.
- Un seul dossier d'appli par PR (`public/<slug>/`, `tests/apps/<slug>.spec.js`, l'entrée de `public/apps.json`).
- PR normale, jamais en brouillon : un brouillon n'est pas fusionné tout seul.

## Ce qui attend Maxime
Tout fichier hors appli : `public/index.html`, `public/404.html`, `public/_headers`, `scripts/`, `tests/*`, `modele/`, `.github/`,
`package*.json`, `wrangler.jsonc`, `README.md`, ce fichier. Une PR qui en touche un attend sa revue ; la même PR peut aussi toucher une appli.
Suppression d'une appli, ou entrée retirée de `apps.json` : refusé par `scripts/scope.mjs`, à demander à Maxime.

## Vérification
```
node --test && npx playwright test
```
(`npx playwright install chromium webkit` une fois.) Ajoute le test propre à l'appli dans `tests/apps/<slug>.spec.js`.

## Fusion et mise en ligne
Ne lance jamais `gh pr merge` : GitHub fusionne seul quand `tests` est vert (PR d'appli) ou après la revue de Maxime (le reste).
Après la fusion, compare la version en ligne (`https://labo.<compte>.workers.dev/<slug>/`) à `main` : mêmes fichiers, même contenu.
