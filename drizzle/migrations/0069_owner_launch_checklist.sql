create table public.owner_checklists (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  token_hash text unique,
  token_expires_at timestamptz,
  recipient_email text,
  link_created_at timestamptz,
  link_sent_at timestamptz,
  last_opened_at timestamptz,
  completed_at timestamptz,
  completion_notified_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.owner_checklist_answers (
  checklist_id uuid not null references public.owner_checklists(id) on delete cascade,
  item_key text not null,
  done boolean not null default false,
  choice text,
  note text,
  updated_at timestamptz not null default now(),
  primary key (checklist_id, item_key)
);

create table public.owner_checklist_questions (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.owner_checklists(id) on delete cascade,
  item_key text,
  question text not null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index owner_checklist_questions_checklist_idx on public.owner_checklist_questions (checklist_id, created_at desc);

alter table public.owner_checklists enable row level security;
alter table public.owner_checklist_answers enable row level security;
alter table public.owner_checklist_questions enable row level security;

revoke all on public.owner_checklists, public.owner_checklist_answers, public.owner_checklist_questions from public, anon, authenticated;
grant select (id, slug, token_expires_at, recipient_email, link_created_at, link_sent_at, last_opened_at, completed_at, created_at, updated_at) on public.owner_checklists to authenticated;
grant select on public.owner_checklist_answers, public.owner_checklist_questions to authenticated;
grant all on public.owner_checklists, public.owner_checklist_answers, public.owner_checklist_questions to service_role;

create policy "Admins read owner checklists" on public.owner_checklists for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
create policy "Admins read owner checklist answers" on public.owner_checklist_answers for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
create policy "Admins read owner checklist questions" on public.owner_checklist_questions for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));