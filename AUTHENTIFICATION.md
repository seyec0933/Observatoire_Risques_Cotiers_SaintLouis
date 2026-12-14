# Sécurité et gestion des accès de l'Observatoire

## Fonctionnement des accès

- **Visiteur :** accès libre à la carte, aux couches et aux informations publiques.
- **Observateur connecté :** accès à son espace privé.
- **Administrateur connecté :** création/invitation des comptes, attribution des rôles et consultation de l'historique.

La carte publique n'est pas bloquée par la connexion. Les espaces privés ne s'affichent qu'après vérification du rôle dans Supabase.

## Connexion Google de l'administrateur principal

Adresse prévue : **seyec0933@gmail.com**.

1. Dans Google Cloud Console, créez un client OAuth de type « Application Web ».
2. Dans Supabase > Authentication > Providers > Google, activez Google et renseignez le Client ID et le Client Secret.
3. Dans Google Cloud, ajoutez comme URI de redirection autorisée l'URL de rappel affichée par Supabase (généralement `https://<project-ref>.supabase.co/auth/v1/callback`).
4. Dans Supabase > Authentication > URL Configuration, ajoutez l'URL GitHub Pages de l'observatoire aux URL autorisées.
5. Pour la toute première connexion Google, autorisez temporairement les nouvelles inscriptions dans Supabase (Authentication > Settings), puis cliquez sur « Continuer avec Google » et choisissez **seyec0933@gmail.com**. Après avoir attribué le rôle administrateur à ce compte, désactivez les inscriptions publiques. Les comptes suivants devront être invités par un administrateur.
6. Après la première connexion, le compte est créé comme observateur. Dans Supabase > Authentication > Users, copiez son UUID et exécutez dans SQL Editor :

```sql
update public.profiles
set role = 'administrateur', full_name = 'Administrateur principal'
where id = 'UUID_DU_COMPTE_GOOGLE'
  and lower((select email from auth.users where id = public.profiles.id)) = 'seyec0933@gmail.com';
```

Vérifiez qu'une seule ligne a été modifiée. Ne partagez jamais le Client Secret Google ni la clé `service_role`.

## Mise en service Supabase

1. Créer un projet Supabase.
2. Dans **Authentication > Settings**, autoriser temporairement les nouvelles inscriptions uniquement pour créer le compte Google administrateur initial.
3. Dans **SQL Editor**, exécuter tout le fichier `supabase/schema.sql`.
4. Dans **Project Settings > API**, copier le Project URL et la clé publique `anon/publishable`.
5. Remplacer les valeurs fictives dans `auth-config.js`. Ne jamais y mettre la clé `service_role`.
6. Dans **Authentication > URL Configuration**, autoriser l'URL GitHub Pages de l'observatoire comme site et URL de redirection.
7. Créer le premier compte administrateur dans **Authentication > Users** (invitation ou création).
8. Récupérer son UUID et l'inscrire comme administrateur dans SQL Editor :
   `update public.profiles set role = 'administrateur', full_name = 'Administrateur principal' where id = 'UUID-ADMIN';`
9. Désactiver ensuite les inscriptions publiques dans **Authentication > Settings**.

## Déployer la fonction sécurisée de création de comptes

La création d'utilisateurs nécessite une fonction serveur. La clé secrète Supabase ne doit jamais être intégrée au JavaScript du navigateur.

Avec Supabase CLI, depuis le dossier local du projet :
```bash
supabase login
supabase link --project-ref VOTRE_PROJECT_REF
supabase functions deploy admin-create-user
```

La fonction utilise les secrets gérés par Supabase : `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY`. Ne les copiez pas dans GitHub ou dans `auth-config.js`.

Depuis **Espace observateur > Administration**, un administrateur peut inviter un utilisateur par e-mail et choisir son rôle. L'utilisateur reçoit un courriel d'invitation pour définir son mot de passe. L'administrateur peut également modifier le rôle d'un compte existant.

## Fonctions présentes

- Connexion par e-mail et mot de passe.
- Vérification du profil et du rôle autorisé.
- Déconnexion.
- Demande de réinitialisation du mot de passe par e-mail.
- Invitation/création de comptes par un administrateur via une Edge Function.
- Changement du rôle observateur/administrateur.
- Historique des connexions, déconnexions, invitations et changements de rôle (visible par l'administrateur).
- Règles RLS sur les profils et le journal d'audit.

## Limites et bonnes pratiques

- L'interface privée est conditionnée par le rôle, et les données sensibles doivent aussi être protégées par RLS ou par des fonctions serveur. Masquer un panneau HTML ne constitue pas une protection suffisante.
- Les couches géographiques actuellement publiques restent consultables par tous, conformément au fonctionnement demandé.
- Les observations futures devront être stockées dans des tables avec politiques RLS spécifiques.
- La réinitialisation du mot de passe dépend de la configuration des e-mails Supabase et des URL de redirection.
- Pour renforcer la sécurité, activer la vérification e-mail, imposer des mots de passe robustes et activer l'authentification multifacteur si nécessaire.
