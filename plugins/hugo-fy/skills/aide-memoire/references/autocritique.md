# Autocritique et relecture adverse

## L'essentiel

**Pourquoi.** L'auteur d'un travail voit mal ses propres trous. Sur l'étude d'un projet récent, des relecteurs indépendants ont trouvé :
- 29 corrections oubliées ou mal reprises ;
- puis deux points qui auraient bloqué la première version : des e-mails de connexion qui n'arrivaient pas, et des clés que Claude aurait dû voir.

L'auteur ne les avait pas vus.

**La section « Autocritique ».** Tout livrable important (plan, étude, rapport, fonctionnalité, configuration) se termine par 5 points concrets au plus :
- ce qui peut échouer ;
- ce qui n'est pas vérifié ;
- les hypothèses fragiles ;
- ce que je referais autrement.

Pas de section pour la forme : « rien de notable » est une réponse valable. Exemple : « le site concurrent n'a pas pu être lu (erreur 403) : la comparaison avec ce qui t'inspire reste à faire avec toi ».

**Faire attaquer par un autre.** Quand c'est utile, un sous-agent qui ne l'a pas écrit relit le livrable pour le faire tomber :
- l'agent `critique` pour un document, des prompts ou un skill que d'autres exécuteront ;
- l'agent `relecteur` pour du code.

**Quand c'est utile.** Les modèles récents (Opus 5.6) vérifient déjà beaucoup leur propre travail : un agent lancé pour « revérifier » coûte sans rien apporter. Un regard neuf garde sa valeur, parce qu'il ne connaît pas le raisonnement de l'auteur, mais seulement là où une erreur coûterait cher. Le seuil :

| Livrable | Relecture |
|---|---|
| Un texte, un style, une petite correction couverte par un test, ou un plan que l'utilisateur valide lui-même | Aucune : la section « Autocritique », ou une ligne « non vérifié », suffit |
| Du code qui touche aux droits, à la sécurité, aux données, à un calcul ou à un format partagé entre modules, avant le commit | Un sous-agent `relecteur`, un passage |
| Un document ou des prompts qu'une autre session ou un tiers exécutera, un skill, une configuration partagée | Un sous-agent `critique`, un passage |
| Un dossier complet, comme celui de `/hugo-fy:etudier-idee` | Les trois regards et la boucle, décrits plus bas |

**Après les corrections, l'auteur relit ce qu'il a changé**, car chaque réécriture introduit ses propres incohérences. Un agent n'est relancé que si les corrections sont importantes, deux tours au plus. La passe de non-régression par un agent est réservée aux dossiers complets.

**Remettre en cause ses choix.** Quand un fait contredit une décision précédente, le dire et corriger, même si c'était ma propre recommandation.

**Revérifier les chiffres.** Un chiffre d'un sous-agent qui porte une décision se recalcule par un script avant d'être présenté. Sur un projet de jeu, un sous-agent Opus a donné avec assurance des pourcentages faux (72 % au lieu de 63 %).

**Des tests proportionnés.** Pendant le travail, seulement les tests concernés par la modification ; la suite complète une fois à la fin. Un bug difficile à reproduire ou une migration risquée se vérifie autant que nécessaire.

**Preuves avant de dire « fini ».** Chaque affirmation (« tests verts », « build OK », « corrigé ») s'appuie sur une commande exécutée *après* la dernière modification, jamais sur un passage antérieur ni sur une intuition (« devrait marcher »). Si une vérification n'a pas tourné, le dire clairement dans l'autocritique.

## Pour aller plus loin

### Les trois regards d'une relecture adverse

| Regard | Question | Modèle |
|---|---|---|
| Complétude | Tout ce qui devait y être y est-il ? Par exemple, les corrections demandées par une critique | Sonnet : c'est une grille |
| Cohérence | Liens, renvois, chiffres et règles identiques partout ; rien de contradictoire entre deux fichiers | Sonnet : c'est une grille |
| Exécutant | À la place de celui qui suivra le livrable : qu'est-ce qui ne peut pas marcher, qu'est-ce qui manque, quelle action humaine n'est pas annoncée ? | Opus : c'est du jugement. C'est ce regard que les deux autres ne remplacent pas |

Les trois tournent en parallèle, sur des agents qui n'ont pas écrit le livrable. Avec l'outil Workflow, c'est un workflow de 3 agents. Sinon, ce sont trois appels de l'outil Agent dans un même message.

### La boucle

1. Les trois regards rendent leurs remarques, classées bloquant, à corriger ou mineur.
2. L'auteur corrige.
3. Une passe de **clôture et non-régression** vérifie chaque remarque (traitée, écartée avec une raison, ou non traitée) et cherche ce que les corrections ont cassé.
4. On s'arrête quand il ne reste que du mineur, au bout de 3 tours au plus.

### Les pièges

- **Le critique qui confirme.** Un agent à qui l'on donne sa propre conclusion tend à la confirmer. Donne-lui le livrable, pas ton avis, et demande-lui de réfuter.
- **L'autocritique creuse.** Cinq précautions génériques (« des bugs sont possibles ») ne servent à rien. Chaque point doit nommer un fichier, un chiffre ou une décision.
- **Le coût.** Une relecture à trois regards coûte trois agents par tour : elle se réserve aux dossiers complets (voir le seuil plus haut).
- **Le tour raté pris pour un tour propre.** Un regard qui n'a rien rendu ne signale aucun problème. Vérifie que chaque regard a rendu son résultat avant de conclure « rien à corriger ».
- **La non-régression sur Opus.** C'est une grille : Sonnet suffit, même quand le premier tour utilisait l'agent `critique`.

### Où vont les leçons

- **Une leçon pour le projet** va dans son CLAUDE.md ou dans sa mémoire.
- **Une leçon pour le kit ou la configuration Claude** va dans la boîte aux lettres indiquée dans le CLAUDE.md global. Seule la session qui gère le kit la traite et la retire. `/hugo-fy:bilan` signale seulement les lignes qui concernent le projet.
