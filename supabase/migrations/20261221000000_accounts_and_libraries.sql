-- orbit: accounts, private libraries, share links and private music storage.
-- Every table is locked to its owner. Listeners only reach shared music through the
-- functions below, which check the share link first.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;
create extension if not exists pgcrypto with schema extensions;

alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema private revoke execute on functions from public;

-- ---------- tables ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9._-]{2,24}$'),
  name text not null check (char_length(name) between 1 and 60),
  studio_name text not null default '',
  avatar text check (avatar is null or (avatar like 'data:image/%' and char_length(avatar) <= 400000)),
  flair text,
  fx text,
  look jsonb check (look is null or pg_column_size(look) <= 65536),
  themes jsonb check (themes is null or pg_column_size(themes) <= 524288),
  onboarded_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.folders (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (owner, id)
);

create table public.projects (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  artwork text not null default '',
  folder_id text,
  track_ids text[] not null default '{}',
  discs int not null default 1,
  tags text[] not null default '{}',
  credits text not null default '',
  flair text,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (owner, id),
  foreign key (owner, folder_id) references public.folders (owner, id) on delete set null (folder_id)
);

create table public.tracks (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  artist text not null default '',
  project_id text,
  folder_id text,
  disc_number int not null default 1,
  artwork text not null default '',
  audio_url text not null,
  original_file_name text,
  duration double precision not null default 0,
  size bigint not null default 0,
  mime text not null default '',
  peaks jsonb not null default '[]',
  version int not null default 1,
  current_version_id text not null,
  notes text not null default '',
  rating int not null default 0 check (rating between 0 and 5),
  flair text,
  pinned boolean not null default false,
  bpm int,
  musical_key text not null default '',
  -- Listener numbers. Only the share functions may change these.
  plays int not null default 0,
  listeners int not null default 0,
  ratings_sum int not null default 0,
  ratings_count int not null default 0,
  ratings_five int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (owner, id),
  foreign key (owner, project_id) references public.projects (owner, id) on delete set null (project_id),
  foreign key (owner, folder_id) references public.folders (owner, id) on delete set null (folder_id)
);

create table public.track_versions (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  track_id text not null,
  number int not null,
  audio_url text not null,
  duration double precision not null default 0,
  size bigint not null default 0,
  peaks jsonb not null default '[]',
  note text,
  original_file_name text,
  created_at timestamptz not null default now(),
  foreign key (owner, track_id) references public.tracks (owner, id) on delete cascade
);

create table public.shares (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token text not null unique check (char_length(token) >= 8),
  target_type text not null check (target_type in ('project', 'track')),
  target_id text not null,
  allow_download boolean not null default true,
  listed boolean not null default false,
  active boolean not null default true,
  -- Only the functions below may change these.
  has_password boolean not null default false,
  plays int not null default 0,
  listeners int not null default 0,
  created_at timestamptz not null default now()
);

create table public.activity (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('listen', 'upload', 'version', 'share', 'note')),
  text text not null,
  detail text,
  track_id text,
  project_id text,
  actor text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.star_ledgers (
  owner uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  unlocked text[] not null default '{}',
  gifts jsonb not null default '[]'
);

create index on public.projects (owner, folder_id);
create index on public.tracks (owner, project_id);
create index on public.tracks (owner, folder_id);
create index on public.track_versions (owner, track_id);
create index on public.shares (owner);
create index on public.activity (owner, created_at desc);

-- Never reachable from the app, only from the functions below.
create table private.share_secrets (
  share_id text primary key references public.shares (id) on delete cascade,
  password_hash text not null,
  failed int not null default 0,
  failed_since timestamptz not null default now()
);
create table private.share_grants (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.shares (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '12 hours'
);
create index on private.share_grants (share_id);
create table private.share_listens (
  share_id text not null references public.shares (id) on delete cascade,
  track_id text not null references public.tracks (id) on delete cascade,
  listener uuid not null,
  last_play timestamptz not null default now(),
  primary key (track_id, listener, share_id)
);
create index on private.share_listens (share_id, listener);
create table private.share_ratings (
  track_id text not null references public.tracks (id) on delete cascade,
  listener uuid not null,
  stars int not null check (stars between 1 and 5),
  primary key (track_id, listener)
);

-- ---------- owner-only access ----------

alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.projects enable row level security;
alter table public.tracks enable row level security;
alter table public.track_versions enable row level security;
alter table public.shares enable row level security;
alter table public.activity enable row level security;
alter table public.star_ledgers enable row level security;
alter table private.share_secrets enable row level security;
alter table private.share_grants enable row level security;
alter table private.share_listens enable row level security;
alter table private.share_ratings enable row level security;

create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own folders" on public.folders for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own projects" on public.projects for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own tracks" on public.tracks for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own versions" on public.track_versions for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own shares" on public.shares for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own activity" on public.activity for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own stars" on public.star_ledgers for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

revoke all on public.profiles, public.folders, public.projects, public.tracks, public.track_versions,
  public.shares, public.activity, public.star_ledgers from anon, authenticated;
grant select on public.profiles, public.folders, public.projects, public.tracks, public.track_versions,
  public.shares, public.activity, public.star_ledgers to authenticated;
grant delete on public.folders, public.projects, public.tracks, public.track_versions,
  public.shares, public.activity to authenticated;
grant update (handle, name, studio_name, avatar, flair, fx, look, themes, onboarded_at) on public.profiles to authenticated;
grant insert (id, name, created_at), update (name) on public.folders to authenticated;
grant insert (id, title, description, artwork, folder_id, track_ids, discs, tags, credits, flair, pinned, created_at, updated_at, deleted_at),
  update (title, description, artwork, folder_id, track_ids, discs, tags, credits, flair, pinned, updated_at, deleted_at)
  on public.projects to authenticated;
grant insert (id, title, artist, project_id, folder_id, disc_number, artwork, audio_url, original_file_name, duration, size, mime, peaks,
    version, current_version_id, notes, rating, flair, pinned, bpm, musical_key, created_at, updated_at, deleted_at),
  update (title, artist, project_id, folder_id, disc_number, artwork, audio_url, original_file_name, duration, size, mime, peaks,
    version, current_version_id, notes, rating, flair, pinned, bpm, musical_key, updated_at, deleted_at)
  on public.tracks to authenticated;
grant insert (id, track_id, number, audio_url, duration, size, peaks, note, original_file_name, created_at)
  on public.track_versions to authenticated;
grant insert (id, token, target_type, target_id, allow_download, listed, active, created_at),
  update (allow_download, listed, active) on public.shares to authenticated;
grant insert (id, kind, text, detail, track_id, project_id, actor, read, created_at), update (read) on public.activity to authenticated;
grant insert (unlocked, gifts), update (unlocked, gifts) on public.star_ledgers to authenticated;

-- ---------- accounts ----------

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(coalesce(new.raw_user_meta_data ->> 'handle', ''));
  shown text := left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), 'New artist'), 60);
  base text;
  tries int := 0;
begin
  if wanted !~ '^[a-z0-9._-]{2,24}$' then
    wanted := 'user' || left(replace(new.id::text, '-', ''), 8);
  end if;
  base := left(wanted, 18);
  loop
    begin
      insert into public.profiles (id, handle, name, studio_name) values (new.id, wanted, shown, shown || '''s studio');
      return new;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise; end if;
      wanted := base || left(md5(random()::text), 5);
    end;
  end loop;
end $$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function public.handle_available(p_handle text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(p_handle) ~ '^[a-z0-9._-]{2,24}$'
    and not exists (select 1 from public.profiles where handle = lower(p_handle));
$$;

-- ---------- library load and save (run as the signed-in person) ----------

create function public.load_library() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.id = (select auth.uid())),
    'folders', coalesce((select jsonb_agg(to_jsonb(f) order by f.created_at, f.id) from public.folders f), '[]'),
    'projects', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc, p.id) from public.projects p), '[]'),
    'tracks', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id) from public.tracks t), '[]'),
    'versions', coalesce((select jsonb_agg(to_jsonb(v) order by v.number) from public.track_versions v), '[]'),
    'shares', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc, s.id) from public.shares s), '[]'),
    'activity', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc, a.id)
      from (select * from public.activity order by created_at desc, id limit 80) a), '[]'),
    'stars', (select to_jsonb(l) from public.star_ledgers l)
  );
$$;

create function public.set_share_password(p_share text, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.shares where id = p_share and owner = auth.uid()) then
    raise exception 'Share link not found.';
  end if;
  delete from private.share_grants where share_id = p_share;
  delete from private.share_secrets where share_id = p_share;
  if coalesce(p_password, '') <> '' then
    insert into private.share_secrets (share_id, password_hash)
      values (p_share, extensions.crypt(p_password, extensions.gen_salt('bf', 10)));
  end if;
  update public.shares set has_password = coalesce(p_password, '') <> '' where id = p_share;
end $$;

-- Saves only what changed, all together or not at all.
create function public.save_library(changes jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  item jsonb;
begin
  insert into public.folders (id, name, created_at)
    select r.id, r.name, r.created_at from jsonb_populate_recordset(null::public.folders, coalesce(changes -> 'folders', '[]')) r
    on conflict (id) do update set name = excluded.name;

  insert into public.projects (id, title, description, artwork, folder_id, track_ids, discs, tags, credits, flair, pinned, created_at, updated_at, deleted_at)
    select r.id, r.title, r.description, r.artwork, r.folder_id, r.track_ids, r.discs, r.tags, r.credits, r.flair, r.pinned, r.created_at, r.updated_at, r.deleted_at
    from jsonb_populate_recordset(null::public.projects, coalesce(changes -> 'projects', '[]')) r
    on conflict (id) do update set title = excluded.title, description = excluded.description, artwork = excluded.artwork,
      folder_id = excluded.folder_id, track_ids = excluded.track_ids, discs = excluded.discs, tags = excluded.tags,
      credits = excluded.credits, flair = excluded.flair, pinned = excluded.pinned, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at;

  insert into public.tracks (id, title, artist, project_id, folder_id, disc_number, artwork, audio_url, original_file_name, duration, size, mime, peaks,
      version, current_version_id, notes, rating, flair, pinned, bpm, musical_key, created_at, updated_at, deleted_at)
    select r.id, r.title, r.artist, r.project_id, r.folder_id, r.disc_number, r.artwork, r.audio_url, r.original_file_name, r.duration, r.size, r.mime, r.peaks,
      r.version, r.current_version_id, r.notes, r.rating, r.flair, r.pinned, r.bpm, r.musical_key, r.created_at, r.updated_at, r.deleted_at
    from jsonb_populate_recordset(null::public.tracks, coalesce(changes -> 'tracks', '[]')) r
    on conflict (id) do update set title = excluded.title, artist = excluded.artist, project_id = excluded.project_id, folder_id = excluded.folder_id,
      disc_number = excluded.disc_number, artwork = excluded.artwork, audio_url = excluded.audio_url, original_file_name = excluded.original_file_name,
      duration = excluded.duration, size = excluded.size, mime = excluded.mime, peaks = excluded.peaks, version = excluded.version,
      current_version_id = excluded.current_version_id, notes = excluded.notes, rating = excluded.rating, flair = excluded.flair,
      pinned = excluded.pinned, bpm = excluded.bpm, musical_key = excluded.musical_key, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at;

  insert into public.track_versions (id, track_id, number, audio_url, duration, size, peaks, note, original_file_name, created_at)
    select r.id, r.track_id, r.number, r.audio_url, r.duration, r.size, r.peaks, r.note, r.original_file_name, r.created_at
    from jsonb_populate_recordset(null::public.track_versions, coalesce(changes -> 'versions', '[]')) r;

  insert into public.shares (id, token, target_type, target_id, allow_download, listed, active, created_at)
    select r.id, r.token, r.target_type, r.target_id, r.allow_download, r.listed, r.active, r.created_at
    from jsonb_populate_recordset(null::public.shares, coalesce(changes -> 'shares', '[]')) r
    on conflict (id) do update set allow_download = excluded.allow_download, listed = excluded.listed, active = excluded.active;

  insert into public.activity (id, kind, text, detail, track_id, project_id, actor, read, created_at)
    select r.id, r.kind, r.text, r.detail, r.track_id, r.project_id, r.actor, r.read, r.created_at
    from jsonb_populate_recordset(null::public.activity, coalesce(changes -> 'activity', '[]')) r
    on conflict (id) do update set read = excluded.read;

  if changes ? 'stars' then
    insert into public.star_ledgers (unlocked, gifts)
      select r.unlocked, r.gifts from jsonb_populate_record(null::public.star_ledgers, changes -> 'stars') r
      on conflict (owner) do update set unlocked = excluded.unlocked, gifts = excluded.gifts;
  end if;

  delete from public.shares where id in (select jsonb_array_elements_text(coalesce(changes -> 'removed' -> 'shares', '[]')));
  delete from public.track_versions where id in (select jsonb_array_elements_text(coalesce(changes -> 'removed' -> 'versions', '[]')));
  delete from public.tracks where id in (select jsonb_array_elements_text(coalesce(changes -> 'removed' -> 'tracks', '[]')));
  delete from public.projects where id in (select jsonb_array_elements_text(coalesce(changes -> 'removed' -> 'projects', '[]')));
  delete from public.folders where id in (select jsonb_array_elements_text(coalesce(changes -> 'removed' -> 'folders', '[]')));
  delete from public.activity where id in (select jsonb_array_elements_text(coalesce(changes -> 'removed' -> 'activity', '[]')));

  for item in select * from jsonb_array_elements(coalesce(changes -> 'passwords', '[]')) loop
    perform public.set_share_password(item ->> 'id', item ->> 'password');
  end loop;
end $$;

-- ---------- share links (used by listeners, signed in or not) ----------

create function private.find_share(p_token text, p_grant text) returns public.shares
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shares;
begin
  select * into s from public.shares where token = p_token and active;
  if s.id is null then return null; end if;
  if s.has_password and not exists (
    select 1 from private.share_grants g where g.share_id = s.id and g.id::text = p_grant and g.expires_at > now()
  ) then return null; end if;
  return s;
end $$;

create function private.share_tracks(s public.shares) returns setof public.tracks
language sql stable security definer set search_path = '' as $$
  select t.* from public.tracks t
    where s.target_type = 'track' and t.id = s.target_id and t.owner = s.owner and t.deleted_at is null
  union all
  select t.* from public.projects p join public.tracks t on t.owner = p.owner and t.id = any (p.track_ids)
    where s.target_type = 'project' and p.id = s.target_id and p.owner = s.owner and p.deleted_at is null and t.deleted_at is null;
$$;

create function private.share_info(s public.shares) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'share', jsonb_build_object('id', s.id, 'token', s.token, 'targetType', s.target_type, 'targetId', s.target_id,
      'allowDownload', s.allow_download, 'listed', s.listed, 'createdAt', s.created_at, 'plays', s.plays, 'listeners', s.listeners),
    'owner', (select jsonb_build_object('name', p.name, 'handle', p.handle, 'studioName', p.studio_name) from public.profiles p where p.id = s.owner),
    'project', (select jsonb_build_object('id', p.id, 'title', p.title, 'description', p.description, 'artwork', p.artwork,
        'createdAt', p.created_at, 'updatedAt', p.updated_at)
      from public.projects p where p.owner = s.owner and p.deleted_at is null and s.target_type = 'project' and p.id = s.target_id),
    'albumTitle', (select p.title from public.projects p join public.tracks t on t.owner = p.owner and t.project_id = p.id
      where s.target_type = 'track' and t.id = s.target_id and p.owner = s.owner and p.deleted_at is null),
    'tracks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'duration', t.duration, 'audioUrl', t.audio_url,
        'peaks', t.peaks, 'version', t.version, 'artwork', t.artwork, 'bpm', t.bpm, 'musicalKey', t.musical_key,
        'ratingsSum', t.ratings_sum, 'ratingsCount', t.ratings_count, 'createdAt', t.created_at, 'updatedAt', t.updated_at)
        order by array_position((select p.track_ids from public.projects p where p.id = s.target_id), t.id))
      from private.share_tracks(s) t), '[]')
  );
$$;

create function public.open_share(p_token text, p_password text default null, p_grant text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.shares;
  secret private.share_secrets;
  owner_info jsonb;
  new_grant uuid;
begin
  select * into s from public.shares where token = p_token and active;
  if s.id is null then return jsonb_build_object('status', 'missing'); end if;
  if s.has_password and (private.find_share(p_token, p_grant)).id is null then
    owner_info := private.share_info(s) -> 'owner';
    if coalesce(p_password, '') = '' then
      return jsonb_build_object('status', 'locked', 'owner', owner_info);
    end if;
    select * into secret from private.share_secrets where share_id = s.id for update;
    if secret.failed_since < now() - interval '10 minutes' then
      update private.share_secrets set failed = 0, failed_since = now() where share_id = s.id;
    elsif secret.failed >= 20 then
      return jsonb_build_object('status', 'slow', 'owner', owner_info);
    end if;
    if secret.password_hash is null or extensions.crypt(p_password, secret.password_hash) <> secret.password_hash then
      update private.share_secrets set failed = failed + 1 where share_id = s.id;
      return jsonb_build_object('status', 'invalid', 'owner', owner_info);
    end if;
    delete from private.share_grants where share_id = s.id and expires_at < now();
    insert into private.share_grants (share_id) values (s.id) returning id into new_grant;
  end if;
  return private.share_info(s) || jsonb_build_object('status', 'ok', 'grant', new_grant);
end $$;

create function public.record_share_play(p_token text, p_track text, p_listener uuid, p_grant text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.shares := private.find_share(p_token, p_grant);
  t public.tracks;
  new_to_track boolean;
  new_to_share boolean;
begin
  if s.id is null then return jsonb_build_object('error', 'This link is no longer available.'); end if;
  select * into t from private.share_tracks(s) x where x.id = p_track;
  if t.id is null then return jsonb_build_object('error', 'Track not found in this link.'); end if;
  -- Your own plays do not count, and neither do quick repeats by one listener.
  if s.owner is not distinct from auth.uid() or exists (
    select 1 from private.share_listens l where l.track_id = t.id and l.listener = p_listener and l.share_id = s.id and l.last_play > now() - interval '30 seconds'
  ) then
    return jsonb_build_object('plays', s.plays, 'listeners', s.listeners);
  end if;
  new_to_track := not exists (select 1 from private.share_listens l where l.track_id = t.id and l.listener = p_listener);
  new_to_share := not exists (select 1 from private.share_listens l where l.share_id = s.id and l.listener = p_listener);
  insert into private.share_listens (share_id, track_id, listener) values (s.id, t.id, p_listener)
    on conflict (track_id, listener, share_id) do update set last_play = now();
  update public.tracks set plays = plays + 1, listeners = listeners + new_to_track::int where id = t.id;
  update public.shares set plays = plays + 1, listeners = listeners + new_to_share::int where id = s.id returning * into s;
  insert into public.activity (id, owner, kind, text, detail, track_id, project_id, actor)
    values ('act_' || replace(gen_random_uuid()::text, '-', ''), s.owner, 'listen', 'A listener played “' || t.title || '”',
      'From a share link', t.id, t.project_id, 'A listener');
  return jsonb_build_object('plays', s.plays, 'listeners', s.listeners);
end $$;

create function public.rate_share_track(p_token text, p_track text, p_stars int, p_listener uuid, p_grant text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.shares := private.find_share(p_token, p_grant);
  t public.tracks;
  before int;
begin
  if s.id is null then return jsonb_build_object('error', 'This link is no longer available.'); end if;
  if p_stars is null or p_stars not between 1 and 5 then return jsonb_build_object('error', 'Choose 1 to 5 stars.'); end if;
  if s.owner is not distinct from auth.uid() then
    return jsonb_build_object('error', 'This is your own link. Only listeners’ ratings count here.');
  end if;
  select * into t from private.share_tracks(s) x where x.id = p_track;
  if t.id is null then return jsonb_build_object('error', 'Track not found in this link.'); end if;
  -- Lock the song so two ratings at once cannot be miscounted.
  perform 1 from public.tracks where id = t.id for update;
  select stars into before from private.share_ratings where track_id = t.id and listener = p_listener;
  insert into private.share_ratings (track_id, listener, stars) values (t.id, p_listener, p_stars)
    on conflict (track_id, listener) do update set stars = excluded.stars;
  update public.tracks set
      ratings_sum = ratings_sum + p_stars - coalesce(before, 0),
      ratings_count = ratings_count + (before is null)::int,
      ratings_five = ratings_five + (p_stars = 5)::int - (coalesce(before, 0) = 5)::int
    where id = t.id returning * into t;
  if before is null then
    insert into public.activity (id, owner, kind, text, detail, track_id, project_id, actor)
      values ('act_' || replace(gen_random_uuid()::text, '-', ''), s.owner, 'note',
        'A listener rated “' || t.title || '” ' || p_stars || ' out of 5 stars', 'From a share link', t.id, t.project_id, 'A listener');
  end if;
  return jsonb_build_object('ratingsSum', t.ratings_sum, 'ratingsCount', t.ratings_count, 'ratingsFive', t.ratings_five);
end $$;

create function public.list_discover() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.share_info(s) order by s.created_at desc), '[]')
  from (select * from public.shares where active and listed and not has_password order by created_at desc limit 60) s;
$$;

-- ---------- private music storage ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('music', 'music', false, 52428800, array['audio/*', 'video/webm', 'image/jpeg', 'image/png', 'image/webp', 'image/gif']);

-- A listener may read a file only when they send a valid share link and the file belongs to it.
create function private.share_allows_object(object_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  s public.shares;
  url text := '/api/file/' || object_name;
begin
  if coalesce(headers ->> 'x-orbit-share', '') = '' then return false; end if;
  s := private.find_share(headers ->> 'x-orbit-share', headers ->> 'x-orbit-grant');
  if s.id is null or split_part(object_name, '/', 1) <> s.owner::text then return false; end if;
  return exists (select 1 from private.share_tracks(s) t where t.audio_url = url or t.artwork = url)
    or exists (select 1 from public.projects p where s.target_type = 'project' and p.id = s.target_id
      and p.owner = s.owner and p.deleted_at is null and p.artwork = url);
end $$;

create policy "read own music" on storage.objects for select to authenticated
  using (bucket_id = 'music' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "add own music" on storage.objects for insert to authenticated
  with check (bucket_id = 'music' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own music" on storage.objects for delete to authenticated
  using (bucket_id = 'music' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "read shared music" on storage.objects for select to anon, authenticated
  using (bucket_id = 'music' and private.share_allows_object(name));

-- ---------- who may call what ----------

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function public.handle_available(text), public.open_share(text, text, text),
  public.record_share_play(text, text, uuid, text), public.rate_share_track(text, text, int, uuid, text),
  public.list_discover() to anon, authenticated;
grant execute on function public.load_library(), public.save_library(jsonb), public.set_share_password(text, text) to authenticated;
grant execute on function private.share_allows_object(text) to anon, authenticated;
