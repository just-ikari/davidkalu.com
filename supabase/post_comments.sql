-- David Kalu website comments
-- Paste this into Supabase Dashboard > SQL Editor and run it.

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_slug text not null check (post_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  author_name text not null check (char_length(btrim(author_name)) between 1 and 32),
  country text not null check (char_length(btrim(country)) between 2 and 64),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists post_comments_by_post
  on public.post_comments (post_slug, created_at);

alter table public.post_comments enable row level security;

-- Remove any previous permissions and review-only policies for the public role.
revoke all on public.post_comments from anon, authenticated;
grant select (id, post_slug, author_name, country, body, created_at)
  on public.post_comments to anon;
grant insert (post_slug, author_name, country, body)
  on public.post_comments to anon;

drop policy if exists "Visitors read approved comments" on public.post_comments;
drop policy if exists "Visitors submit comments for review" on public.post_comments;
drop policy if exists "Anyone can read comments" on public.post_comments;
drop policy if exists "Anyone can post comments" on public.post_comments;

create policy "Anyone can read comments"
  on public.post_comments
  for select
  to anon
  using (true);

create policy "Anyone can post comments"
  on public.post_comments
  for insert
  to anon
  with check (true);
