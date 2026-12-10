<div align="center">

<img src="build/icon.svg" width="96" alt="Logo NoAgent" />

# NoAgent

**Un agent de développement autonome pour Windows, qui n'utilise que des modèles gratuits et sans clé.**

[![Build Windows](https://github.com/mouusieur/NoAgent/actions/workflows/windows-build.yml/badge.svg)](https://github.com/mouusieur/NoAgent/actions/workflows/windows-build.yml)
![Plateforme](https://img.shields.io/badge/plateforme-Windows%2010%2F11%20x64-111111)
![Licence](https://img.shields.io/badge/licence-MIT-B9E37A)
![Statut](https://img.shields.io/badge/statut-v0.1%20b%C3%AAta-FFD94D)
![Clés API](https://img.shields.io/badge/cl%C3%A9s%20API-aucune-FF5B2E)

</div>

---

## Ce que fait NoAgent

NoAgent est une application de bureau qui planifie, écrit du code, lance des serveurs et vérifie son travail, sur votre PC.

- 🧭 **Planifie** un objectif en étapes, chacune avec un critère d'acceptation.
- ✍️ **Agit** : lit et édite des fichiers, crée des dossiers, écrit du code dans n'importe quel langage, lance des commandes et des serveurs en arrière-plan.
- ✅ **Vérifie** : un *reviewer* note chaque étape sur 10. Une étape n'est validée qu'à partir du seuil (9/10 par défaut, réglable). Sinon, l'agent corrige et recommence.
- 🧩 **Apprend** : des *skills* au format ouvert `SKILL.md` (standard Agent Skills), chargés à la demande et installables depuis GitHub.
- 🧠 **Retient** : une mémoire persistante (`MEMORY.md` pour l'agent, `USER.md` pour vous).
- ↩️ **Se rattrape** : une copie est faite avant chaque modification de fichier, avec restauration possible.
- 🔐 **Reste sous contrôle** : approbation demandée pour les commandes, les suppressions et les écritures hors du dossier de travail.

## Modèles : gratuits et sans clé, uniquement

NoAgent ne demande **aucun compte** et **aucune clé API**. Il n'utilise aucun fournisseur payant ni à essai. Le catalogue (`resources/providers.json`) est vérifié par un test automatique : tout fournisseur qui réclamerait une clé fait échouer la compilation.

| Fournisseur | Accès | Limite publiée | Modèles remarquables |
|---|---|---|---|
| **Ollama** (local) | Sur votre PC | Aucune | `gpt-oss:20b`, `qwen3:8b` |
| **LM Studio** (local) | Sur votre PC | Aucune | Selon le modèle chargé |
| **OVHcloud AI Endpoints** | Anonyme, hébergé dans l'UE | 2 requêtes/min par IP et par modèle | `Qwen3.5-397B-A17B`, `gpt-oss-120b`, `Qwen3.8-27B` |
| **Kilo Gateway** | Anonyme | 200 requêtes/h par IP | `nvidia/nemotron-3-ultra-550b-a55b:free`, `reflection/beam-free` (1 M de contexte), 14 modèles gratuits |
| **AI Horde** (communautaire) | Jeton public `0000000000` | File d'attente variable | Modèles des volontaires |
| **Pollinations** (texte) | Anonyme | Environ 1 requête / 45 s par IP | `openai-fast` |
| **LLM7** | Jeton public `unused` | Instable : modèles « turbo » seulement | `gpt-oss:20b` |

Le routeur classe les fournisseurs (locaux d'abord), respecte les quotas, met en pause celui qui renvoie une erreur 429 et bascule sur le suivant.

> **Ce qu'il faut savoir**
> - **Les modèles les plus puissants ne sont pas accessibles sans clé.** Les meilleurs disponibles sont des modèles ouverts (397 B, 120 B) avec un débit faible. Pour un agent qui enchaîne beaucoup d'appels, le **local** (Ollama) reste le seul choix sans limite.
> - **Confidentialité** : Kilo, AI Horde, Pollinations et LLM7 peuvent journaliser les requêtes. N'envoyez pas de données sensibles à ces fournisseurs.
> - **Les quotas changent** et les points d'accès anonymes peuvent cesser sans préavis.
>
> La recherche complète, avec les sources, les fournisseurs écartés et les points restés incertains, est dans [`docs/RECHERCHE_FOURNISSEURS.md`](docs/RECHERCHE_FOURNISSEURS.md).

## Interface

Style néo-brutaliste arrondi : bordures franches, ombres décalées, coins généreux, palette propre (papier, encre, orange signal, vert mousse, bleu ciel, jaune soleil). Thème clair et sombre, palette de commandes (`Ctrl+K`).

![Accueil](docs/screenshots/accueil.png)

![Conversation en mode mission](docs/screenshots/chat-mission.png)

![Fournisseurs](docs/screenshots/fournisseurs.png)

## Installation (Windows)

**[Télécharger la pré-version v0.1.0-beta.1](https://github.com/mouusieur/NoAgent/releases/tag/v0.1.0-beta.1)** : page des releases GitHub, fichiers `.exe` joints.

1. Ouvrez la page de la release et téléchargez le `.exe` d'**installation** (choix du dossier, raccourcis bureau et menu Démarrer, désinstallation).
2. Le `.exe` **portable** (sans installation) est joint à la même release.
3. Windows SmartScreen peut afficher un avertissement : l'application n'est pas signée. Cliquez sur **Informations complémentaires → Exécuter quand même** si vous faites confiance à ce build.
4. Au premier lancement : **Fournisseurs** → activez Ollama (si installé) ou OVHcloud → **Tester**. Aucune clé à saisir.

Pré-version : l'installeur n'a pas encore été testé sur Windows.

## Démarrage rapide (développeurs)

```bash
npm ci
npm run dev          # application en mode développement
npm test             # 28 tests (catalogue, routeur, politique, boucle agent, skills)
npm run typecheck    # typage strict
npm run dist:win     # installeur et portable (Windows)
```

## Architecture

```
Renderer (React + Motion)  ──IPC typé──  Processus principal (Electron)
                                          ├─ Orchestrateur : Planificateur → Exécutant → Relecteur (/10)
                                          ├─ Sous-agents (delegate_task)
                                          ├─ Routeur fournisseurs (quotas, pause sur 429, repli)
                                          ├─ Outils : fichiers, shell, processus, web, mémoire, skills
                                          ├─ Skills : SKILL.md, chargement progressif, GitHub
                                          └─ Sécurité : approbations, confinement, checkpoints
```

Documents :

- [`docs/PROMPT_MASTER.md`](docs/PROMPT_MASTER.md) : cahier des charges.
- [`docs/PLAN.md`](docs/PLAN.md) : architecture et feuille de route.
- [`docs/RECHERCHE_FOURNISSEURS.md`](docs/RECHERCHE_FOURNISSEURS.md) : recherche sur les fournisseurs gratuits et sans clé.
- [`docs/RESEARCH.md`](docs/RESEARCH.md) : standard Skills et Hermes Agent (certaines sections fournisseurs sont obsolètes).
- [`docs/DESIGN.md`](docs/DESIGN.md) : nom, identité visuelle, palette.
- [`docs/QUALITY_LOOP.md`](docs/QUALITY_LOOP.md) : grille de notation /10 et journal.

## Skills intégrés

| Skill | Usage |
|---|---|
| `web-app-scaffold` | Créer un site ou une application web et vérifier son build |
| `dev-server-verify` | Lancer un serveur et vérifier qu'il répond vraiment |
| `fix-failing-tests` | Diagnostiquer et corriger des tests sans les affaiblir |
| `windows-desktop-packaging` | Produire un installeur Windows avec electron-builder |
| `code-review-checklist` | Relecture de code notée /10 |

D'autres skills s'installent depuis GitHub (écran **Skills**), par exemple `anthropics/skills` ou `obra/superpowers`.

## Confidentialité

- NoAgent ne stocke aucune clé API, car il n'en utilise aucune.
- Aucune télémétrie dans le code.
- Les actions sensibles demandent votre accord. Le mode autonome doit être activé explicitement.
- Les fichiers sont sauvegardés avant chaque écriture.
- Les requêtes envoyées aux fournisseurs anonymes sont visibles par ces fournisseurs : voir la section Modèles.

## Limites connues (v0.1)

- **Pas encore testé sur un poste Windows réel.** L'installeur est compilé par GitHub Actions. Les 28 tests couvrent la logique. L'interface a été vérifiée en capture Chromium avec des données simulées, sans le processus principal Electron réel.
- **Aucune requête réelle vers les fournisseurs anonymes n'a été envoyée** depuis l'environnement de développement : les modèles ont été relus sur leurs points `GET /models`, pas testés en chat. Voir la liste de vérification dans `docs/RECHERCHE_FOURNISSEURS.md`.
- **MCP (Model Context Protocol) n'est pas encore intégré** : prévu, mais absent de cette version.
- Le journal d'actions, les outils git et http, et le fournisseur `providers/index` ne sont pas encore écrits.
- Pas de signature de code : avertissement SmartScreen à l'installation.
- Pas encore de mise à jour automatique.

## Licence

MIT, voir [LICENSE](LICENSE).
