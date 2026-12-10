# Design — nom, identité, UI/UX

## Nom : **Cairn**
- Un *cairn* est un tas de pierres empilées que l'on laisse sur un chemin : chaque pierre marque une étape franchie. C'est exactement la logique de l'agent (étapes vérifiées, notées, empilées).
- Court, mémorisable, sonne professionnel et outil de développement, **sans sonorité « IA »** (pas de « GPT », « Bot », « Mind », « Brain »).
- Le codename du dépôt reste **NoAgent** (`mouusieur/NoAgent`).
- À vérifier avant publication commerciale : collisions de marque et de nom de paquet.

## Identité visuelle : néo-brutalisme arrondi
Références : Hermes Agent (sobriété terminal/desktop) et Cursor (panneaux, densité, diff).

Principes :
1. **Bordures franches** 2 px, couleur encre `#111`.
2. **Ombres décalées** sans flou (`box-shadow: 4px 4px 0 #111`), réactives au survol (translation de 2 px).
3. **Coins arrondis** généreux (14–20 px) — c'est ce qui distingue du brutalisme pur.
4. **Typographie** : *Space Grotesk* (titres, interface) et *JetBrains Mono* (code, logs), embarquées localement.
5. **Couleurs** : fond papier chaud, accents saturés, aucun dégradé.

### Palette
| Rôle | Nom | Hex |
|---|---|---|
| Encre (texte, bordures) | Ink | `#111111` |
| Fond clair | Paper | `#F4EFE4` |
| Fond sombre | Graphite | `#16161A` |
| Action principale | Signal | `#FF5B2E` |
| Succès / validé | Moss | `#B9E37A` |
| Outils / information | Sky | `#8CC8FF` |
| Réflexion / attention | Sun | `#FFD94D` |
| Erreur / arrêt | Ember | `#FF4D6D` |
| Skills / mémoire | Lilac | `#CDB8FF` |

## Architecture de l'écran
```
┌──────────┬──────────────────────────────────┬──────────────────┐
│ Sidebar  │ Fil de l'agent                   │ Panneau          │
│ ─ Chat   │  · message utilisateur           │ contextuel       │
│ ─ Work-  │  · pensée (repliable)            │ (fichiers,       │
│   space  │  · carte outil (commande, sortie)│  processus,      │
│ ─ Proc.  │  · étape N/M  ✔ 9/10             │  plan, diff)     │
│ ─ Skills │                                  │                  │
│ ─ Fourn. │ [ Saisie ]           [Envoyer ▶] │                  │
└──────────┴──────────────────────────────────┴──────────────────┘
```

## Animations (prévues)
- Splash d'entrée : pierres qui s'empilent une à une (CSS + Framer Motion).
- Transitions de vue : glissement court avec ressort doux.
- Cartes d'outils : apparition échelonnée, passage Running → Done avec bascule de couleur.
- Indicateur de réflexion : trois blocs qui rebondissent.
- Installeur : bannière animée et pages d'installation personnalisées.

## Accessibilité
- Contraste AA minimum sur les deux thèmes.
- `prefers-reduced-motion` respecté (animations désactivées).
- Navigation complète au clavier, focus visible (anneau Signal).
