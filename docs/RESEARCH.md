# Recherche préalable

> **Note du 10/12/2026 :** les sections sur les fournisseurs avec clé (OpenRouter, Groq, Gemini, Cloudflare, Mistral, Cerebras) sont **obsolètes**. Le produit n'utilise que des fournisseurs gratuits et sans clé. Voir `docs/RECHERCHE_FOURNISSEURS.md`.


Recherche menée le 10 décembre 2026. Les quotas des fournisseurs gratuits changent **chaque semaine** :
l'application ne doit donc jamais figer ces chiffres dans son code. Ils sont stockés dans
`resources/providers.json`, datés, et vérifiés par la commande `npm run check:providers`.

## 1. Fournisseurs gratuits : état réel

| Fournisseur | Ce qui est gratuit (état déc. 2026) | Clé ? | Remarque |
|---|---|---|---|
| **Groq** | Palier gratuit sur gpt-oss-120b / gpt-oss-20b / Qwen (30 RPM, 1 000 RPD, 200 K tokens/jour) | Oui (gratuite, sans carte) | Llama 3.3 70B et 3.1 8B ont quitté le palier gratuit le 16 août 2026 — [1](https://plugsky.com/free-llm-api) [4](https://klymentiev.com/blog/free-llm-api) |
| **OpenRouter** | Modèles suffixés `:free` (20 RPM ; 50 RPD, ou 1 000 RPD après 10 $ de crédit) | Oui (gratuite, sans carte) | Certains modèles `:free` sont saturés (429) — [2](https://agentpedia.codes/blog/best-free-llm-apis-2026) [4](https://klymentiev.com/blog/free-llm-api) |
| **Cerebras** | Plus de palier gratuit permanent : crédit d'essai de 5 $ valable 30 jours après carte vérifiée | Oui | À traiter comme crédit de test, pas comme quota mensuel — [3](https://leanopstech.com/blog/free-open-model-apis/) |
| **Cloudflare Workers AI** | Allocation gratuite (10 K neurons/jour) incluant gpt-oss-120b | Oui (compte + token) | — [1](https://plugsky.com/free-llm-api) |
| **Ollama** (local) | Illimité, sans clé, sans limite de requêtes ; coût = matériel | Non | Seule option sans limite ni question de confidentialité — [3](https://continuumcode.ai/guides/free-llm-api/) |
| **LM Studio** (local) | Serveur OpenAI-compatible local | Non | Idéal avec des modèles GGUF |
| **Pollinations** | L'accès anonyme a été retiré ; clé gratuite requise (sans carte) | Oui (gratuite) | Un endpoint « legacy » sans clé existe mais n'est pas garanti — [5](https://xyzs996.github.io/free-llm-api/provider/pollinations.html) |
| **LLM7** | Clé factice `unused` acceptée, 30 RPM anonymes, 120 RPM avec e-mail | Non (anonyme) | Gateway tierce : lire ses conditions avant usage — [6](https://antseed.com/blog/llm-api-without-account/) |
| **GitHub Models** | **Retiré le 30 juillet 2026** | — | Exclu de l'application — [3](https://continuumcode.ai/guides/free-llm-api/) |
| **Mistral** | Pas d'accès API sans facturation activée (plan « Free » = applications seulement) | Oui | Listé mais désactivé par défaut — [3](https://continuumcode.ai/guides/free-llm-api/) |

**Conséquence de conception :** l'application route automatiquement entre les fournisseurs disponibles,
respecte leurs RPM/RPD, bascule en cas de 429, et privilégie les modèles **locaux** quand ils existent.

### Sur « sans clé »
Il n'existe pas, en décembre 2026, de grand fournisseur durable qui soit à la fois **sans clé**, **sans limite** et **de haute qualité**.
Les options réellement sans clé sont : les modèles **locaux** (Ollama, LM Studio) et quelques **gateways anonymes** aux garanties faibles.
NoAgent les supporte toutes, mais affiche clairement leurs limites. Je ne contourne pas les conditions d'utilisation des fournisseurs
(pas de scraping d'interfaces web privées, pas de partage de clés).

## 2. Format de skills : standard ouvert
Le format **Agent Skills** est un dossier avec un `SKILL.md` (frontmatter `name` et `description`, corps en Markdown),
plus des dossiers optionnels `scripts/`, `references/`, `assets/` [7](https://agentskills.io/specification).
Le chargement se fait en trois niveaux (découverte → activation → exécution), ce qui limite le coût en tokens [8](https://agentscamp.com/guides/skills/agent-skills-open-standard).
NoAgent adopte ce standard tel quel, pour que les skills soient portables entre agents.

## 3. Ce qu'on apprend de Hermes Agent
Hermes Agent (Nous Research) démontre plusieurs principes que NoAgent reprend :
- **Boucle d'apprentissage fermée** : création de skills après une tâche complexe, amélioration pendant l'usage, mémoire périodique [9](https://github.com/nousresearch/hermes-agent).
- **Chargement progressif des skills** via `skills_list` → `skill_view` → `skill_view(name, path)` [10](https://github.com/NousResearch/hermes-agent/blob/main/website/docs/user-guide/features/skills.md).
- **Mémoire bornée** en deux fichiers (`MEMORY.md` pour l'agent, `USER.md` pour l'utilisateur) [11](https://hermes-agent.nousresearch.com/docs/).
- **Sous-agents isolés** (`delegate_task`) avec outils restreints et terminal propre, jusqu'à 10 en parallèle [12](https://github.com/nousresearch/hermes-agent/blob/main/website/docs/user-guide/features/overview.md).
- **Fichiers de contexte projet** (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`) chargés automatiquement [12](https://github.com/nousresearch/hermes-agent/blob/main/website/docs/user-guide/features/overview.md).
- **Checkpoints** avant modification de fichiers, avec retour arrière [12](https://github.com/nousresearch/hermes-agent/blob/main/website/docs/user-guide/features/overview.md).
- **Plusieurs backends de terminal** (local, Docker, SSH, cloud) [9](https://github.com/nousresearch/hermes-agent).

## 4. Choix techniques retenus
- **Electron + React + TypeScript** : seul socle qui donne un vrai `.exe` Windows avec accès fichiers, processus et réseau, et une UI web soignée.
- **electron-vite** pour le build (main / preload / renderer).
- **electron-builder** (NSIS) pour l'installeur et le portable.
- **`yaml`** pour le frontmatter des skills ; **`@modelcontextprotocol/sdk`** pour MCP (stdio) — prévu.
- **`safeStorage`** d'Electron pour les clés (DPAPI sous Windows).

## 5. Ce qui n'est pas encore vérifié
- Les identifiants exacts de modèles changent souvent : la découverte runtime (`GET /models`) prévaut sur le catalogue statique.
- Les quotas indiqués proviennent de sources secondaires (blogs), pas toujours des pages officielles ; à re-vérifier avant chaque release.
