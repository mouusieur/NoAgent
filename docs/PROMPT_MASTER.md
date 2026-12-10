# NoAgent — Prompt maître

> Réécriture structurée de la demande initiale. Ce document est la **source de vérité** du projet.
> Chaque étape de développement est jugée contre ces exigences (voir `docs/QUALITY_LOOP.md`).

---

## 1. Vision

Construire une **application de bureau Windows (.exe)** qui agit comme un **agent de développement autonome, illimité en capacité d'action et très performant**, alimenté par les **meilleurs fournisseurs de modèles gratuits** disponibles sur le web et sur GitHub.

L'agent doit pouvoir :

- **Penser** : planifier, décomposer, raisonner, se corriger.
- **Agir** : lire, écrire, éditer, créer des dossiers et des fichiers de *n'importe quel type*, exécuter du code dans *n'importe quel langage*, lancer et arrêter des serveurs, installer des dépendances, utiliser git.
- **Apprendre** : charger des **skills** (compétences) au format ouvert `SKILL.md`, en installer depuis GitHub, en créer à partir de son expérience.
- **Se connecter** : parler à des outils externes via **MCP** (Model Context Protocol).
- **Se contrôler** : boucle de qualité, relecture par un agent reviewer, score, itération jusqu'au niveau exigé.

Ambition déclarée : **rivaliser avec les meilleurs agents du marché** (Claude Code, Cursor, Codex CLI, Hermes Agent, Devin-like), en version bureau, gratuite et multi-modèles.

---

## 2. Exigences fonctionnelles

### 2.1 Fournisseurs de modèles (« providers »)
- **Exigence de l'utilisateur (10/12/2026) : uniquement des fournisseurs gratuits ET sans clé.** Aucun compte, aucune clé API à saisir, aucun fournisseur payant ou à essai. Un test automatique (`tests/providers.test.ts`) refuse tout catalogue qui réintroduit un champ de clé ou de compte.
- Routage **multi-fournisseurs** compatible **OpenAI Chat Completions** (base URL et, si l'API l'exige, un jeton public documenté).
- Catalogue **data-driven** (`resources/providers.json`), pas de liste codée en dur. Détail des recherches, des sources et des vérifications : `docs/RECHERCHE_FOURNISSEURS.md`.
- Fournisseurs retenus : **Ollama** et **LM Studio** (locaux, illimités), puis **OVHcloud AI Endpoints** (Qwen3.5 397B, gpt-oss 120B), **Kilo Gateway** (modèles `:free`, Nemotron 3 Ultra 550B), **AI Horde** (communautaire), **Pollinations** (texte) et **LLM7** (turbo uniquement, instable).
- Chaque fournisseur anonyme porte un **avertissement explicite** sur ses limites et ses conditions (journalisation possible, file d'attente, accès qui peut s'arrêter).
- Découverte automatique des modèles disponibles (`GET /models`) et filtrage par capacités (outils, contexte, raisonnement).
- **Limitation de débit** par fournisseur (RPM / RPD), **repli automatique** (fallback) sur 429 / 5xx / timeout.

### 2.2 Architecture multi-agents
- **Orchestrateur** : reçoit l'objectif, établit un plan, délègue, agrège.
- **Planner** : décompose en étapes vérifiables avec critères d'acceptation.
- **Executor** : boucle agentique (appel d'outil → observation → action) jusqu'à la fin de l'étape.
- **Reviewer** : juge le résultat, attribue une note /10 avec justification, renvoie les corrections.
- **Sous-agents** (`delegate_task`) : contexte isolé, outils restreints, exécution en parallèle.
- **Boucle de qualité** : chaque étape est notée ; réexécution jusqu'à atteindre le seuil (par défaut **9/10**).

### 2.3 Outils (tools)
| Catégorie | Outils |
|---|---|
| Fichiers | lire, écrire, éditer (diff exact), lister, créer dossier, déplacer, supprimer (avec corbeille), rechercher (glob / grep) |
| Shell | exécuter une commande (timeout, cwd, capture stdout/stderr), tout langage via l'interpréteur système |
| Processus | lancer un serveur en arrière-plan, lister, lire les logs, arrêter, détecter le port |
| Réseau | requête HTTP, extraction de page web, recherche web |
| Git | status, diff, commit, branche, push (via `git` / `gh`) |
| Mémoire | `MEMORY.md` (agent) et `USER.md` (utilisateur), lecture/écriture ciblée |
| Skills | `skills_list`, `skill_view`, `skill_install` (GitHub), `skill_create` |
| MCP | découverte et appel des outils de serveurs MCP configurés |
| Plan | créer / mettre à jour le plan et l'état de chaque étape |

### 2.4 Skills
- Format **Agent Skills** ouvert (`SKILL.md` + frontmatter `name` / `description`, dossiers `scripts/`, `references/`, `assets/`).
- **Divulgation progressive** : métadonnées chargées au démarrage, corps chargé à l'activation, ressources à la demande.
- Installation depuis un dépôt GitHub (`owner/repo[/path]`) via les archives `codeload.github.com`.
- Bibliothèque intégrée au lancement (dev, git, documentation, revue de code, packaging Windows, création de sites, data…).
- L'agent peut **créer et améliorer ses propres skills** après une tâche complexe.

### 2.5 Interface (UI / UX)
- Style **néo-brutaliste arrondi** : bordures franches, ombres décalées, coins arrondis, typographie forte, aucune esthétique « IA » générique (pas de dégradés violets, pas d'icônes-cerveaux).
- Inspirations : **Hermes Agent** (ergonomie terminal + desktop), **Cursor** (panneaux, éditeur, diff).
- Palette propre à l'app (voir `docs/DESIGN.md`).
- Vues : **Chat / Agent** (flux de pensée, cartes d'outils, statut des étapes), **Workspace** (arbre de fichiers, aperçu), **Processus** (serveurs en cours, logs, bouton stop), **Skills** (catalogue, installation GitHub), **Fournisseurs** (clés, quotas, santé), **Paramètres**.
- Animations fluides (transitions de vue, apparition des cartes, indicateur de réflexion, splash d'entrée).
- Raccourcis clavier (Ctrl+K palette de commandes, Ctrl+Enter envoyer, Esc arrêter).
- Thème clair et sombre.

### 2.6 Distribution
- **Installeur Windows** `.exe` (NSIS) avec assistant d'installation soigné, et une version **portable** `.exe`.
- Mise à jour automatique depuis GitHub Releases (prévu).
- Page GitHub principale (README) : présentation détaillée, captures, téléchargement, guide d'installation, FAQ.

---

## 3. Exigences non fonctionnelles
- **Sécurité** : confirmation pour les actions destructrices et les commandes hors liste blanche, mode « autonome » explicite et réversible, journal complet des actions, points de contrôle (checkpoints) avant modification de fichiers.
- **Confidentialité** : aucune télémétrie ; aucune clé n'est stockée ; fonctionnement 100 % local possible (Ollama, LM Studio). Les fournisseurs anonymes peuvent journaliser les requêtes : l'utilisateur en est averti.
- **Performance** : streaming des réponses, exécution concurrente des sous-agents, contexte compacté automatiquement, cache des résultats d'outils déterministes.
- **Robustesse** : reprise après crash (session persistée), fallback fournisseur, timeouts partout.
- **Portabilité** : Windows 10/11 x64 en priorité ; code multiplateforme (macOS/Linux possibles plus tard).
- **Langues** : interface en français et en anglais ; l'agent répond dans la langue de l'utilisateur.

---

## 4. Hors périmètre de la v0.1
- Vrai navigateur headless intégré (prévu via skill/MCP en v0.3).
- Synchronisation cloud des sessions.
- Plugins tiers exécutés sans sandbox (prévu avec une politique de confiance en v0.4).

---

## 5. Critères d'acceptation (rubrique de notation /10)
Voir `docs/QUALITY_LOOP.md`. Seuil de livraison d'une étape : **≥ 9/10**.
