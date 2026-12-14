-- Schéma sécurité de l'Observatoire : profils, rôles et journal d'audit.
-- À exécuter dans Supabase SQL Editor. Désactiver les inscriptions publiques.

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '',
 role text not null check (role in ('observateur','administrateur')),
 created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.is_observatoire_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='administrateur'); $$;
revoke all on function public.is_observatoire_admin() from public;
grant execute on function public.is_observatoire_admin() to authenticated;

drop policy if exists "Lecture profil personnel ou admin" on public.profiles;
create policy "Lecture profil personnel ou admin" on public.profiles for select to authenticated
using (id=auth.uid() or public.is_observatoire_admin());
drop policy if exists "Gestion profils par administrateur" on public.profiles;
create policy "Gestion profils par administrateur" on public.profiles for all to authenticated
using (public.is_observatoire_admin()) with check (public.is_observatoire_admin());
grant select on public.profiles to authenticated;
grant insert,update,delete on public.profiles to authenticated;

create table if not exists public.audit_logs (
 id bigint generated always as identity primary key,
 user_id uuid references auth.users(id) on delete set null,
 action text not null check (action in ('login','logout','password_reset_requested','profile_view','account_invited','role_updated')),
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table public.audit_logs enable row level security;
drop policy if exists "Utilisateur ajoute son propre journal" on public.audit_logs;
create policy "Utilisateur ajoute son propre journal" on public.audit_logs
 for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "Administrateur consulte journal" on public.audit_logs;
create policy "Administrateur consulte journal" on public.audit_logs
 for select to authenticated using (public.is_observatoire_admin());
grant insert on public.audit_logs to authenticated;
grant select on public.audit_logs to authenticated;

create or replace function public.log_observatoire_action(p_action text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security invoker set search_path=public
as $$
begin
 if auth.uid() is null then raise exception 'Authentification requise'; end if;
 if p_action not in ('login','logout','password_reset_requested','profile_view','account_invited','role_updated') then
   raise exception 'Action non autorisée';
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),p_action,coalesce(p_details,'{}'::jsonb));
end; $$;
revoke all on function public.log_observatoire_action(text,jsonb) from public;
grant execute on function public.log_observatoire_action(text,jsonb) to authenticated;

-- Les comptes sont invités par l'administrateur via la fonction serveur
-- supabase/functions/admin-create-user. Ne jamais créer les comptes avec une clé secrète dans le navigateur.
-- Après invitation, l'Edge Function crée le profil et journalise l'action.


-- Crée automatiquement un profil observateur à la création d'un utilisateur Auth.
-- L'attribution du rôle administrateur reste une opération manuelle et contrôlée.
create or replace function public.handle_new_observatoire_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into public.profiles(id,full_name,role)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name',''),'observateur')
 on conflict(id) do nothing;
 return new;
end; $$;
drop trigger if exists on_auth_user_created_observatoire on auth.users;
create trigger on_auth_user_created_observatoire after insert on auth.users
for each row execute procedure public.handle_new_observatoire_user();
