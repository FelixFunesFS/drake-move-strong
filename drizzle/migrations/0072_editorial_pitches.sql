create table public.editorial_pitches (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'open' check (status in ('open','writing','picked','passed','expired')),
  pitches jsonb not null,
  taste_note text not null default '',
  note text,
  picked_index smallint,
  edition_id uuid references public.editorial_editions(id) on delete set null,
  reviewer_email text not null,
  last_error text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index editorial_pitches_created_idx on public.editorial_pitches (created_at desc);
create index editorial_pitches_edition_idx on public.editorial_pitches (edition_id);
revoke all on public.editorial_pitches from anon, authenticated;
grant select on public.editorial_pitches to authenticated;
grant all on public.editorial_pitches to service_role;
alter table public.editorial_pitches enable row level security;
create policy "Admins read edition ideas" on public.editorial_pitches for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));