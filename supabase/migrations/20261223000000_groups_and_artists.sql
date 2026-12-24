-- Groups: private solar systems that friends fill with music together. Also artists tagged on songs.
-- Everything is new and additive: no table, policy or function from earlier files is changed, so both
-- versions of the app keep working. The tables live in the `private` schema, which the app cannot
-- reach. The only way in is the functions below, and each one checks who is asking.

create table private.groups (
  id text primary key default 'g_' || replace(gen_random_uuid()::text, '-', ''),
  name text not null check (char_length(name) between 1 and 40),
  creator uuid not null references auth.users (id) on delete cascade,
  -- The secret part of the invite link.
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
create index on private.groups (creator);

create table private.group_members (
  group_id text not null references private.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  color int not null default 0,
  joined_at timestamptz not null default now(),
  -- Set for someone who left but let their songs stay. They can no longer see the group.
  left_at timestamptz,
  primary key (group_id, user_id)
);
create index on private.group_members (user_id);

create table private.group_invites (
  group_id text not null references private.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index on private.group_invites (user_id);

create table private.group_songs (
  group_id text not null references private.groups (id) on delete cascade,
  track_id text not null references public.tracks (id) on delete cascade,
  added_by uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (group_id, track_id)
);
create index on private.group_songs (track_id);
create index on private.group_songs (added_by);

-- What a recording sounds like, for drawing its planet.
create table private.sound_prints (
  version_id text primary key references public.track_versions (id) on delete cascade,
  map text not null check (char_length(map) = 3840 and map ~ '^[0-9a-z]+$'),
  hits real not null check (hits between 0 and 10),
  bass real not null check (bass between 0 and 1)
);

create table private.song_artists (
  track_id text not null references public.tracks (id) on delete cascade,
  position int not null,
  name text not null check (char_length(name) between 1 and 60),
  -- Set when the artist is someone on orbit. Being tagged gives them no access to the song.
  person uuid references public.profiles (id) on delete set null,
  primary key (track_id, position)
);
create index on private.song_artists (person);

alter table private.groups enable row level security;
alter table private.group_members enable row level security;
alter table private.group_invites enable row level security;
alter table private.group_songs enable row level security;
alter table private.sound_prints enable row level security;
alter table private.song_artists enable row level security;

-- ---------- who is asking ----------

create function private.in_group(p_group text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.group_members m
    where m.group_id = p_group and m.user_id = (select auth.uid()) and m.left_at is null);
$$;

create function private.runs_group(p_group text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.groups g where g.id = p_group and g.creator = (select auth.uid()));
$$;

create function private.must_run_group(p_group text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.runs_group(p_group) then raise exception 'Only the person who made this group can do that.'; end if;
end $$;

-- ---------- artists ----------

create function private.artists_of(p_track text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('name', coalesce(p.name, a.name), 'handle', p.handle)) order by a.position), '[]')
  from private.song_artists a left join public.profiles p on p.id = a.person where a.track_id = p_track;
$$;

create function public.load_song_artists() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(t.id, private.artists_of(t.id)), '{}') from public.tracks t
  where t.owner = (select auth.uid()) and exists (select 1 from private.song_artists a where a.track_id = t.id);
$$;

-- Replaces the artists on one of your own songs. Each is {name} or, for someone on orbit, {handle}.
create function public.set_song_artists(p_track text, p_artists jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  item jsonb;
  someone public.profiles;
  shown text;
  n int := 0;
begin
  perform 1 from public.tracks where id = p_track and owner = auth.uid() for update;
  if not found then raise exception 'Track not found.'; end if;
  if jsonb_typeof(p_artists) is distinct from 'array' or jsonb_array_length(p_artists) > 12 then
    raise exception 'A song can have up to 12 artists.';
  end if;
  delete from private.song_artists where track_id = p_track;
  for item in select * from jsonb_array_elements(p_artists) loop
    someone := null;
    if coalesce(item ->> 'handle', '') <> '' then
      select * into someone from public.profiles where handle = lower(item ->> 'handle');
      if someone.id is null then raise exception 'Nobody on orbit uses @%.', left(item ->> 'handle', 24); end if;
    end if;
    shown := left(btrim(coalesce(someone.name, item ->> 'name', '')), 60);
    continue when shown = '' or (someone.id is not null and exists (
      select 1 from private.song_artists a where a.track_id = p_track and a.person = someone.id));
    n := n + 1;
    insert into private.song_artists (track_id, position, name, person) values (p_track, n, shown, someone.id);
  end loop;
  return private.artists_of(p_track);
end $$;

-- ---------- looking at groups ----------

create function public.list_groups() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id), mine as (
    select g.*, m.left_at,
      (select count(*) from private.group_songs s join public.tracks t on t.id = s.track_id
        where s.group_id = g.id and t.deleted_at is null and (m.left_at is null or s.added_by = m.user_id)) as songs
    from private.group_members m join private.groups g on g.id = m.group_id where m.user_id = (select id from me)
  )
  select jsonb_build_object(
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'mine', g.creator = (select id from me), 'songs', g.songs,
        'colors', (select jsonb_agg(m.color order by m.joined_at) from private.group_members m where m.group_id = g.id and m.left_at is null)
      ) order by g.created_at desc) from mine g where g.left_at is null), '[]'),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'from', p.name, 'handle', p.handle) order by i.created_at desc)
      from private.group_invites i join private.groups g on g.id = i.group_id join public.profiles p on p.id = g.creator
      where i.user_id = (select id from me)), '[]'),
    'left', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'songs', g.songs)) from mine g where g.left_at is not null and g.songs > 0), '[]'),
    'people', coalesce((select jsonb_agg(x.person order by x.name) from (
      select distinct p.name, jsonb_build_object('name', p.name, 'handle', p.handle) as person
      from mine g join private.group_members m on m.group_id = g.id and m.left_at is null join public.profiles p on p.id = m.user_id
      where g.left_at is null) x), '[]')
  );
$$;

-- Everything a member needs to draw and play the group. Notes, file names and older recordings are left out.
create function public.open_group(p_group text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', g.id, 'name', g.name, 'mine', g.creator = (select auth.uid()),
    'token', case when g.creator = (select auth.uid()) then g.token end,
    'members', (select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', p.name, 'handle', p.handle, 'color', m.color,
          'creator', m.user_id = g.creator, 'left', m.left_at is not null) order by m.joined_at, m.user_id)
      from private.group_members m join public.profiles p on p.id = m.user_id
      where m.group_id = g.id and (m.left_at is null or exists (select 1 from private.group_songs s where s.group_id = g.id and s.added_by = m.user_id))),
    'invited', case when g.creator = (select auth.uid()) then coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'handle', p.handle) order by i.created_at)
      from private.group_invites i join public.profiles p on p.id = i.user_id where i.group_id = g.id), '[]') end,
    'songs', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'memberId', s.added_by, 'addedAt', s.added_at,
          'art', t.artwork, 'url', t.audio_url, 'seconds', t.duration, 'peaks', t.peaks, 'versionId', t.current_version_id,
          'versions', (select count(*) from public.track_versions v where v.track_id = t.id),
          'artists', private.artists_of(t.id),
          'sound', (select jsonb_build_object('map', x.map, 'hits', x.hits, 'bass', x.bass) from private.sound_prints x where x.version_id = t.current_version_id)
        ) order by s.added_at, t.id)
      from private.group_songs s join public.tracks t on t.id = s.track_id where s.group_id = g.id and t.deleted_at is null), '[]')
  )
  from private.groups g where g.id = p_group and private.in_group(p_group);
$$;

-- Changes whenever the group does, so an open page can check cheaply for news.
create function public.group_stamp(p_group text) returns text
language sql stable security definer set search_path = '' as $$
  select md5(g.name || coalesce((select string_agg(m.user_id::text || coalesce(m.left_at::text, ''), ',' order by m.user_id) from private.group_members m where m.group_id = g.id), '')
    || coalesce((select string_agg(t.id || t.updated_at::text || (t.deleted_at is null)::text || (x.version_id is not null)::text || private.artists_of(t.id)::text, ',' order by t.id)
      from private.group_songs s join public.tracks t on t.id = s.track_id left join private.sound_prints x on x.version_id = t.current_version_id
      where s.group_id = g.id), ''))
  from private.groups g where g.id = p_group and private.in_group(p_group);
$$;

-- ---------- running a group ----------

create function private.join_group(p_group text, p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from private.groups where id = p_group for update;
  if exists (select 1 from private.group_members where group_id = p_group and user_id = p_user and left_at is null) then
    delete from private.group_invites where group_id = p_group and user_id = p_user;
    return;
  end if;
  if (select count(*) from private.group_members where group_id = p_group and left_at is null) >= 50 then
    raise exception 'This group is full.';
  end if;
  insert into private.group_members (group_id, user_id, color)
    values (p_group, p_user, (select min(n) from generate_series(0, 200) n
      where not exists (select 1 from private.group_members m where m.group_id = p_group and m.color = n)))
    on conflict (group_id, user_id) do update set left_at = null;
  delete from private.group_invites where group_id = p_group and user_id = p_user;
end $$;

create function public.create_group(p_name text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  made text;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'Give your group a name, up to 40 letters.'; end if;
  if (select count(*) from private.groups where creator = me) >= 50 then raise exception 'You can make up to 50 groups.'; end if;
  insert into private.groups (name, creator) values (btrim(p_name), me) returning id into made;
  perform private.join_group(made, me);
  return made;
end $$;

create function public.rename_group(p_group text, p_name text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.must_run_group(p_group);
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'Give your group a name, up to 40 letters.'; end if;
  update private.groups set name = btrim(p_name) where id = p_group;
end $$;

-- Ends the group. Everyone's songs stay in their own libraries.
create function public.delete_group(p_group text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.must_run_group(p_group);
  delete from private.groups where id = p_group;
end $$;

-- ---------- inviting and joining ----------

create function public.invite_to_group(p_group text, p_handle text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  someone uuid;
begin
  perform private.must_run_group(p_group);
  select id into someone from public.profiles where handle = lower(btrim(p_handle));
  if someone is null then raise exception 'Nobody on orbit uses @%.', left(btrim(p_handle), 24); end if;
  if exists (select 1 from private.group_members where group_id = p_group and user_id = someone and left_at is null) then
    raise exception 'They’re already in this group.';
  end if;
  if (select count(*) from private.group_invites where group_id = p_group) >= 50 then raise exception 'Too many open invites. Wait for some answers first.'; end if;
  insert into private.group_invites (group_id, user_id) values (p_group, someone) on conflict do nothing;
end $$;

create function public.answer_group_invite(p_group text, p_join boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.group_invites where group_id = p_group and user_id = auth.uid()) then
    raise exception 'This invite is no longer available.';
  end if;
  if p_join then perform private.join_group(p_group, auth.uid());
  else delete from private.group_invites where group_id = p_group and user_id = auth.uid(); end if;
end $$;

-- What an invite link leads to, for someone who has it.
create function public.peek_group_link(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'from', p.name, 'joined', private.in_group(g.id),
    'members', (select count(*) from private.group_members m where m.group_id = g.id and m.left_at is null))
  from private.groups g join public.profiles p on p.id = g.creator where g.token = p_token and (select auth.uid()) is not null;
$$;

create function public.join_group_link(p_token text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  found_group text;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  select id into found_group from private.groups where token = p_token;
  if found_group is null then raise exception 'This invite link no longer works. Ask for a new one.'; end if;
  perform private.join_group(found_group, auth.uid());
  return found_group;
end $$;

create function public.reset_group_link(p_group text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.must_run_group(p_group);
  update private.groups set token = replace(gen_random_uuid()::text, '-', '') where id = p_group;
end $$;

-- ---------- songs ----------

-- Adds your own songs. Nobody can add a song that belongs to someone else.
create function public.add_group_songs(p_group text, p_tracks text[]) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  added int;
begin
  if not private.in_group(p_group) then raise exception 'You’re not in this group.'; end if;
  perform 1 from private.groups where id = p_group for update;
  insert into private.group_songs (group_id, track_id, added_by)
    select p_group, t.id, t.owner from public.tracks t
    where t.id = any (p_tracks) and t.owner = auth.uid() and t.deleted_at is null
    on conflict do nothing;
  get diagnostics added = row_count;
  if (select count(*) from private.group_songs where group_id = p_group) > 500 then raise exception 'A group can hold up to 500 songs.'; end if;
  return added;
end $$;

-- The creator can remove any song. Everyone else can only remove their own.
create function public.remove_group_song(p_group text, p_track text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.in_group(p_group) then raise exception 'You’re not in this group.'; end if;
  delete from private.group_songs where group_id = p_group and track_id = p_track
    and (added_by = auth.uid() or private.runs_group(p_group));
  if not found then raise exception 'You can only remove your own songs.'; end if;
end $$;

-- Removing someone takes their songs out too, and stops the old invite link from letting them back in.
create function public.remove_group_member(p_group text, p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.must_run_group(p_group);
  if p_user = auth.uid() then raise exception 'You made this group. You can delete it instead.'; end if;
  delete from private.group_songs where group_id = p_group and added_by = p_user;
  delete from private.group_invites where group_id = p_group and user_id = p_user;
  delete from private.group_members where group_id = p_group and user_id = p_user;
  if found then perform public.reset_group_link(p_group); end if;
end $$;

-- Leaving, with your songs or without. Also takes back songs you left behind earlier.
create function public.leave_group(p_group text, p_take_songs boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if private.runs_group(p_group) then raise exception 'You made this group. You can delete it instead.'; end if;
  if p_take_songs then delete from private.group_songs where group_id = p_group and added_by = auth.uid(); end if;
  if exists (select 1 from private.group_songs where group_id = p_group and added_by = auth.uid()) then
    update private.group_members set left_at = coalesce(left_at, now()) where group_id = p_group and user_id = auth.uid();
  else
    delete from private.group_members where group_id = p_group and user_id = auth.uid();
  end if;
end $$;

-- Saves what a recording sounds like. The owner may, and so may anyone who can hear it in a group,
-- but only the owner can replace one that is already there.
create function public.save_sound_print(p_version text, p_map text, p_hits real, p_bass real) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  own boolean := exists (select 1 from public.track_versions where id = p_version and owner = auth.uid());
begin
  if not own and not exists (
    select 1 from public.tracks t join private.group_songs s on s.track_id = t.id
    where t.current_version_id = p_version and t.deleted_at is null and private.in_group(s.group_id)
      and exists (select 1 from public.track_versions v where v.id = p_version and v.track_id = t.id)
  ) then raise exception 'Track not found.'; end if;
  insert into private.sound_prints (version_id, map, hits, bass) values (p_version, p_map, p_hits, p_bass)
    on conflict (version_id) do update set map = excluded.map, hits = excluded.hits, bass = excluded.bass where own;
end $$;

-- ---------- files ----------

-- A member may read the current recording and cover of a song in their group, and nothing else its owner has.
create function private.group_allows_object(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.group_members m
      join private.group_songs s on s.group_id = m.group_id
      join public.tracks t on t.id = s.track_id
    where m.user_id = (select auth.uid()) and m.left_at is null and t.deleted_at is null
      -- The file has to sit in the song owner's own folder, so a song cannot point at someone else's file.
      and t.owner::text = split_part(object_name, '/', 1)
      and '/api/file/' || object_name in (t.audio_url, t.artwork)
  );
$$;

create policy "read group music" on storage.objects for select to authenticated
  using (bucket_id = 'music' and private.group_allows_object(name));

-- ---------- who may call what ----------

revoke execute on function private.in_group(text), private.runs_group(text), private.must_run_group(text), private.artists_of(text),
  private.join_group(text, uuid), private.group_allows_object(text) from public, anon, authenticated;
grant execute on function private.group_allows_object(text) to authenticated;
revoke execute on function public.load_song_artists(), public.set_song_artists(text, jsonb), public.list_groups(),
  public.open_group(text), public.group_stamp(text), public.create_group(text), public.rename_group(text, text), public.delete_group(text),
  public.invite_to_group(text, text), public.answer_group_invite(text, boolean), public.peek_group_link(text), public.join_group_link(text),
  public.reset_group_link(text), public.add_group_songs(text, text[]), public.remove_group_song(text, text), public.remove_group_member(text, uuid),
  public.leave_group(text, boolean), public.save_sound_print(text, text, real, real) from public, anon, authenticated;
grant execute on function public.load_song_artists(), public.set_song_artists(text, jsonb), public.list_groups(),
  public.open_group(text), public.group_stamp(text), public.create_group(text), public.rename_group(text, text), public.delete_group(text),
  public.invite_to_group(text, text), public.answer_group_invite(text, boolean), public.peek_group_link(text), public.join_group_link(text),
  public.reset_group_link(text), public.add_group_songs(text, text[]), public.remove_group_song(text, text), public.remove_group_member(text, uuid),
  public.leave_group(text, boolean), public.save_sound_print(text, text, real, real) to authenticated;
