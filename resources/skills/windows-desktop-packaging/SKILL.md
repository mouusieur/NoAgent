---
name: windows-desktop-packaging
description: Produit un installeur Windows (.exe NSIS) et une version portable pour une application Electron ou Node, avec electron-builder. Utiliser pour toute demande de distribution Windows.
metadata:
  author: noagent
  version: "1.0"
---

# Packager une application Electron pour Windows

## Prérequis
- Node.js 20+ et npm. Le packaging Windows est fiable sur un runner Windows (GitHub Actions `windows-latest`).
- `electron-builder` en devDependency ; icône `build/icon.ico` (256 px, PNG embarqué accepté).

## Procédure
1. Vérifier `package.json` : `main` pointe vers le build (ex. `out/main/index.js`), `build.files` inclut le dossier de sortie.
2. Compiler : `npm run build`. Contrôler que `out/main`, `out/preload`, `out/renderer` existent.
3. Packager : `npx electron-builder --win --x64` (installeur NSIS) et `--win portable` si demandé.
4. Sortie attendue dans `release/` : `*-Setup-*.exe` et `*-portable-*.exe`.
5. Tests : lancer l'exécutable généré sur un poste Windows propre, vérifier l'installation, le raccourci et la désinstallation.

## Pièges
- Sans certificat de signature, Windows SmartScreen affiche un avertissement : le documenter, ne pas le masquer.
- Définir `CSC_IDENTITY_AUTO_DISCOVERY=false` si aucun certificat n'est fourni, pour éviter les tentatives de signature.
- Les ressources hors du code (JSON, skills) doivent passer par `extraResources`, sinon elles sont absentes en version packagée.
