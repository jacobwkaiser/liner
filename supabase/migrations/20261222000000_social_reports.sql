-- Reporting on the social page. A reported post disappears for whoever reported it, and for
-- everyone except its author once three different people have reported it.
-- To review reports, open the `reports` table in the `private` schema in Supabase.

create table private.reports (
  id bigint generated always as identity primary key,
  share_id text references public.shares (id) on delete cascade,
  post_id text references public.posts (id) on delete cascade,
  reporter uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(share_id, post_id) = 1),
  unique (share_id, reporter),
  unique (post_id, reporter)
);
create index on private.reports (reporter);
alter table private.reports enable row level security;

create function private.is_reported(p_share text, p_post text, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner is distinct from (select auth.uid()) and coalesce(
    count(*) >= 3 or bool_or(r.reporter = (select auth.uid())), false)
  from private.reports r where r.share_id = p_share or r.post_id = p_post;
$$;

-- Reports a posted song (by its link) or a blog post (by its id). Your own posts cannot be reported.
create function public.report_social(p_token text default null, p_post text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_token is not null then
    insert into private.reports (share_id, reporter)
      select s.id, me from public.shares s where s.token = p_token and s.listed and s.owner <> me
      on conflict do nothing;
  else
    insert into private.reports (post_id, reporter)
      select p.id, me from public.posts p where p.id = p_post and p.share_id is null and p.owner <> me
      on conflict do nothing;
  end if;
end $$;

create or replace function public.list_social() returns jsonb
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
        where s.active and s.listed and not s.has_password and not private.is_reported(s.id, null, s.owner)
        order by posted_at desc limit 60
      ) x
    ),
    'posts', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'id', b.id, 'title', b.title, 'body', b.body, 'createdAt', b.created_at, 'mine', b.owner = (select auth.uid()),
          'author', (select jsonb_build_object('name', u.name, 'handle', u.handle) from public.profiles u where u.id = b.owner)
        ) order by b.created_at desc), '[]')
      from (select * from public.posts p where share_id is null and not private.is_reported(null, p.id, p.owner) order by created_at desc limit 40) b
    )
  );
$$;

create or replace function public.list_discover() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.share_info(s) order by s.created_at desc), '[]')
  from (select * from public.shares x where active and listed and not has_password
    and not private.is_reported(x.id, null, x.owner) order by created_at desc limit 60) s;
$$;

revoke all on function private.is_reported(text, text, uuid), public.report_social(text, text) from public, anon, authenticated;
grant execute on function public.report_social(text, text) to authenticated;
