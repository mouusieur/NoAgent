# Boucle de qualité — rubrique de notation

Protocole demandé : **une étape → notation /10 → correction → renotation**, jusqu'à **≥ 9/10**, puis étape suivante.
La note est attribuée de façon **honnête** : une fonctionnalité non testée ne peut pas dépasser 7/10.

## Critères (pondérés, total 10)

| Critère | Points | Ce qui est évalué |
|---|---|---|
| Conformité au cahier des charges | 2 | Toutes les exigences de la section visée de `PROMPT_MASTER.md` sont couvertes |
| Fonctionnement vérifié | 2 | Build et tests passent ; comportement exécuté, pas seulement écrit |
| Architecture & qualité du code | 2 | Modules séparés, types stricts, erreurs gérées, pas de code mort |
| UI / UX & finition | 2 | Style néo-brutaliste arrondi, animations, états vides/erreur/chargement |
| Sécurité & robustesse | 1 | Confinement, approbations, timeouts, aucune clé stockée |
| Documentation | 1 | README, docs à jour, instructions d'installation exactes |

## Plafonds
- Pas de test automatisé sur la fonctionnalité → max **7**.
- Fonctionnalité absente mais annoncée → **0** sur ce critère.
- Installeur non produit → max **8** sur l'étape « distribution ».

## Journal des notes
Voir la section « Journal » en bas de ce fichier, mise à jour à chaque étape.

---

## Journal

| Étape | Itération | Note | Points faibles relevés |
|---|---|---|---|
| Étape 1 — renderer néo-brutaliste | 1 | **7/10** (seuil 9 non atteint) | Pas de tests renderer (plafond 7). Captures Chromium sur données simulées, thème clair seulement. Processus Electron réel non exécuté. Thème sombre et approbation non capturés. |
| Étape 2 — distribution Windows | 1 | **8/10** (seuil 9 non atteint) | Build CI vert sur `windows-latest` : tests, typage, NSIS et portable produits (`noagent-windows`, 115 Mo). Installeur non lancé sur Windows. Cause d'échec corrigée : `publisherName` absent du schéma electron-builder 26.18. Signature absente (avertissement SmartScreen). |
| Étape 3 — backend complet | 0 | **non noté** | Journal, client MCP, outils git et http, `providers/index` non écrits. MCP exigé par le cahier des charges : absent. |

Décision : la boucle n'est PAS validée. Aucune étape n'atteint 9/10. La publication sur `main` est suspendue jusqu'à la fin de l'étape 3 et des tests renderer.
