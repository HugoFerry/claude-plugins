# Formuler une demande

## L'essentiel

- **Le but et sa raison**, pas seulement la tâche : « je veux suivre mes fibres semaine par semaine » plutôt que « ajoute un graphique ».
- **Un critère de fin vérifiable :** « les tests passent et le graphique s'affiche sur mobile ».
- **Le contexte que Claude ne peut pas deviner :** contraintes, décisions déjà prises, ce qui a été essayé.
- **Pour une grosse tâche, un plan d'abord**, validé avant de toucher au code.
- **Les moyens de vérifier :** tests, commande à lancer, capture d'écran du résultat attendu.
- **Une tâche par session**, avec `/clear` entre deux sujets sans rapport.
- **Montrer plutôt que décrire :** une photo, un croquis, une capture d'écran annotée, un fichier cité, le message d'erreur complet. Opus 5.6 lit nettement mieux les images que les modèles précédents.
- **Pour un problème ouvert, donner de quoi mesurer la réussite** (un score, un test qui échoue, un temps à battre) et les limites, sans dicter les étapes.
- **Dire combien vérifier**, et donner un budget de temps pour une longue tâche (« vise environ 60 minutes »).
- **Interrompre tôt** si Claude part dans la mauvaise direction.

## Pour aller plus loin

### Modèles

Nouvelle fonctionnalité :
```
Je veux <résultat pour l'utilisateur> parce que <raison>.
Contraintes : <…>.
C'est fini quand : <tests, comportement visible>.
Commence par un plan et attends mon accord.
```

Bug :
```
Symptôme : <ce que je vois>. Attendu : <ce que je devrais voir>.
Pour reproduire : <étapes>. Erreur complète : <copie>.
Trouve la cause avant de corriger, puis ajoute un test qui échouait avant la correction.
```

Comprendre du code :
```
Explique-moi comment <partie du code> fonctionne, avec les fichiers clés, sans rien modifier.
```

Relecture :
```
Fais relire <changement> par un sous-agent qui ne l'a pas écrit, et classe les problèmes par gravité.
```

### Réglages selon la tâche

- **Par défaut :** Opus, effort moyen.
- **Bug retors ou question d'architecture :** Opus, effort élevé, mode plan.
- **Retouche simple :** Sonnet, ou effort bas.
- **À chaque nouveau modèle**, les niveaux d'effort ne donnent plus la même quantité de réflexion : repartir de moyen et comparer.
- **Longue session :** surveiller `/context`. Utiliser `/compact` en disant quoi garder, ou `/clear` pour repartir d'un résumé.
