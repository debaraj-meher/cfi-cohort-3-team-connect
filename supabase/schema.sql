-- ==============================================================================
-- CFI Cohort 3 Team Connect Portal — Supabase PostgreSQL Schema
-- ==============================================================================
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query).
-- Safe to run on fresh or existing databases (uses IF NOT EXISTS & ALTER ADD COLUMN).

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------------------------
-- 0. Cohort Settings Table (Configurable Target Teams, default 40)
-- ------------------------------------------------------------------------------
create table if not exists public.cohort_settings (
  id integer primary key default 1 check (id = 1),
  target_teams_count integer not null default 40 check (target_teams_count between 1 and 100),
  min_team_size integer not null default 8 check (min_team_size >= 1),
  max_team_size integer not null default 10 check (max_team_size >= min_team_size),
  updated_at timestamptz not null default now()
);

insert into public.cohort_settings (id, target_teams_count, min_team_size, max_team_size)
values (1, 40, 8, 10)
on conflict (id) do nothing;

-- ------------------------------------------------------------------------------
-- 1. Teams Table (Default Target: 40 teams, 8–10 students each)
-- ------------------------------------------------------------------------------
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  team_number integer not null unique check (team_number >= 1),
  code text not null unique,
  name text not null,
  track text not null default 'General',
  project_interest text,
  required_skills jsonb not null default '[]'::jsonb,
  description text,
  min_capacity integer not null default 8 check (min_capacity >= 1),
  max_capacity integer not null default 10 check (max_capacity >= min_capacity),
  leader_student_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.teams add column if not exists project_interest text;
alter table public.teams add column if not exists required_skills jsonb not null default '[]'::jsonb;

-- ------------------------------------------------------------------------------
-- 2. Import Batches Table (Bulk PDF / Text Import Audit)
-- ------------------------------------------------------------------------------
create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  storage_path text,
  pdf_type text not null check (pdf_type in ('structured_roster', 'narrative_intro', 'mixed')),
  total_extracted integer not null default 0,
  duplicates_skipped integer not null default 0,
  imported_count integer not null default 0,
  uploaded_by text,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 3. Students / Profiles Table
-- ------------------------------------------------------------------------------
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  email text not null unique,
  phone text,
  photo_url text,
  cohort text not null default 'Cohort 3',
  track_or_domain text,
  college_or_org text,
  city text,
  state text,
  skills jsonb not null default '[]'::jsonb,
  non_technical_skills jsonb not null default '[]'::jsonb,
  fintech_interests jsonb not null default '[]'::jsonb,
  preferred_role text,
  experience_level text,
  project_interests text,
  bio text,
  linkedin_url text,
  github_url text,
  -- Rule: Each student can select only ONE preferred team
  preferred_team_id uuid references public.teams(id) on delete set null,
  assigned_team_id uuid references public.teams(id) on delete set null,
  role text not null default 'student' check (role in ('student', 'admin')),
  -- Rule: Email verification followed by Admin approval
  email_verified boolean not null default false,
  email_verified_at timestamptz,
  approval_status text not null default 'pending_verification'
    check (approval_status in ('pending_verification', 'pending_approval', 'approved', 'rejected')),
  rejection_reason text,
  approved_by text,
  approved_at timestamptz,
  source text not null default 'registration'
    check (source in ('registration', 'pdf_import_structured', 'pdf_import_narrative', 'text_import', 'admin_created')),
  import_batch_id uuid references public.import_batches(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.students add column if not exists photo_url text;
alter table public.students add column if not exists state text;
alter table public.students add column if not exists non_technical_skills jsonb not null default '[]'::jsonb;
alter table public.students add column if not exists fintech_interests jsonb not null default '[]'::jsonb;
alter table public.students add column if not exists preferred_role text;
alter table public.students add column if not exists experience_level text;
alter table public.students add column if not exists project_interests text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'teams_leader_student_fk'
  ) then
    alter table public.teams
      add constraint teams_leader_student_fk
      foreign key (leader_student_id) references public.students(id) on delete set null;
  end if;
end $$;

create index if not exists idx_students_email_lower on public.students (lower(email));
create index if not exists idx_students_approval_status on public.students (approval_status);
create index if not exists idx_students_assigned_team on public.students (assigned_team_id);
create index if not exists idx_students_preferred_team on public.students (preferred_team_id);

-- ------------------------------------------------------------------------------
-- 4. Team Leader Applications Table
-- ------------------------------------------------------------------------------
create table if not exists public.team_leader_applications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  preferred_team_id uuid references public.teams(id) on delete set null,
  assigned_team_id uuid references public.teams(id) on delete set null,
  motivation text not null,
  experience text,
  availability_hours text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  admin_notes text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tl_apps_student on public.team_leader_applications (student_id);
create index if not exists idx_tl_apps_status on public.team_leader_applications (status);

-- ------------------------------------------------------------------------------
-- 5. Verification Tokens & Dev Email Verification Inbox
-- ------------------------------------------------------------------------------
create table if not exists public.verification_tokens (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  email text not null,
  token text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_verification_tokens_token on public.verification_tokens (token);

create table if not exists public.dev_email_inbox (
  id uuid primary key default gen_random_uuid(),
  recipient_email text not null,
  recipient_name text not null,
  subject text not null,
  body_text text not null,
  body_html text not null,
  verification_url text not null,
  token text not null,
  delivery_mode text not null default 'dev_inbox' check (delivery_mode in ('dev_inbox', 'smtp')),
  status text not null default 'sent' check (status in ('queued', 'sent', 'opened', 'verified')),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 6. Triggers: updated_at + Enforce Max Team Capacity
-- ------------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_teams_updated_at on public.teams;
create trigger trg_teams_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tl_apps_updated_at on public.team_leader_applications;
create trigger trg_tl_apps_updated_at
  before update on public.team_leader_applications
  for each row execute function public.set_updated_at();

create or replace function public.enforce_team_max_capacity()
returns trigger
language plpgsql
as $$
declare
  team_cap integer;
  current_count integer;
begin
  if new.assigned_team_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.assigned_team_id is not distinct from new.assigned_team_id then
    return new;
  end if;

  select max_capacity into team_cap from public.teams where id = new.assigned_team_id;
  select count(*) into current_count
    from public.students
    where assigned_team_id = new.assigned_team_id
      and id <> new.id
      and approval_status <> 'rejected';

  if current_count >= coalesce(team_cap, 10) then
    raise exception 'Team capacity limit (%) reached for team %', coalesce(team_cap, 10), new.assigned_team_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_team_max_capacity on public.students;
create trigger trg_enforce_team_max_capacity
  before insert or update of assigned_team_id on public.students
  for each row execute function public.enforce_team_max_capacity();

-- ------------------------------------------------------------------------------
-- 7. Initialize 40 Teams (Team 01 .. Team 40) — NO fake students
-- ------------------------------------------------------------------------------
insert into public.teams (team_number, code, name, track, min_capacity, max_capacity)
select
  n,
  'TEAM-' || lpad(n::text, 2, '0'),
  'Team ' || lpad(n::text, 2, '0'),
  'FinTech & InsurTech',
  8,
  10
from generate_series(1, 40) as s(n)
on conflict (team_number) do nothing;

-- ------------------------------------------------------------------------------
-- 8. Row-Level Security (RLS)
-- ------------------------------------------------------------------------------
alter table public.cohort_settings enable row level security;
alter table public.teams enable row level security;
alter table public.students enable row level security;
alter table public.team_leader_applications enable row level security;
alter table public.verification_tokens enable row level security;
alter table public.dev_email_inbox enable row level security;
alter table public.import_batches enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.students
    where auth_user_id = auth.uid()
      and role = 'admin'
      and approval_status = 'approved'
  );
$$;

drop policy if exists "cohort_settings_read" on public.cohort_settings;
create policy "cohort_settings_read" on public.cohort_settings
  for select using (true);

drop policy if exists "cohort_settings_admin" on public.cohort_settings;
create policy "cohort_settings_admin" on public.cohort_settings
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "teams_public_read" on public.teams;
create policy "teams_public_read" on public.teams
  for select using (true);

drop policy if exists "teams_admin_write" on public.teams;
create policy "teams_admin_write" on public.teams
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "students_directory_read" on public.students;
create policy "students_directory_read" on public.students
  for select using (
    (approval_status = 'approved' and email_verified = true and role = 'student')
    or auth_user_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "students_self_update" on public.students;
create policy "students_self_update" on public.students
  for update using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());

drop policy if exists "students_admin_all" on public.students;
create policy "students_admin_all" on public.students
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "tl_apps_read" on public.team_leader_applications;
create policy "tl_apps_read" on public.team_leader_applications
  for select using (
    exists (
      select 1 from public.students s
      where s.id = student_id and s.auth_user_id = auth.uid()
    )
    or public.is_admin()
  );

drop policy if exists "tl_apps_insert_self" on public.team_leader_applications;
create policy "tl_apps_insert_self" on public.team_leader_applications
  for insert with check (
    exists (
      select 1 from public.students s
      where s.id = student_id and s.auth_user_id = auth.uid()
    )
    or public.is_admin()
  );

drop policy if exists "tl_apps_admin_update" on public.team_leader_applications;
create policy "tl_apps_admin_update" on public.team_leader_applications
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "import_batches_admin" on public.import_batches;
create policy "import_batches_admin" on public.import_batches
  for all using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------------------------
-- 9. Supabase Storage Buckets (PDF Imports + Student Profile Photos)
-- ------------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('cohort-pdfs', 'cohort-pdfs', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('student-photos', 'student-photos', true)
on conflict (id) do nothing;
