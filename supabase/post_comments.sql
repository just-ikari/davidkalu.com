-- David Kalu website comments
-- Run this once in Supabase Dashboard > SQL Editor.

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_slug text not null check (post_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  author_name text not null check (char_length(btrim(author_name)) between 1 and 32),
  country text not null check (char_length(btrim(country)) between 2 and 64),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists post_comments_approved_by_post
  on public.post_comments (post_slug, approved, created_at);

alter table public.post_comments enable row level security;

grant select, insert on public.post_comments to anon;

drop policy if exists "Visitors read approved comments" on public.post_comments;
create policy "Visitors read approved comments"
  on public.post_comments
  for select
  to anon
  using (approved = true);

drop policy if exists "Visitors submit comments for review" on public.post_comments;
create policy "Visitors submit comments for review"
  on public.post_comments
  for insert
  to anon
  with check (approved = false);
