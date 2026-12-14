# Sécurité et gestion des accès de l'Observatoire

## Fonctionnement des accès

- **Visiteur :** accès libre à la carte, aux couches et aux informations publiques, sans compte.
- **Observateur connecté :** accès à son espace observateur.
- **Administrateur connecté :** invitation des comptes, attribution des rôles et consultation de l'historique.

La connexion utilise uniquement **Supabase Auth avec adresse e-mail et mot de passe**. Aucun compte Google Cloud ni client OAuth Google n'est nécessaire.

## Mise en service Supabase

1. Vérifier que le projet Supabase est actif.
2. Dans **Authentication > Providers**, activer le fournisseur **Email**.
3. Dans **Authentication > URL Configuration**, définir l'URL du site GitHub Pages comme URL du site et ajouter cette même URL aux redirections autorisées.
4. Dans **Authentication > Settings**, conserver la confirmation d'adresse e-mail si le service d'envoi de courriels est configuré.
5. Vérifier que le fichier `auth-config.js` contient le Project URL et la clé publique `anon/publishable` du projet. Ne jamais y placer une clé `service_role` ou `sb_secret_`.
6. Le premier compte administrateur doit être créé depuis **Supabase > Authentication > Users** (ou par une invitation depuis le tableau de bord).
7. Récupérer l'UUID de ce compte et lui attribuer le rôle administrateur dans SQL Editor :

```sql
update public.profiles
set role = 'administrateur', full_name = 'Administrateur principal'
where id = 'UUID_DU_COMPTE_ADMIN';
```

Remplacer `UUID_DU_COMPTE_ADMIN` par l'UUID réel du compte. Vérifier qu'une seule ligne a été modifiée.

8. Une fois le premier administrateur créé, désactiver les inscriptions publiques si elles ne sont pas nécessaires. Les nouveaux comptes seront invités par l'administrateur.

## Création et gestion des comptes

La création des comptes depuis l'espace d'administration passe par la fonction serveur `admin-create-user`. Elle vérifie que la personne connectée possède le rôle administrateur avant d'envoyer une invitation.

La fonction utilise les secrets gérés côté Supabase : `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY`. Ces secrets ne doivent jamais être copiés dans GitHub ou dans le JavaScript du navigateur.

Depuis **Espace observateur > Administration**, l'administrateur peut :
- inviter un nouvel utilisateur par e-mail ;
- choisir le rôle observateur ou administrateur ;
- modifier le rôle d'un compte existant ;
- consulter l'historique des connexions et des actions.

L'utilisateur invité reçoit un courriel pour finaliser la création de son compte et définir son mot de passe.

## Fonctions présentes

- Connexion par adresse e-mail et mot de passe.
- Vérification du profil et du rôle autorisé.
- Déconnexion.
- Demande de réinitialisation du mot de passe par e-mail.
- Invitation de comptes par l'administrateur via une fonction serveur.
- Changement du rôle observateur/administrateur.
- Historique des connexions, déconnexions, invitations et changements de rôle.
- Règles RLS sur les profils et le journal d'audit.

## Sécurité et limites

- La carte et les couches publiques restent consultables sans connexion.
- Les espaces réservés sont affichés selon le rôle de l'utilisateur. Les données et opérations sensibles doivent également être protégées côté base par les politiques RLS ou par des fonctions serveur.
- Les courriels d'invitation et de réinitialisation dépendent de la configuration SMTP et des limites d'envoi de Supabase.
- Les observations futures devront être stockées dans des tables avec des politiques RLS adaptées.
- Ne jamais partager un mot de passe, un code de vérification, une clé `service_role`, une clé `sb_secret_` ou un secret SMTP.
