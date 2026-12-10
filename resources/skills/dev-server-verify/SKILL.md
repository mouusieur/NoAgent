---
name: dev-server-verify
description: Lance un serveur de développement ou une API en arrière-plan et vérifie qu'il répond correctement (statut HTTP, contenu, logs sans erreur). Utiliser après toute modification d'une application web ou d'une API.
metadata:
  author: noagent
  version: "1.0"
---

# Vérifier un serveur en cours d'exécution

## Procédure
1. Repérer la commande de dev dans `package.json` (`scripts.dev` / `start`) ou le point d'entrée Python.
2. Lancer avec `start_process` (name explicite, ex. « API Flask »). Noter l'identifiant retourné.
3. Attendre 3 à 5 secondes, puis `process_logs` : chercher l'URL annoncée (`localhost:PORT`) ou une erreur (`Error`, `EADDRINUSE`, `Traceback`).
4. Si une erreur de port apparaît : arrêter l'ancien processus (`process_list` → `process_stop`) ou choisir un autre port via la variable d'environnement prévue.
5. Vérifier la réponse avec `web_fetch` sur `http://localhost:PORT/` (ou la route d'API). Contrôler le contenu attendu, pas seulement le statut.
6. Consigner le résultat (URL, statut, extrait). Laisser le serveur tourner sauf demande contraire.

## Règles
- Ne jamais déclarer « le serveur fonctionne » sans avoir lu les logs et obtenu une réponse.
- Un processus arrêté après erreur est un échec : corriger puis relancer.
