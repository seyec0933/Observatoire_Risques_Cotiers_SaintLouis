-- Authentification et rôles de l'Observatoire des risques côtiers
-- Exécuter dans Supabase > SQL Editor.
-- Désactiver les inscriptions publiques dans Authentication > Settings.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null check (role in ('observateur', 'administrateur')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.is_observatoire_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'administrateur'
  );
$$;

revoke all on function public.is_observatoire_admin() from public;
grant execute on function public.is_observatoire_admin() to authenticated;

drop policy if exists "Lecture profil personnel ou admin" on public.profiles;
create policy "Lecture profil personnel ou admin"
on public.profiles for select to authenticated
using (id = auth.uid() or public.is_observatoire_admin());

drop policy if exists "Gestion profils par administrateur" on public.profiles;
create policy "Gestion profils par administrateur"
on public.profiles for all to authenticated
using (public.is_observatoire_admin())
with check (public.is_observatoire_admin());

grant select on public.profiles to authenticated;
grant insert, update, delete on public.profiles to authenticated;

-- Après invitation de chaque utilisateur dans Authentication > Users,
-- récupérer son UUID et exécuter une insertion :
-- insert into public.profiles (id, full_name, role)
-- values ('UUID-UTILISATEUR', 'Nom complet', 'observateur');
-- Pour l'administrateur, remplacer 'observateur' par 'administrateur'.
--
-- Les données cartographiques existantes restent publiques en lecture.
-- Toute table future d'observations devra avoir RLS et des politiques dédiées.
