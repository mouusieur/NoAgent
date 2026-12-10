# Recherche : fournisseurs de modèles gratuits et sans clé

Date de la recherche : **10 décembre 2026**. Demande de l'utilisateur : uniquement des fournisseurs **gratuits et sans clé**, les plus puissants possibles.

## 1. Critère retenu

Un fournisseur n'est retenu que s'il répond aux quatre conditions suivantes :

1. **Pas de compte** à créer (ni e-mail, ni connexion OAuth, ni tableau de bord).
2. **Pas de clé API personnelle** ni de numéro de carte, de téléphone ou de dépôt financier.
3. **Gratuit** à l'usage, avec des limites publiées ou observables.
4. **Compatible OpenAI** (`POST /v1/chat/completions`), pour être appelé par le même code.

Cas limites traités :
- Un **jeton public documenté** imposé par l'API (`0000000000` pour AI Horde, `unused` pour LLM7) est accepté. Ce n'est pas une clé personnelle : aucun compte n'est créé. Le produit l'affiche clairement.
- Les **modèles locaux** (Ollama, LM Studio) sont retenus : gratuits, sans clé, mais limités par votre matériel.

## 2. Méthode

- **Recherche web** (3 requêtes) : listes de fournisseurs gratuits de 2026 et guides « sans compte ». Sources principales : `freellmapi.co/free-llm-api-no-signup`, `github.com/mnfst/awesome-free-llm-apis`, `github.com/kiwamizamurai/awesome-free-llm-apis`, `freellmapihub.com`, `antseed.com/blog/llm-api-without-account/`, `agentdeals.dev` (LLM7, Pollinations), `mvalentsev.github.io/awesome-free-ai-coding`, `github.com/nejib1/Free-LLM`.
- **Vérification directe** : lecture des points `GET /models` de chaque fournisseur retenu, le 10/12/2026, avec l'outil de lecture de pages. Les résultats sont donnés en section 3.
- **Limite** : le bac à sable de développement n'autorise que GitHub et les registres npm/PyPI. Je n'ai donc **pas pu envoyer de requête de chat** vers ces fournisseurs. Les listes de modèles sont vérifiées, mais la réponse réelle à une requête sans clé ne l'est pas. C'est le premier test à faire sur une machine connectée.

## 3. Fournisseurs retenus

| Fournisseur | Base URL | Accès sans clé | Vérifié le 10/12 (GET /models) | Modèles intéressants |
|---|---|---|---|---|
| **Ollama** (local) | `http://localhost:11434/v1` | Oui, illimité | Non (local) | `gpt-oss:20b`, `qwen3:8b` (matériel requis) |
| **LM Studio** (local) | `http://localhost:1234/v1` | Oui, illimité | Non (local) | Selon le modèle chargé |
| **OVHcloud AI Endpoints** | `https://oai.endpoints.kepler.ai.cloud.ovh.net/v1` | 2 requêtes/min **par IP et par modèle** | **Oui** : liste reçue | `Qwen3.5-397B-A17B` (397 B, MoE), `gpt-oss-120b`, `Qwen3.8-27B`, `Meta-Llama-3_3-70B-Instruct`, `gemma-4-26b-a4b`, `DeepSeek-V4.1-Flash-1017` |
| **Kilo Gateway** | `https://api.kilo.ai/api/gateway` | 200 requêtes/h par IP (modèles `:free`) | **Oui** : liste reçue | `nvidia/nemotron-3-ultra-550b-a55b:free`, `nvidia/nemotron-3.5-super-vl:free`, `kilo-auto/free` |
| **AI Horde** (communautaire) | `https://oai.aihorde.net/v1` | Jeton public `0000000000`, file d'attente | **Oui** : liste reçue (modèles des volontaires) | `koboldcpp/gemma-4-12B-it`, `koboldcpp/Cydonia-24B-v4zg-Q4_K_M` |
| **Pollinations** (texte) | `https://text.pollinations.ai/openai` | Oui, environ 1 requête / 45 s par IP | **Oui** : un seul modèle, `openai-fast` | `openai-fast` |
| **LLM7** | `https://api.llm7.io/v1` | Jeton public `unused`, modèles « turbo » seulement | Liste reçue, niveaux « pro » majoritaires | `gpt-oss:20b`, `codestral-latest` (selon les sources) |

### Ce que disent les vérifications
- **OVHcloud** : la liste publique confirme la présence de `Qwen3.5-397B-A17B`, `gpt-oss-120b` et `Qwen3.8-27B`. Les prix affichés sont ceux de l'usage payant ; l'accès anonyme est plafonné à 2 requêtes/min. **Conséquence importante** : un agent qui enchaîne 40 appels mettra plusieurs dizaines de minutes par tâche sur ce fournisseur.
- **Kilo** : l'API renvoie 200 pour `GET /models` sans clé. Les modèles `:free` sont listés. Kilo indique que le fournisseur en amont peut **journaliser les requêtes et s'en servir** pour améliorer ses services. Ne pas l'utiliser pour du code confidentiel.
- **AI Horde** : la liste change avec les volontaires. Certains modèles ont une file d'attente longue (plusieurs milliers de requêtes en attente). Les modèles sont plus petits que ceux d'OVHcloud.
- **Pollinations** : le point `GET /openai/models` ne renvoie que `openai-fast`. Une source dit que la limite gratuite est de 100 réponses par jour et par IP depuis le 26 novembre 2026. Je ne l'ai pas vérifiée.
- **LLM7** : la documentation ne publie plus les limites, et le statut sans clé est **contradictoire** selon les sources (un guide du 20 novembre 2026 dit qu'un jeton est requis ; un autre, du 25 novembre, dit que les modèles turbo répondent sans jeton). Le fournisseur reste dans la liste, marqué **instable**.

## 4. Fournisseurs écartés (et pourquoi)

Ces fournisseurs sont parmi les plus connus. Ils ne sont **pas** retenus, car ils exigent un compte, une clé ou un paiement :

| Fournisseur | Exigence |
|---|---|
| OpenRouter (`:free`) | Compte (e-mail, GitHub ou Google) et clé |
| Groq | Compte vérifié par e-mail et clé |
| Google AI Studio (Gemini) | Compte Google et clé |
| Cloudflare Workers AI | Compte, ID de compte et jeton |
| Cerebras | Carte vérifiée, clé ; crédit d'essai de 5 $ |
| Mistral | Clé et facturation activée |
| NVIDIA NIM | Compte et clé |
| Requesty | Compte et clé |
| Hugging Face Inference | Compte et jeton d'accès |
| GitHub Models | Jeton d'accès GitHub ; une source indique un arrêt le 30 juillet 2026 |
| Plugsky | Compte et clé |
| gen.pollinations.ai | Clé `sk_` et crédits Pollen (l'ancien point sans clé ne couvre pas tous les modèles) |
| Ollama Cloud | Compte et clé |
| SiliconFlow | Numéro de téléphone et clé |
| MegaNova, Aion Labs | Inscription ; carte pour Aion Labs |
| ModelScope | Compte, liaison Alibaba Cloud, vérification d'identité |
| Inpherio | Compte avec e-mail vérifié |
| Puter | Connexion Puter de l'utilisateur final (SDK propre) |
| Antseed | Dépôt en USDC |
| GrexLabs | Affirme « sans clé » et « 320 modèles », mais aucune source indépendante trouvée. **Non testé, non retenu.** |

## 5. Les modèles les plus puissants accessibles sans clé

Classement indicatif, à confirmer à l'usage :

1. **Qwen3.5-397B-A17B** (OVHcloud) : le plus grand modèle ouvert trouvé sans clé. Contexte 262 K. Limite : 2 requêtes/min.
2. **gpt-oss-120b** (OVHcloud) : modèle ouvert d'OpenAI, raisonnement, contexte 131 K.
3. **Nemotron 3 Ultra 550B A55B :free** (Kilo) : très grand modèle, gratuit, 200 requêtes/h par IP. Données potentiellement journalisées.
4. **Qwen3.8-27B** et **Llama 3.3 70B** (OVHcloud).
5. **Modèles locaux** (Ollama, LM Studio) : aucune limite. Qualité directement liée à votre RAM et à votre GPU.

**Constat honnête** : aucun fournisseur sans clé ne donne accès aux modèles de pointe (Claude, GPT-6, Gemini 4). Les meilleurs modèles sans clé sont des modèles ouverts. Leur débit est très faible chez OVHcloud et Kilo. Pour un agent qui boucle, **le local est le seul choix à débit illimité**.

## 6. Ordre de routage retenu

1. Local (Ollama, LM Studio) : illimité.
2. OVHcloud : meilleure qualité sans clé, mais 2 requêtes/min.
3. Kilo Gateway : modèles puissants, 200 requêtes/h, avertissement de confidentialité.
4. AI Horde : communautaire, variable.
5. Pollinations : texte léger.
6. LLM7 : turbo seulement, instable.

Le routeur passe au suivant en cas de 429 ou d'erreur, et met le fournisseur fautif en pause.

## 7. Ce qui reste à vérifier sur une machine connectée

- [ ] Requête `POST /v1/chat/completions` **sans clé** vers chaque fournisseur anonyme (la lecture de `GET /models` ne suffit pas).
- [ ] Taux réel d'acceptation de OVHcloud pour `Qwen3.5-397B-A17B` sans clé.
- [ ] Statut de LLM7 pour `gpt-oss:20b` sans jeton.
- [ ] Limite exacte de Pollinations (1/45 s ou 100 par jour).
- [ ] Modèles Ollama exacts (`gpt-oss:20b`, `qwen3:8b`) sur `ollama pull`.

Les quotas changent souvent. Ce document doit être relu avant chaque version.

## 8. Sources

- freellmapi.co : LLM API sans inscription (novembre 2026)
- github.com/mnfst/awesome-free-llm-apis (27 novembre 2026)
- github.com/kiwamizamurai/awesome-free-llm-apis
- freellmapihub.com : liste de décembre 2026
- antseed.com/blog/llm-api-without-account/ (octobre 2026)
- agentdeals.dev/vendor/llm7-io et agentdeals.dev/vendor/pollinations-ai (novembre et décembre 2026)
- mvalentsev.github.io/awesome-free-ai-coding (Pollinations, novembre 2026)
- github.com/nejib1/Free-LLM (novembre 2026)
- Vérifications directes : `GET` sur `oai.endpoints.kepler.ai.cloud.ovh.net/v1/models`, `api.kilo.ai/api/gateway/models`, `oai.aihorde.net/v1/models`, `text.pollinations.ai/openai/models`, `api.llm7.io/v1/models` (10/12/2026)
