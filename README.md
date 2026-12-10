<div align="center">

<img src="build/icon.svg" width="96" alt="Logo Cairn" />

# Cairn

**Un agent de développement autonome pour Windows, qui utilise les meilleurs modèles gratuits.**
*Codename du dépôt : NoAgent*

[![Build Windows](https://github.com/mouusieur/NoAgent/actions/workflows/windows-build.yml/badge.svg)](https://github.com/mouusieur/NoAgent/actions/workflows/windows-build.yml)
![Plateforme](https://img.shields.io/badge/plateforme-Windows%2010%2F11%20x64-111111)
![Licence](https://img.shields.io/badge/licence-MIT-B9E37A)
![Statut](https://img.shields.io/badge/statut-v0.1%20b%C3%AAta-FFD94D)

</div>

---

## Ce que fait Cairn

Cairn est une application de bureau qui **réfléchit, planifie, agit et vérifie**, sur votre machine :

- 🧭 **Planifie** un objectif en étapes vérifiables, avec un critère d'acceptation par étape.
- ✍️ **Agit** : lit et édite des fichiers, crée des dossiers, écrit du code dans **n'importe quel langage**, lance des commandes et des **serveurs en arrière-plan**.
- ✅ **Vérifie** : un *reviewer* note chaque étape **sur 10**. Une étape n'est validée qu'à partir du seuil (**9/10 par défaut**, réglable). Sinon, l'agent corrige et recommence.
- 🧩 **Apprend** : des *skills* au format ouvert `SKILL.md` (standard Agent Skills), chargés à la demande, installables depuis GitHub.
- 🧠 **Retient** : une mémoire persistante (`MEMORY.md` pour l'agent, `USER.md` pour vous).
- ↩️ **Se rattrape** : une copie est faite avant chaque modification de fichier ; restauration en un clic.
- 🔐 **Reste sous contrôle** : approbation demandée pour les commandes, suppressions et écritures hors du dossier de travail. Mode autonome disponible, explicite.

## Modèles : les fournisseurs gratuits, routés automatiquement

Cairn ne dépend d'aucun fournisseur unique. Il respecte les quotas de chacun, met en pause ceux qui renvoient une erreur 429 et bascule sur le suivant. **Les modèles locaux passent en premier** : ils n'ont aucune limite.

| Fournisseur | Gratuit | Clé | Remarque |
|---|---|---|---|
| **Ollama** (local) | Illimité | Non | 100 % local, aucune donnée ne sort de votre PC |
| **LM Studio** (local) | Illimité | Non | Serveur local OpenAI-compatible |
| **Groq** | Palier gratuit | Oui, sans carte | ~30 req/min, ~1 000 req/jour par modèle |
| **OpenRouter** | Modèles `:free` | Oui, sans carte | 50 req/jour, 1 000 après 10 $ de crédit ; certains modèles saturent |
| **Google AI Studio** | Palier gratuit | Oui | Les données du palier gratuit peuvent servir à l'amélioration des produits |
| **Cloudflare Workers AI** | Allocation quotidienne | Oui (compte + jeton) | 10 K neurones/jour |
| **Cerebras** | Crédit d'essai | Oui | 5 $ valables 30 jours après carte vérifiée |
| **LLM7** | Anonyme | Non (clé `unused`) | 30 req/min ; passerelle tierce, lisez ses conditions |
| **Mistral** | Payant | Oui | Facturation requise (désactivé par défaut) |

> **À savoir.** Les quotas gratuits changent souvent. Ils sont stockés dans `resources/providers.json`, datés, et Cairn lit les modèles réellement disponibles (`GET /models`). GitHub Models a été retiré le 30 juillet 2026 : il n'est pas intégré.
>
> **« Sans clé ».** Il n'existe pas de grand fournisseur durable, sans clé, sans limite et de haute qualité. Les seules options réellement sans clé sont les modèles **locaux** (Ollama, LM Studio) et quelques passerelles anonymes aux garanties faibles. Cairn les supporte toutes, en affichant leurs limites.

## Interface

Style **néo-brutaliste arrondi** : bordures franches, ombres décalées, coins généreux, palette propre (papier, encre, orange signal, vert mousse, bleu ciel, jaune soleil). Thème clair et sombre. Animations d'entrée, cartes d'outils animées, barre de plan, palette de commandes (`Ctrl+K`).

![Conversation en mode mission](docs/screenshots/chat-mission.png)

![Fournisseurs](docs/screenshots/fournisseurs.png)

## Installation (Windows)

1. Ouvrez l'onglet **Actions** du dépôt, choisissez le dernier build vert « Build Windows (Cairn) », puis téléchargez l'artefact **cairn-windows**.
2. Dans l'artefact, deux fichiers :
   - `Cairn-…-Setup-….exe` : installeur (choix du dossier, raccourcis bureau et menu Démarrer, désinstallation).
   - `Cairn-…-portable-….exe` : version sans installation.
3. Windows SmartScreen peut afficher un avertissement : l'application n'est pas encore signée par un certificat. Cliquez sur **Informations complémentaires → Exécuter quand même** si vous faites confiance au build.
4. Au premier lancement : **Fournisseurs** → collez une clé gratuite (ou activez Ollama) → **Tester**.

## Démarrage rapide (développeurs)

```bash
npm ci
npm run dev        # application en mode développement
npm test           # 27 tests unitaires (routeur, politique, boucle agent, skills)
npm run typecheck  # typage strict
npm run dist:win   # installeur + portable (Windows uniquement)
```

## Architecture

```
Renderer (React + Motion)  ──IPC typé──  Processus principal (Electron)
                                          ├─ Orchestrateur : Planner → Executor → Reviewer (/10)
                                          ├─ Sous-agents (delegate_task, en parallèle)
                                          ├─ Routeur fournisseurs (RPM/RPD, pause sur 429, repli)
                                          ├─ Outils : fichiers, shell, processus, web, mémoire, skills
                                          ├─ Skills : SKILL.md, divulgation progressive, GitHub
                                          └─ Sécurité : approbations, confinement, checkpoints
```

Documentation détaillée :

- [`docs/PROMPT_MASTER.md`](docs/PROMPT_MASTER.md) : cahier des charges complet.
- [`docs/PLAN.md`](docs/PLAN.md) : architecture et feuille de route.
- [`docs/RESEARCH.md`](docs/RESEARCH.md) : recherche sur les fournisseurs, le standard Skills et Hermes Agent.
- [`docs/DESIGN.md`](docs/DESIGN.md) : nom, identité visuelle, palette, UX.
- [`docs/QUALITY_LOOP.md`](docs/QUALITY_LOOP.md) : rubrique /10 et journal des notes.

## Skills intégrés

| Skill | Usage |
|---|---|
| `web-app-scaffold` | Créer un site ou une application web et vérifier son build |
| `dev-server-verify` | Lancer un serveur et vérifier qu'il répond vraiment |
| `fix-failing-tests` | Diagnostiquer et corriger des tests sans les affaiblir |
| `windows-desktop-packaging` | Produire un installeur Windows avec electron-builder |
| `code-review-checklist` | Relecture de code notée /10 |

D'autres skills s'installent depuis GitHub (écran **Skills**), par exemple `anthropics/skills` ou `obra/superpowers`.

## Confidentialité et sécurité

- Les clés API sont chiffrées via Electron `safeStorage` (DPAPI sous Windows) **quand il est disponible**. Si ce n'est pas le cas, elles sont stockées **en clair** dans les réglages : ce point doit être corrigé avant une version publique.
- Les clés ne sont envoyées qu'au fournisseur concerné.
- Aucune télémétrie n'est présente dans le code (vérifié par recherche).
- Les actions sensibles demandent votre accord ; le mode autonome doit être activé explicitement.
- Les fichiers modifiés sont sauvegardés avant chaque écriture.

## Limites connues (v0.1)

- **Pas encore testé sur un poste Windows réel.** L'installeur est compilé par GitHub Actions ; les tests automatisés couvrent la logique (27 tests unitaires), et l'interface a été vérifiée en capture dans Chromium avec des données simulées, sans le processus principal Electron réel.
- MCP (Model Context Protocol) : prévu en v0.3, non intégré.
- Pas de signature de code : avertissement SmartScreen à l'installation.
- Clés API en clair si le chiffrement système est indisponible (voir Confidentialité).
- Mise à jour automatique : prévue, non intégrée.
- Captures faites avec des données simulées, thème clair uniquement (thème sombre et fenêtre d'approbation non capturés).

## Feuille de route

Voir [`docs/PLAN.md`](docs/PLAN.md). Prochaines étapes : MCP, navigateur headless via skill, mémoire longue (recherche dans les sessions), compaction de contexte avancée, signature et mise à jour automatique.

## Licence

MIT, voir [LICENSE](LICENSE).
