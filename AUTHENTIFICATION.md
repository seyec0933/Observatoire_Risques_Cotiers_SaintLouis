# Sécurité et gestion des accès de l'Observatoire

## Fonctionnement des accès (inscription obligatoire)

- **Visiteur non connecté :** ne peut pas consulter le contenu du site ; il voit uniquement l'écran de connexion et le formulaire de création de compte.
- **Nouvel utilisateur :** peut créer son propre compte avec nom complet, adresse e-mail et mot de passe. Le rôle attribué automatiquement est « observateur ».
- **Observateur connecté :** accède à l'observatoire et à son espace.
- **Administrateur connecté :** peut inviter des utilisateurs, modifier les rôles et consulter l'historique.

La connexion utilise Supabase Auth avec adresse e-mail et mot de passe. Aucun compte Google Cloud ni client OAuth Google n'est nécessaire.

## Configuration indispensable dans Supabase

1. Dans **Authentication > Providers > Email**, activer l'inscription par e-mail (Sign-ups).
2. Dans **Authentication > URL Configuration**, définir l'URL GitHub Pages comme URL du site et l'ajouter aux redirections autorisées :
   `https://seyec0933.github.io/Observatoire_Risques_Cotiers_SaintLouis/`
3. Configurer l'envoi d'e-mails (SMTP) si la confirmation d'adresse e-mail est activée. Sans e-mail de confirmation délivré, les nouveaux utilisateurs ne pourront pas terminer leur inscription.
4. Vérifier que `auth-config.js` contient uniquement l'URL du projet et la clé publique publishable/anon. Ne jamais placer une clé `service_role` ou `sb_secret_` dans le navigateur ou GitHub.
5. Le premier administrateur est créé depuis Supabase Authentication, puis son profil reçoit manuellement le rôle `administrateur` dans SQL Editor. Ne pas donner ce rôle aux inscriptions publiques.

## Création et gestion des comptes

Le formulaire public appelle `supabase.auth.signUp()`. Le déclencheur SQL `handle_new_observatoire_user` crée automatiquement un profil avec le rôle `observateur`. Les métadonnées envoyées par le navigateur servent uniquement au nom complet ; elles ne permettent pas de choisir un rôle.

L'administrateur peut aussi inviter un utilisateur via la fonction serveur `admin-create-user`. Celle-ci vérifie le rôle administrateur et utilise les secrets stockés côté Supabase : `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY`.

## Fonctions présentes

- Accès au contenu du site conditionné à une session authentifiée.
- Inscription publique d'un compte observateur.
- Connexion et déconnexion par e-mail/mot de passe.
- Vérification du profil et du rôle.
- Réinitialisation du mot de passe par e-mail.
- Invitation de comptes par l'administrateur.
- Changement du rôle observateur/administrateur.
- Historique des connexions et des actions.
- RLS sur les profils et le journal d'audit.

## Limite importante : fichiers cartographiques

Le site est hébergé sur GitHub Pages, qui publie les fichiers du dépôt. Le verrouillage de l'interface empêche la consultation normale du site sans connexion, mais ne rend pas privés les fichiers cartographiques placés dans le dépôt public : une personne connaissant leur URL directe peut toujours les télécharger.

Pour exiger une authentification aussi sur chaque fichier, il faut déplacer les données dans un stockage privé (par exemple un bucket Supabase privé), puis les charger depuis le navigateur après connexion avec la session de l'utilisateur. Cette migration des fichiers n'est pas réalisée par le simple verrouillage de l'interface.

Ne jamais partager un mot de passe, un code de vérification, une clé `service_role`, une clé `sb_secret_` ou un secret SMTP.
