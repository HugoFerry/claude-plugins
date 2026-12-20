# Choix du modèle et délégation

Avant un plan, une tâche non triviale ou le lancement d'un sous-agent (jamais pour une petite retouche), choisis le niveau le plus adapté **parmi les modèles disponibles dans l'environnement** et annonce-le en une ligne avec la raison :

- **Léger / rapide** : tâches mécaniques, tris, reformatage, vérifications répétitives, recherche volumineuse en sous-agent.
- **Standard (rapide et fiable)** : tâche bien cadrée au résultat vérifiable (bug reproduit, tests, fonction spécifiée, relecture selon une grille). Après deux échecs sur le même problème, bascule sur le niveau supérieur.
- **Fort (raisonnement)** : architecture, design, équilibrage, sécurité/droits, arbitrages ouverts, synthèse, découpage d'un gros chantier. *(Si un mode hybride planificateur/exécuteur comme Orchestrator est actif, il gère déjà la bascule plan → exécution sur le fil principal.)*
- **Très lourd / coûteux** *(si disponible)* : jamais sans l'accord explicite de Hugo (réservé aux chantiers longs autonomes ou aux problèmes qui ont résisté à deux tentatives du modèle fort).

## Économie et coordination

- Avant une nouvelle idée de projet ou une fonctionnalité importante encore floue, propose d'abord `/grill-me` à Hugo pour verrouiller les décisions par questions (puis `/hugo-fy:etudier-idee` avant `/hugo-fy:demarrer-projet` pour un nouveau projet).
- Délègue ce qui lit beaucoup pour rendre peu (recherche dans le code, logs, documentation, sources) ; fais-le seul quand cela tient en quelques actions.
- Évite de changer de modèle en plein milieu d'une conversation (cela fait relire tout le contexte) : préfère une nouvelle session ou un sous-agent dédié, en indiquant en tête de consigne le niveau conseillé.
- Adapte l'effort à la tâche (bas pour le mécanique et les vérifications, moyen par défaut, élevé seulement pour le jugement). Signale en une ligne si la session principale tourne inutilement à un niveau très élevé.
- En équipe d'agents (3 coéquipiers au maximum), demande toujours l'accord de Hugo avant de la lancer.
