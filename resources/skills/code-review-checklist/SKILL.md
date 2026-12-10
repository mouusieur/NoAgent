---
name: code-review-checklist
description: Grille de relecture de code exigeante (exactitude, sécurité, robustesse, lisibilité, tests) avec notation sur 10. Utiliser pour relire un diff, une pull request, ou valider une étape de travail avant de la déclarer terminée.
metadata:
  author: noagent
  version: "1.0"
---

# Relecture de code notée /10

## Grille (chaque point vérifié par une preuve observée)
1. **Exactitude (3 pts)** : le comportement demandé est obtenu. Vérifier en lisant le code ET en exécutant la commande de test ou de build.
2. **Sécurité (2 pts)** : pas de secret en dur, pas d'entrée utilisateur non validée dans une commande shell, chemins confinés.
3. **Robustesse (2 pts)** : erreurs gérées avec message utile, cas limites (vide, nul, très grand), pas de fuite de ressource.
4. **Lisibilité (2 pts)** : noms explicites, fonctions courtes, pas de code mort ni de duplication évidente.
5. **Tests (1 pt)** : le changement est couvert par un test ou une vérification reproductible.

## Procédure
1. Obtenir le diff (`git diff`) ou les fichiers concernés.
2. Parcourir la grille point par point, en citant fichier et ligne pour chaque défaut.
3. Donner une note entière /10 et la justifier. Sans preuve d'exécution, plafonner à 7.
4. Lister les corrections exactes à faire pour atteindre 9/10.
