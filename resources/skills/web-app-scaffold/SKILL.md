---
name: web-app-scaffold
description: Crée un projet web moderne (site vitrine, SPA, petite API) de façon reproductible, avec build vérifié. Utiliser pour toute demande « crée un site / une appli / un prototype ».
metadata:
  author: noagent
  version: "1.0"
---

# Créer un projet web

## Quand l'utiliser
- Site vitrine, landing page, portfolio, app React/Vue/Svelte, petite API Node ou Python.

## Procédure
1. **Vérifier l'environnement** : `node -v`, `npm -v` (ou `python --version`). Si absent, le signaler — ne pas inventer de commande d'installation système sans accord.
2. **Scaffolder** dans un sous-dossier dédié du workspace (jamais à la racine si elle contient déjà des fichiers) :
   - Vite vanilla/React : `npm create vite@latest <nom> -- --template <vanilla|react-ts>` puis `npm install`.
   - API Python : créer `pyproject.toml` ou `requirements.txt`, puis un venv (`python -m venv .venv`).
3. **Écrire le code** par petites étapes avec `write_file`, puis `edit_file` pour les retouches.
4. **Vérifier** : `npm run build` (ou équivalent). Lire la sortie. Corriger jusqu'à code de sortie 0.
5. **Lancer** avec `start_process` (jamais `run_command` pour un serveur), puis `process_logs` pour lire l'URL locale et confirmer.
6. **Résumer** : arborescence créée, commandes exactes pour relancer, limites connues.

## Pièges fréquents
- Chemins Windows : utiliser `path.join` côté Node, pas de `/` en dur dans les scripts.
- Ne pas committer `node_modules` (ajouter un `.gitignore`).
- Ne pas réinstaller des dépendances déjà présentes : vérifier `package.json` d'abord.

## Critère d'acceptation type
- `npm run build` réussit ; le serveur répond sur son port ; la page principale contient le titre demandé.
