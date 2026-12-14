# Configuration de l'authentification

La carte et les couches publiques restent consultables sans compte. La connexion est réservée aux profils **observateur** et **administrateur**.

## Étapes d'activation

1. Créer un projet sur Supabase.
2. Dans **Authentication > Settings**, désactiver les inscriptions publiques. Les comptes seront invités/créés par l'administrateur.
3. Dans **SQL Editor**, exécuter le fichier `supabase/schema.sql`.
4. Dans **Project Settings > API**, copier l'URL du projet et la clé **anon/publishable**.
5. Remplacer les valeurs fictives dans `auth-config.js`.
6. Dans **Authentication > URL Configuration**, ajouter l'adresse GitHub Pages de l'observatoire aux URL autorisées et de redirection.
7. Dans **Authentication > Users**, inviter les observateurs et l'administrateur.
8. Pour chaque compte invité, récupérer son UUID et exécuter :
   `insert into public.profiles (id, full_name, role) values ('UUID', 'Nom complet', 'observateur');`
   Pour le compte administrateur, utiliser `administrateur`.

## Mesures de sécurité

- Ne jamais publier la clé `service_role` ou une clé secrète dans le dépôt.
- La clé anon/publishable est conçue pour le navigateur, mais uniquement avec les politiques RLS activées.
- Un utilisateur ne peut lire que son profil ; un administrateur peut gérer les profils.
- Un compte sans rôle valide est automatiquement déconnecté.
- Les visiteurs ne sont pas obligés de se connecter.

## Limite de cette première version

Le module assure l'authentification et la vérification du rôle. Les formulaires d'ajout/validation d'observations ne sont pas encore développés. Toute future fonction réservée aux observateurs ou administrateurs devra être protégée côté base de données, et pas seulement masquée dans l'interface.
