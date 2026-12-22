-- The social page: blog posts, and songs people chose to post there.
-- A song post is a listed share link plus a short note. Everyone signed in can read the page.

create table public.posts (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Set for song posts. Deleting the link takes the post with it.
  share_id text unique references public.shares (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 5000),
  created_at timestamptz not null default now(),
  check (share_id is not null or (btrim(title) <> '' and btrim(body) <> ''))
);

create index posts_newest on public.posts (created_at desc);
create index posts_owner on public.posts (owner);

alter table public.posts enable row level security;

create policy "Owners read their posts" on public.posts for select to authenticated
  using (owner = (select auth.uid()));
create policy "Owners add posts" on public.posts for insert to authenticated
  with check (owner = (select auth.uid()) and (share_id is null or exists (
    select 1 from public.shares s where s.id = share_id and s.owner = (select auth.uid()))));
create policy "Owners delete their posts" on public.posts for delete to authenticated
  using (owner = (select auth.uid()));

-- `created_at` is left out so nobody can pin a post to the top with a future date.
grant select, insert (id, share_id, title, body), delete on public.posts to authenticated;

-- The whole page in one call. Shows only names, never emails or account ids.
create function public.list_social() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'songs', (
      select coalesce(jsonb_agg(private.share_info(x.share) || jsonb_build_object(
          'postId', x.post_id, 'note', x.note, 'postedAt', x.posted_at,
          'mine', (x.share).owner = (select auth.uid()), 'tags', x.tags) order by x.posted_at desc), '[]')
      from (
        select s as share, p.id as post_id, coalesce(p.body, '') as note, coalesce(p.created_at, s.created_at) as posted_at,
          coalesce((select pr.tags from public.projects pr where pr.owner = s.owner and pr.deleted_at is null and pr.id =
            case s.target_type when 'project' then s.target_id
              else (select t.project_id from public.tracks t where t.id = s.target_id and t.owner = s.owner) end), '{}') as tags
        from public.shares s left join public.posts p on p.share_id = s.id
        where s.active and s.listed and not s.has_password
        order by posted_at desc limit 60
      ) x
    ),
    'posts', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'id', b.id, 'title', b.title, 'body', b.body, 'createdAt', b.created_at, 'mine', b.owner = (select auth.uid()),
          'author', (select jsonb_build_object('name', u.name, 'handle', u.handle) from public.profiles u where u.id = b.owner)
        ) order by b.created_at desc), '[]')
      from (select * from public.posts where share_id is null order by created_at desc limit 40) b
    )
  );
$$;

revoke all on function public.list_social() from public, anon;
grant execute on function public.list_social() to authenticated;
