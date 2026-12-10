# Plan d'architecture et feuille de route

## 1. Architecture (vue d'ensemble)

```
┌────────────────────────── NoAgent (Electron) ──────────────────────────┐
│  RENDERER (React + TS)                                               │
│   Chat · Workspace · Processus · Skills · Fournisseurs · Réglages    │
│        │  window.noagent.* (preload, contextIsolation, IPC typé)       │
│  ──────┼───────────────────────────────────────────────────────────  │
│  MAIN PROCESS                                                        │
│   ┌─────────────── Orchestrateur ───────────────┐                    │
│   │ Planner → Executor(s) → Reviewer (/10)      │  boucle qualité    │
│   │ sous-agents (delegate_task) en parallèle     │                    │
│   └──────────────┬──────────────────────────────┘                    │
│        ┌─────────┴─────────┬──────────────┬──────────────┐           │
│   Router providers    Tool registry    Skills        MCP clients     │
│   (RPM/RPD, fallback) (fs, shell,      (SKILL.md,    (stdio, v0.3)   │
│   OpenAI-compatible    process, http,   progressive                  │
│   + Ollama/LM Studio)  git, memory)     disclosure)                  │
│        │                   │                                         │
│   réglages (sans clé)  Politique d'approbation · Journal · Checkpoints│
└──────────────────────────────────────────────────────────────────────┘
```

### Modules (dossiers)
| Dossier | Rôle |
|---|---|
| `src/main/agent/` | boucle agentique, orchestrateur, rôles, reviewer, budget de contexte |
| `src/main/providers/` | catalogue, client OpenAI-compatible, limiteur de débit, fallback |
| `src/main/tools/` | registre d'outils et implémentations (fichiers, shell, processus, réseau, git, mémoire) |
| `src/main/skills/` | chargeur SKILL.md, installation GitHub, création de skills |
| `src/main/security/` | approbations, confinement au workspace, journal, checkpoints |
| `src/main/store/` | sessions, réglages, compteurs d'usage (aucune clé) |
| `src/preload/` | pont IPC typé |
| `src/renderer/` | UI React |
| `resources/` | catalogue fournisseurs, skills intégrés, icônes |
| `tests/` | tests unitaires (`node --test`) |

### Boucle de travail (imposée par le cahier des charges)
1. Le **Planner** découpe l'objectif en étapes avec critères d'acceptation.
2. Pour chaque étape, l'**Executor** agit avec les outils.
3. Le **Reviewer** note l'étape sur 10 selon la rubrique et liste les défauts.
4. Si la note est < 9, l'Executor corrige et on recommence (budget d'itérations plafonné).
5. L'étape validée est résumée dans la mémoire de session ; on passe à la suivante.

## 2. Feuille de route

| Version | Contenu | Statut |
|---|---|---|
| **0.1** | Socle Electron, UI néo-brutaliste, router fournisseurs, boucle agent + outils fichiers/shell, skills SKILL.md, installeur NSIS | **en cours** |
| 0.2 | Orchestrateur multi-agents complet, boucle qualité /10 automatique, sous-agents parallèles, checkpoints + rollback | planifié |
| 0.3 | MCP (stdio + HTTP), installation de skills depuis GitHub, navigateur headless via skill, recherche web | planifié |
| 0.4 | Mémoire longue (recherche plein texte des sessions), compaction de contexte, mise à jour automatique | planifié |
| 0.5 | Politique de confiance pour plugins, sandbox (Docker / WSL optionnel), télémétrie opt-in | planifié |

## 3. Risques et parades
| Risque | Parade |
|---|---|
| Quotas gratuits qui changent | Catalogue JSON mis à jour + découverte runtime + fallback |
| Modèle gratuit saturé (429) | Limiteur RPM, file d'attente, bascule sur un autre fournisseur |
| Actions destructrices de l'agent | Approbation par défaut, corbeille, checkpoints, journal |
| Installeur non signé (alerte SmartScreen) | Documenter ; signature de code à ajouter avec un certificat |
| Qualité inégale des modèles gratuits | Reviewer + boucle /10 + choix de modèle par rôle |
