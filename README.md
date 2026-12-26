# Ma Todo List

Petit projet pour apprendre le TypeScript en construisant une vraie webapp.

Tu as trois pièces :

1. **La page web** (`src/client`) : ce que tu vois dans le navigateur.
2. **Le serveur** (`src/server`) : il reçoit les demandes, vérifie qui tu es, et parle à la base.
3. **SQLite** (`data/todo.db`) : un fichier sur le disque, comme un cahier.

```
Navigateur  →  Serveur Express  →  Fichier data/todo.db
```

## Lancer le projet

Il faut [Node.js](https://nodejs.org) d'installé.

```bash
npm install
npm run dev
```

Ensuite ouvre [http://localhost:5173](http://localhost:5173).

- La page tourne sur le port 5173.
- Le serveur tourne sur le port 3000.
- Vite transmet les appels `/api` au serveur, pour que tu n'aies qu'une seule adresse à ouvrir.

## Par où lire le code

Si tu débutes, lis dans cet ordre :

1. [`src/client/index.html`](src/client/index.html) — la structure de la page
2. [`src/client/main.ts`](src/client/main.ts) — les clics, les formulaires, l'affichage
3. [`src/server/index.ts`](src/server/index.ts) — les routes du serveur
4. [`src/server/auth.ts`](src/server/auth.ts) — inscription et connexion
5. [`src/server/todos.ts`](src/server/todos.ts) — créer, lire, modifier, supprimer
6. [`migrations/001_init.sql`](migrations/001_init.sql) — les tables SQLite
7. [`src/server/migrate.ts`](src/server/migrate.ts) — comment le cahier grandit

## Les migrations

Une migration est un fichier SQL numéroté dans [`migrations/`](migrations/).

Au démarrage, le serveur :

1. regarde la table `schema_migrations` (la liste des pages déjà collées) ;
2. joue les fichiers pas encore joués ;
3. note leur nom pour ne pas les rejouer.

Si plus tard tu ajoutes une colonne, crée `migrations/002_quelque_chose.sql`. Ne réécris pas `001_init.sql` sur une base déjà utilisée.

## Ce que l'app sait faire

- Créer un compte avec email + mot de passe
- Ajouter, modifier, cocher et supprimer une tâche
- Donner **une** catégorie et **plusieurs** tags
- Afficher les tâches groupées par catégorie
- Chercher dans le titre, la description, les tags et la catégorie
- Trier par date d'échéance
- Rappeler les tâches bientôt dues ou en retard (dans la page + notification du navigateur)

## Catégorie ou tag ?

- **Catégorie** = un tiroir. Une tâche en a au plus une. Exemple : Travail.
- **Tag** = une étiquette. Une tâche peut en avoir plusieurs. Exemple : urgent, appel.
