create table public.editorial_editions (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'in_review',
  source text not null default 'manual',
  topic text not null,
  title text not null,
  edition jsonb not null,
  reviewer_email text,
  token_hash text,
  token_expires_at timestamptz,
  sent_for_approval_at timestamptz,
  decided_at timestamptz,
  owner_note text,
  scheduled_for date,
  blog_post_id uuid references public.blog_posts(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index editorial_editions_status_idx on public.editorial_editions (status, created_at desc);
create index editorial_editions_blog_post_idx on public.editorial_editions (blog_post_id);
create unique index editorial_editions_token_idx on public.editorial_editions (token_hash) where token_hash is not null;
create or replace function public.editorial_editions_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status not in ('in_review','pending_owner','approved','changes_requested','archived') then raise exception 'invalid editorial status'; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger editorial_editions_guard before insert or update on public.editorial_editions for each row execute function public.editorial_editions_guard();
alter table public.editorial_editions enable row level security;
revoke all on public.editorial_editions from anon, authenticated;
grant select, insert, update on public.editorial_editions to authenticated;
create policy "Admins read editions" on public.editorial_editions for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins add editions" on public.editorial_editions for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins update editions" on public.editorial_editions for update to authenticated using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));