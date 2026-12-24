-- The orbit: one public solar system for the whole app. Anyone can look and listen, with or without an
-- account. Anyone with an account can add their own songs and take them out again.
-- Everything is new and additive: no table, policy or function from earlier files is changed. The tables
-- live in the `private` schema, which the app cannot reach. The only way in is the functions below.
--
-- After applying this, choose who can take songs down (use the account's id from Authentication, Users):
--   insert into private.orbit_admins (user_id) values ('<account id>');

-- Everyone who has added a song. The number picks their color and never changes.
create table private.orbit_people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  color int generated always as identity (start with 0 minvalue 0),
  -- Set when an admin has stopped them from adding. Their songs are hidden meanwhile.
  blocked_at timestamptz
);

create table private.orbit_songs (
  track_id text primary key references public.tracks (id) on delete cascade,
  added_by uuid not null references private.orbit_people (user_id) on delete cascade,
  added_at timestamptz not null default now(),
  -- Whether the owner lets people download it.
  download boolean not null default false,
  -- A tiny copy of the cover, so a full sky does not have to fetch hundreds of large pictures.
  thumb text check (char_length(thumb) <= 8000 and thumb ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),
  -- The cover the tiny copy was made from.
  thumb_of text,
  -- Set when an admin takes the song down. The row stays, so it cannot simply be added again.
  removed_at timestamptz
);
create index on private.orbit_songs (added_by);
create index on private.orbit_songs (added_at);

-- Plays from the last week. Older ones are cleared out as new ones arrive.
create table private.orbit_plays (
  id bigint generated always as identity primary key,
  track_id text not null references private.orbit_songs (track_id) on delete cascade,
  listener text not null,
  played_at timestamptz not null default now()
);
create index on private.orbit_plays (track_id, played_at);
create index on private.orbit_plays (listener, played_at);
create index on private.orbit_plays (played_at);

create table private.orbit_reports (
  track_id text not null references private.orbit_songs (track_id) on delete cascade,
  reporter text not null,
  reason text not null check (reason in ('mine', 'spam', 'other')),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (track_id, reporter)
);
create index on private.orbit_reports (reporter, created_at);

create table private.orbit_admins (user_id uuid primary key references auth.users (id) on delete cascade);

-- Mixed into network addresses before they are stored, so the stored value cannot be turned back into one.
create table private.orbit_salt (only_one boolean primary key default true check (only_one), salt text not null);
insert into private.orbit_salt (salt) values (gen_random_uuid()::text || gen_random_uuid()::text);

alter table private.orbit_people enable row level security;
alter table private.orbit_songs enable row level security;
alter table private.orbit_plays enable row level security;
alter table private.orbit_reports enable row level security;
alter table private.orbit_admins enable row level security;
alter table private.orbit_salt enable row level security;

-- ---------- who is asking ----------

create function private.runs_orbit() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.orbit_admins where user_id = (select auth.uid()));
$$;

create function private.must_run_orbit() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.runs_orbit() then raise exception 'Only the person running orbit can do that.'; end if;
end $$;

-- One name per listener: their account or, without one, a scrambled form of their network address.
create function private.orbit_listener() returns text
language sql stable security definer set search_path = '' as $$
  with h as (select nullif(current_setting('request.headers', true), '')::jsonb as headers)
  select coalesce((select auth.uid())::text, 'guest_' || md5((select salt from private.orbit_salt) ||
    coalesce(h.headers ->> 'cf-connecting-ip', btrim(split_part(h.headers ->> 'x-forwarded-for', ',', 1)), 'unknown')))
  from h;
$$;

-- ---------- what is in the orbit ----------

-- Songs everyone can see: not in the trash, not taken down, and not from someone who is blocked.
create function private.orbit_live() returns setof private.orbit_songs
language sql stable security definer set search_path = '' as $$
  select s.* from private.orbit_songs s
    join private.orbit_people p on p.user_id = s.added_by
    join public.tracks t on t.id = s.track_id and t.owner = s.added_by
  where s.removed_at is null and p.blocked_at is null and t.deleted_at is null;
$$;

create function private.orbit_week() returns table (track_id text, plays bigint)
language sql stable security definer set search_path = '' as $$
  select track_id, count(*) from private.orbit_plays where played_at > now() - interval '7 days' group by track_id;
$$;

-- One song as listeners get it. Notes, file names and older recordings are left out, even how many there are.
create function private.orbit_song(s private.orbit_songs, p_plays bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'title', t.title, 'memberId', s.added_by, 'addedAt', s.added_at,
    'art', t.artwork, 'thumb', case when s.thumb_of = t.artwork then s.thumb end, 'url', t.audio_url,
    'seconds', t.duration, 'peaks', t.peaks, 'versionId', t.current_version_id,
    'versions', 1,
    'artists', private.artists_of(t.id), 'plays', coalesce(p_plays, 0), 'download', s.download)
  from public.tracks t where t.id = s.track_id;
$$;

create function private.orbit_faces(p_songs jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'name', u.name, 'handle', u.handle, 'color', p.color) order by p.color), '[]')
  from private.orbit_people p join public.profiles u on u.id = p.user_id
  where p.user_id in (select (x ->> 'memberId')::uuid from jsonb_array_elements(p_songs) x);
$$;

-- Changes whenever a song joins, leaves or is edited.
create function private.orbit_stamp() returns text
language sql stable security definer set search_path = '' as $$
  select md5(coalesce(string_agg(s.track_id || t.updated_at::text || s.download::text, ',' order by s.track_id), ''))
  from private.orbit_live() s join public.tracks t on t.id = s.track_id;
$$;

-- What to draw: the hottest songs, the newest ones, and your own. The rest are found by searching.
-- The tiny covers are most of its size, so a page that already has them asks for the rest only.
create function public.open_orbit(p_thumbs boolean default true) returns jsonb
language sql stable security definer set search_path = '' as $$
  with ranked as (
    select s as song, coalesce(w.plays, 0) as plays, s.added_by, s.added_at,
      row_number() over (order by coalesce(w.plays, 0) desc, s.added_at desc) as hot,
      row_number() over (order by s.added_at desc) as fresh,
      row_number() over (partition by s.added_by order by s.added_at desc) as own
    from private.orbit_live() s left join private.orbit_week() w on w.track_id = s.track_id
  ), songs as (
    select coalesce(jsonb_agg(private.orbit_song(song, plays) - case when p_thumbs then '' else 'thumb' end order by added_at), '[]') as list from ranked
    where (plays > 0 and hot <= 150) or fresh <= 250 or (added_by = (select auth.uid()) and own <= 100)
  )
  select jsonb_build_object('songs', songs.list, 'people', private.orbit_faces(songs.list),
    'total', (select count(*) from ranked), 'stamp', private.orbit_stamp(), 'admin', private.runs_orbit(),
    'reports', case when private.runs_orbit() then (select count(distinct r.track_id) from private.orbit_reports r join private.orbit_live() s on s.track_id = r.track_id) else 0 end)
  from songs;
$$;

-- A cheap check for an open page: has the song list changed, and which songs are hot now?
create function public.orbit_news() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('stamp', private.orbit_stamp(), 'plays', coalesce((select jsonb_object_agg(x.track_id, x.plays) from (
    select w.* from private.orbit_week() w join private.orbit_live() s on s.track_id = w.track_id order by w.plays desc limit 400) x), '{}'));
$$;

-- Looks through every song by title, artist, or the person who added it.
create function public.search_orbit(p_words text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with q as (select lower(btrim(left(coalesce(p_words, ''), 80))) as words), found as (
    select s as song, coalesce(w.plays, 0) as plays, s.added_at
    from q, private.orbit_live() s
      join public.tracks t on t.id = s.track_id
      join public.profiles u on u.id = s.added_by
      left join private.orbit_week() w on w.track_id = s.track_id
    where q.words <> '' and (strpos(lower(t.title), q.words) > 0 or strpos(lower(u.name), q.words) > 0 or strpos('@' || u.handle, q.words) > 0
      or exists (select 1 from private.song_artists a left join public.profiles p on p.id = a.person
        where a.track_id = t.id and strpos(lower(coalesce(p.name, a.name)), q.words) > 0))
    order by plays desc, s.added_at desc limit 30
  ), songs as (select coalesce(jsonb_agg(private.orbit_song(song, plays) order by plays desc, added_at desc), '[]') as list from found)
  select jsonb_build_object('songs', songs.list, 'people', private.orbit_faces(songs.list)) from songs;
$$;

-- ---------- your own songs ----------

-- Adds your own songs. Each is {id, thumb}. Nobody can add a song that belongs to someone else.
create function public.add_orbit_songs(p_songs jsonb, p_download boolean) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  added int;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if jsonb_typeof(p_songs) is distinct from 'array' or jsonb_array_length(p_songs) > 500 then raise exception 'Add up to 500 songs at a time.'; end if;
  insert into private.orbit_people (user_id) select me where not exists (select 1 from private.orbit_people where user_id = me) on conflict do nothing;
  if exists (select 1 from private.orbit_people where user_id = me and blocked_at is not null) then raise exception 'You can’t add songs to the orbit.'; end if;
  if exists (select 1 from private.orbit_songs s join jsonb_array_elements(p_songs) x on x ->> 'id' = s.track_id where s.added_by = me and s.removed_at is not null) then
    raise exception 'One of these songs was taken down, so it can’t be added again.';
  end if;
  insert into private.orbit_songs (track_id, added_by, download, thumb, thumb_of)
    select distinct on (t.id) t.id, me, coalesce(p_download, false),
      case when char_length(x ->> 'thumb') <= 8000 and x ->> 'thumb' ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' then x ->> 'thumb' end, t.artwork
    from jsonb_array_elements(p_songs) x join public.tracks t on t.id = x ->> 'id'
    where t.owner = me and t.deleted_at is null
    on conflict do nothing;
  get diagnostics added = row_count;
  return added;
end $$;

create function public.set_orbit_download(p_track text, p_download boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update private.orbit_songs set download = coalesce(p_download, false) where track_id = p_track and added_by = auth.uid();
  if not found then raise exception 'You can only change your own songs.'; end if;
end $$;

-- Takes out your own song. An admin can take down anyone's, and then it stays down.
create function public.remove_orbit_song(p_track text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from private.orbit_songs where track_id = p_track and added_by = auth.uid() and removed_at is null;
  if found then return; end if;
  if not private.runs_orbit() then raise exception 'You can only remove your own songs.'; end if;
  update private.orbit_songs set removed_at = now() where track_id = p_track and removed_at is null;
end $$;

-- ---------- plays and reports ----------

-- Counts a play. Repeat plays count too, but not your own, and not faster than anyone could really listen.
create function public.record_orbit_play(p_track text) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  who text := private.orbit_listener();
  song private.orbit_songs;
  long real;
begin
  select * into song from private.orbit_live() s where s.track_id = p_track;
  if song.track_id is null then return 0; end if;
  if song.added_by is distinct from auth.uid() then
    perform pg_advisory_xact_lock(hashtext(who));
    select t.duration into long from public.tracks t where t.id = p_track;
    if not exists (select 1 from private.orbit_plays p where p.listener = who and p.played_at > now() - interval '10 seconds')
      and not exists (select 1 from private.orbit_plays p where p.listener = who and p.track_id = p_track
        and p.played_at > now() - make_interval(secs => greatest(20, least(600, coalesce(long, 0) * 0.6)))) then
      delete from private.orbit_plays where played_at < now() - interval '8 days';
      insert into private.orbit_plays (track_id, listener) values (p_track, who);
    end if;
  end if;
  return (select count(*) from private.orbit_plays where track_id = p_track and played_at > now() - interval '7 days');
end $$;

create function public.report_orbit_song(p_track text, p_reason text, p_note text default '') returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  who text := private.orbit_listener();
begin
  if not exists (select 1 from private.orbit_live() s where s.track_id = p_track) then raise exception 'That song isn’t in the orbit any more.'; end if;
  if coalesce(p_reason, '') not in ('mine', 'spam', 'other') then raise exception 'Choose a reason.'; end if;
  if (select count(*) from private.orbit_reports where reporter = who and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That’s a lot of reports. Try again tomorrow.';
  end if;
  insert into private.orbit_reports (track_id, reporter, reason, note) values (p_track, who, p_reason, left(btrim(coalesce(p_note, '')), 300))
    on conflict (track_id, reporter) do update set reason = excluded.reason, note = excluded.note, created_at = now();
end $$;

-- ---------- for the person running orbit ----------

create function public.list_orbit_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.must_run_orbit();
  return jsonb_build_object(
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'art', t.artwork, 'personId', u.id, 'name', u.name, 'handle', u.handle, 'why', r.why) order by r.latest desc)
      from (select track_id, max(created_at) as latest, jsonb_agg(jsonb_build_object('reason', reason, 'note', note, 'at', created_at) order by created_at desc) as why
        from private.orbit_reports group by track_id) r
      join private.orbit_live() s on s.track_id = r.track_id join public.tracks t on t.id = s.track_id join public.profiles u on u.id = s.added_by), '[]'),
    'removed', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'name', u.name, 'handle', u.handle) order by s.removed_at desc)
      from private.orbit_songs s join public.tracks t on t.id = s.track_id join public.profiles u on u.id = s.added_by where s.removed_at is not null), '[]'),
    'blocked', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'handle', u.handle) order by p.blocked_at desc)
      from private.orbit_people p join public.profiles u on u.id = p.user_id where p.blocked_at is not null), '[]'));
end $$;

-- The song is fine: forget what was reported about it.
create function public.clear_orbit_reports(p_track text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.must_run_orbit();
  delete from private.orbit_reports where track_id = p_track;
end $$;

create function public.restore_orbit_song(p_track text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.must_run_orbit();
  update private.orbit_songs set removed_at = null where track_id = p_track;
  delete from private.orbit_reports where track_id = p_track;
end $$;

create function public.block_orbit_person(p_user uuid, p_block boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.must_run_orbit();
  if p_user = auth.uid() then raise exception 'You can’t block yourself.'; end if;
  update private.orbit_people set blocked_at = case when p_block then coalesce(blocked_at, now()) end where user_id = p_user;
end $$;

-- ---------- files ----------

-- Anyone may read the current recording and cover of a song in the orbit, and nothing else its owner has.
create function private.orbit_allows_object(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tracks t
      join private.orbit_songs s on s.track_id = t.id and s.added_by = t.owner
      join private.orbit_people p on p.user_id = s.added_by
    where s.removed_at is null and p.blocked_at is null and t.deleted_at is null
      -- The file has to sit in the song owner's own folder, so a song cannot point at someone else's file.
      and t.owner::text = split_part(object_name, '/', 1)
      and '/api/file/' || object_name in (t.audio_url, t.artwork)
  );
$$;

create policy "read orbit music" on storage.objects for select to anon, authenticated
  using (bucket_id = 'music' and private.orbit_allows_object(name));

-- ---------- who may call what ----------

revoke execute on function private.runs_orbit(), private.must_run_orbit(), private.orbit_listener(), private.orbit_live(), private.orbit_week(),
  private.orbit_song(private.orbit_songs, bigint), private.orbit_faces(jsonb), private.orbit_stamp(), private.orbit_allows_object(text) from public, anon, authenticated;
grant execute on function private.orbit_allows_object(text) to anon, authenticated;

revoke execute on function public.open_orbit(boolean), public.orbit_news(), public.search_orbit(text), public.add_orbit_songs(jsonb, boolean),
  public.set_orbit_download(text, boolean), public.remove_orbit_song(text), public.record_orbit_play(text), public.report_orbit_song(text, text, text),
  public.list_orbit_reports(), public.clear_orbit_reports(text), public.restore_orbit_song(text), public.block_orbit_person(uuid, boolean) from public, anon, authenticated;
grant execute on function public.open_orbit(boolean), public.orbit_news(), public.search_orbit(text), public.record_orbit_play(text),
  public.report_orbit_song(text, text, text) to anon, authenticated;
grant execute on function public.add_orbit_songs(jsonb, boolean), public.set_orbit_download(text, boolean), public.remove_orbit_song(text),
  public.list_orbit_reports(), public.clear_orbit_reports(text), public.restore_orbit_song(text), public.block_orbit_person(uuid, boolean) to authenticated;
