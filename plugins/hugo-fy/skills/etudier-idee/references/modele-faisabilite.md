# Modèle de docs/faisabilite.md

C'est le document de référence du projet : la future session le lit avant toute chose. Il intègre les corrections des critiques, au lieu de recopier la synthèse.

## En-tête

- La date, la méthode de l'étude (nombre de chercheurs, synthèse, critiques, tours de vérification) et les liens vers `etude/` et `prompts/`.
- Les conventions : « **À trancher** » pour une décision qui revient à l'utilisateur, « *à vérifier* » pour un fait non confirmé.

## Les sections

1. **Le verdict.**
   - Oui ou non, franchement, et à quelles conditions : deux ou trois, pas plus.
   - Ce qui existe déjà, et ce qui distingue l'idée de l'existant.
2. **Ce qui est faisable.** Un tableau avec une ligne par fonction demandée et quatre colonnes :
   - la fonction ;
   - le verdict : faisable, en partie, fragile, non faisable ou interdit ;
   - d'où viennent les données ;
   - la limite principale.
3. **Ce que l'étude change par rapport à l'idée de départ**, du plus important au moins important : ce qu'on ajoute, ce qu'on retire, ce qu'on fait autrement, et pourquoi.
4. **Les garde-fous de la méthode** propres au domaine (statistiques, équilibrage, pédagogie…), mis en œuvre par paliers : le socle pour la première version, le reste ensuite. Terminer par une autocritique de la section, car le risque est la sur-ingénierie.
5. **Les règles et les obligations.**
   - Les règles des plateformes et ce qui est interdit.
   - La vie privée et le consentement.
   - Les démarches et leurs délais.
   - Ce qui reste un point gris, et la question à poser.
6. **L'architecture.**
   - Un schéma en texte, et les alternatives écartées.
   - **Qui détient les clés.** Claude ne voit aucune clé : l'utilisateur les pose lui-même, et le document dit où, par quelle commande et à quel moment.
   - Où vivent les identifiants réels des personnes : jamais dans un fichier suivi par git.
7. **La feuille de route.** Un tableau avec une ligne par étape : son contenu et son critère de fin mesurable. Le détail des grosses versions va en liste sous le tableau, pas en HTML dans les cellules. Les étapes types :
   - **Étape −1, le besoin, sans code.** Un test qui coûte quelques soirées, par exemple un sondage ou un prototype papier, et les démarches longues à lancer dès le premier jour.
   - **Étape 0, la réalité des données ou de la technique.** Un prototype qui confirme ou fait tomber les hypothèses de l'étude.
   - **v1, puis v2, et ainsi de suite.** Chaque version est découpée en lots qu'une session peut boucler. Les préconditions et les actions de l'utilisateur sont annoncées.
8. **Les risques.** Un tableau avec trois colonnes : le risque, sa gravité et sa parade.
9. **L'autocritique de l'étude.**
   - Ce qui n'a pas pu être lu ou vérifié.
   - Les faits venus de sources communautaires.
   - Les estimations présentées comme des mesures.
   - Les erreurs corrigées par les critiques et par les relecteurs.
   - Le risque inverse : en faire trop.
   - La date de péremption : quand relire le document.
10. **Les questions à trancher avec l'utilisateur**, numérotées, pour que les prompts puissent y renvoyer.

## Les règles d'écriture

- Chaque chiffre a sa source, ou porte la mention « *estimation* » ou « *à vérifier* ».
- Une recommandation claire à chaque choix, et la décision marquée « **À trancher** » quand elle revient à l'utilisateur.
- Les critères de succès et d'arrêt sont fixés d'avance et mesurables, avec la façon de les mesurer.
