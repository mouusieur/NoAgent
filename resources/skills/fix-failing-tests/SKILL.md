---
name: fix-failing-tests
description: Diagnostique et corrige des tests qui échouent (unitaires, intégration, typage) de façon méthodique, sans modifier les tests pour les faire passer à tort. Utiliser quand une commande de test ou de build échoue.
metadata:
  author: noagent
  version: "1.0"
---

# Corriger des tests en échec

## Procédure
1. **Reproduire** : relancer seul le test en échec (`npm test -- <fichier>`, `pytest path::test`). Garder la sortie complète.
2. **Lire le message** : attendu vs obtenu, stack trace, numéro de ligne. Ouvrir le fichier concerné avec `read_file` (plage de lignes).
3. **Hypothèse** : formuler une cause précise avant de modifier quoi que ce soit (« la fonction renvoie undefined quand la liste est vide »).
4. **Corriger le code de production** avec `edit_file` ciblé. Ne modifier un test que si son attente est manifestement fausse, et le dire explicitement.
5. **Relancer toute la suite** (pas seulement le test corrigé) pour détecter les régressions.
6. **Rapporter** : cause racine, fichiers modifiés, résultat final (nombre de tests passés).

## Interdits
- Supprimer ou `skip` un test pour le faire passer.
- Affaiblir une assertion sans justification.
- Annoncer un succès sans avoir relancé la suite.
