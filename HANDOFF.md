# orbit: handoff

Read this first if you are picking the project up, including on another computer. It covers what the app is, where the work stands, how to get the latest files, how to run and check it, and the traps to avoid.

Last updated: Wednesday, December 23, 2026, for the public orbit (branch `group-orbits`).

## This branch: one public orbit

`group-orbits` was branched from `music-only` (`091b851`). It first added groups, which Brady then replaced with **one public orbit for the whole app** (December 23, 2026). It also adds tagged artists. Everything in "The version underneath" still applies.

**The database part is live** (applied December 23, 2026, with Brady's yes): `supabase/migrations/20261224000000_public_orbit.sql`, recorded by Supabase as `20261224050249`. It only added tables, functions and one storage rule. Brady's account is the one admin in `private.orbit_admins`. **The app is live at https://orbit-music-sandy.vercel.app** (December 23, 2026), for Brady and friends.

What Brady decided:

- **Anyone can look and listen**, with no account ("Look around" on the welcome screen, or `/orbit`). Adding songs needs an account. No limit on songs.
- **Discs everywhere**, one per song, always the newest version. Everyone has their own color, on the line behind their discs. People share orbits. Newer songs have firmer lines.
- **Hot songs** are the ones played most in the last 7 days. They sit closest to the sun, a little bigger, with a warm rim. No comet tails or sparks.
- **All plays count, also repeats by one fan.** Your own plays do not, nor do repeats faster than a real listen.
- **Downloads are off** unless the owner turns them on, song by song. This only hides the button: anything that can be played can be saved by someone determined.
- **Takedowns:** every song has a Report button. Only accounts in `private.orbit_admins` see reports, take songs down and block people. Jacob can be added later. People can always take out their own songs.
- **The logo leads to the orbit** (no Orbit tab), with a warp jump Brady picked from three: the stars stretch into lines and you drop out at the orbit (`lib/orbit/arrive.ts`). In the orbit, the logo shows the whole system again.
- **One sky for everyone:** the pink, blue and gold "nova" clouds, also in the orbit. A sky picked in the full version stays saved in the account but is not shown here.

Worth knowing:

- The page draws the 150 hottest played songs, the 250 newest and up to 100 of your own. Search reaches the rest.
- The browser reports a play after 20 seconds of listening (half of a short song). The database checks the rest and keeps plays for 8 days.
- A guest is counted by network address, stored scrambled. People on the same network count as one listener. Once it is hosted, check that `private.orbit_listener()` really sees each visitor's address.
- An open orbit checks for changes once a minute. File links last an hour, so a song just taken out can still play from a link already opened.
- Never route the player's audio through Web Audio.

Where things are: `components/orbit/`, `lib/publicOrbit.ts`, `layOutOpen` in `lib/orbit/layout.ts`, `app/orbit/`. `components/groups/GroupSpace.tsx` is the page both the orbit and groups use. `/sample/orbit?songs=400` is a pretend full orbit, in development only.

Checked on a production build against a local stand-in for Supabase: 81 database rule checks, looking and listening signed out, signing up, uploading and adding, one play counted and an own play not, reporting, taking down, putting back, blocking, the download switch, and search among 3,000 songs. On the live project: the locks, who may call what, and a trial run that was undone (add, own play, guest play, report). **Not checked:** a real account adding a song on the live project, and a real phone.

### Groups are set aside

Set `GROUPS_ON` to `true` in `lib/groups.ts` to bring back the Groups tab, group pages and invite links. Their database part (`20261223000000_groups_and_artists.sql`) is live, recorded as `20261224042456`, and unused; do not run `supabase db push` without matching up the history first. Tagged artists come from the same file and are in use. A copy of the project from when groups were on is beside this folder: `../orbit-music-with-groups-2026-12-23.tar.gz`.

## The version underneath: only the music

`music-only` was branched from `supabase-backend` (`5b17663`) at Brady's request. The full version stays on `supabase-backend`.

What Brady decided on December 23, 2026:

- **Home is a grid.** Each project is one square, and a song outside any project gets its own square. The last square adds music. There is no separate Library page: search, sorting, a grid/list switch and Trash are all on the home page.
- **The pixel sky and logo stay.** The full version's personal sun, orbits, CDs, stats, Customize and its tour are gone. This version has its own tutorial (below).
- **Private share links stay.** Social, Discover, star ratings and voice recording are gone.

Do not merge `supabase-backend` in without checking: it would bring the removed parts back.

**Both versions use the same accounts and database.** So this one must not damage what the full version saves:

- `rating` and the listener rating totals are not shown, but `lib/cloudLibrary.ts` still carries them. Keep that, or saving here erases them.
- `account.look` is only read, for the sky (`lib/sky.ts`). Nothing here saves a look.
- `account.onboarded` is left alone, because the full version uses it to decide whether to play its tour.
- `listed` on a share link means it is on Social in the full version. Nothing here turns it on. Adding a password or pausing the link turns it off.

## Open this project elsewhere

GitHub repository: https://github.com/jacobwkaiser/liner

The full version is on `supabase-backend`. Not in the repository:

| Local-only item | State |
| --- | --- |
| `.env.local` | Ignored by Git. Copy `.env.example` to make it. |
| `AGENTS.md` | Generated by Next.js. Untracked. Leave it out of commits. |
| `.impeccable/` | A design checker's own settings. Untracked. |
| `next-env.d.ts` | Rewritten by the dev server. Modified. Leave it out of commits. |
| `node_modules/`, `.next/`, `tsconfig.tsbuildinfo` | Installed or generated. Ignored by Git. |

To get the current code on another computer:

```bash
git clone https://github.com/jacobwkaiser/liner.git
cd liner
git checkout group-orbits   # once it is pushed; music-only before that
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000.

If the folder was copied rather than cloned, run `npm install` inside `liner` before starting it. This computer has Node v26.13.1 and npm 11.20.0.

Accounts and their music live in Supabase, so they follow you to any computer. The old browser-only profiles (`orbit.profiles.v1`) are no longer used.

Changes to the **Maya demo library** are written to `data/db.json` when that file exists at runtime. Uploaded audio goes in `data/uploads`. Copy those if local library edits need to come along. The demo audio in `data/uploads` is already in the repository.

## What this is

**orbit** (the repo and folder are still called `liner`) is a clone of *Untitled*: an app that houses unreleased music and lets you share it with friends. Two people are building it: the owner of the repo, Jacob (`jacobwkaiser`), and Brady (`bradybechtel`), who works on the look and feel. The collaborator is not very technical, so explain things simply and show results in the browser rather than describing them.

Stack: Next.js 16 (App Router), React 19, TypeScript, plain CSS files (no Tailwind), `lucide-react` icons. Accounts, libraries and files are in Supabase. The Maya demo (development only) still uses `data/seed.json`, `data/db.json` and `data/uploads`.

## Git state (check `git status` and `git log` before trusting this)

Checked against GitHub on December 22, 2026.

| Branch | Commit | What it is |
| --- | --- | --- |
| `group-orbits` | see `git log` | **This version.** Music plus the public orbit. Local until Brady asks for a push. |
| `music-only` | `091b851` | Only the music, no groups. |
| `supabase-backend` | see `git log` | The full version. Everything since `f05a3e2`, by Brady. Pushed, no pull request. |
| `orbit-combined` | `f05a3e2` | Local only. Same commit. |
| `customize-solar-system` | `f05a3e2` | [PR #3](https://github.com/jacobwkaiser/liner/pull/3) into `main`. Open, by Jacob. Three commits; latest is "Performance Update 1". |
| `onboarding` | `548c21a` | Brady's first-visit profiles, logo-to-sun reveal and tour. Pushed, no pull request. |
| `stage-home` | `d657610` | [PR #2](https://github.com/jacobwkaiser/liner/pull/2) into `main`: redesign, rebrand, 3D home, galaxy. Open, by Brady. |
| `add-gitignore` | `a0682dc` | [PR #1](https://github.com/jacobwkaiser/liner/pull/1). Open, by Brady. |
| `main` | `0c9d12c` | Jacob's original upload. |
| `redesign-foundation` | `31c8490` | Local only. Earlier redesign steps. |

None of the pull requests has reviews, comments, or CI checks.

Jacob's branch was built from a copy of the onboarding code, but its Git history starts at `main`. A normal merge of `onboarding` with it therefore conflicts in 17 files even though the onboarding work is already inside it. Build on `supabase-backend` instead of merging the two. The same mismatch will matter if PR #2 and PR #3 are both merged into `main`; agree with Jacob which one lands.

Jacob's branch added the features below. **Many have since been removed; see “Removed features”.** Solar-system customization, stems, varispeed, discs, a desktop app, full song pages, star ratings (own and from share-link listeners), star points with milestones and a shop, gifts to friends, editable profiles with photos and flair, cover flair, pinned tracks and albums, richer stats, an admin testing menu, and performance work on the home screen.

Rules that matter:

- **Do not commit onto `stage-home`.** It is the branch behind open PR #2; new commits would change what the reviewer is looking at. Fix review feedback there, and put everything else on a new branch.
- Do not commit onto Jacob's `customize-solar-system` branch unless asked.
- **Stage specific paths, never `git add -A` on the repo root.** Leave out `AGENTS.md` and `next-env.d.ts`.
- Earlier commits used the trailer `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. The onboarding commit `548c21a` uses `Co-authored-by: Grok Build <cursoragent@cursor.com>`.
- Pushing, opening PRs, and merging are outward-facing: ask the user first. Never enable auto-merge unless asked.
- `gh` lives at `~/.local/bin/gh` on this computer. Add it to `PATH` if the command is missing. If a big push fails with a 401, retry with `git -c http.postBuffer=524288000 push`.
- `AGENTS.md` is rewritten by `next dev` and tells you to read `node_modules/next/dist/docs/` before writing Next code. Treat it as background, and do not commit it.

## Run it

On Brady's computer this version is in the `orbit-music` folder beside `liner` (a second working copy of the same repository), and `../.claude/launch.json` runs it as `orbit-music` on port 3001. The full version is `liner-dev` on port 3000. That launch file and is outside the Git repository. Start the server by hand from inside the folder:

```bash
npm install
npm run dev        # http://localhost:3000; add `-- -p 3001` for another port
npm run typecheck  # npx tsc --noEmit; must stay clean
```

## Where the work stands

### Welcome screen

`components/Onboarding.tsx` and `app/styles/onboarding.css`: the logo with Sign up, Log in and Look around. After signing in you land on the grid, or stay in the orbit if you signed up there.

**Tutorial** (Brady, December 25, 2026): `components/Tour.tsx`, `lib/tour.ts` and `app/styles/tour.css`. New accounts get it once. It points at the real buttons and moves on when the thing has happened: add a song, play it, press the logo, fly to a disc, come back, put a song in the orbit. Every step can be skipped, wandering off shows the way back, and it survives a reload. Progress is kept in this browser (`orbit.tour` in localStorage), never in `account.onboarded`. My Profile has "Replay the tutorial".

### Accounts and Supabase

Supabase project `orbit` (ref `cxveigvxpijiskezymlj`, us-east-2, free plan, in Brady's organization). The database setup is in `supabase/migrations/` and is already applied.

- **Sign-in**: email and password, email confirmation, password reset, log out. `proxy.ts` keeps sessions fresh and saves the sign-in again from the server on every visit, so it lasts 400 days (Safari drops one saved by the page after 7). If Supabase can't be reached, `/api/library` answers 503 and the app says to try again; only a real sign-out is a 401. `app/auth/callback` handles links in emails.
- **Private libraries**: each table has row level security, so the database itself only gives a person their own rows. `lib/library.ts` opens the library of whoever sent the request; actions change it in memory; `lib/cloudLibrary.ts` sends only the changed rows to `save_library`.
- **Files**: private `music` bucket, one folder per person. The browser uploads straight to it. Songs are stored as `/api/file/<path>`, which checks access and redirects to a link that lasts an hour. 50 MB per file.
- **Share links**: listeners go through database functions (`open_share`, `record_share_play`, `rate_share_track`). Passwords are hashed with bcrypt in a private table, with a lockout after repeated wrong tries.
- **Maya demo**: a button on the login screen, in development only. The server refuses it in a production build.

Rules: never add a Supabase secret or service key to this app; it does not need one. Put database changes in a new migration file.

Checked so far: privacy rules with pretend users (rolled back), signed-out routes, the whole demo including upload and password links, a production build, and (December 22, 2026) a real signed-in account with two uploaded songs, covers and playback from Supabase. **Not checked yet:** a share link from a real account opened by someone else, and password-reset emails.

### The live site

Vercel project `orbit-music`, free plan (personal use only), in Brady's account. It is **not connected to GitHub**, so pushing changes nothing on the site. Publish from this folder with `npx vercel deploy --prod`, only when Brady asks. The two `NEXT_PUBLIC_` values are saved in Vercel. `vercel.json` sets the framework; without it Vercel guesses wrong. `vercel link` rewrites `.env.local` and `.gitignore`, so check both after running it.

Email confirmation is off in Supabase, so friends can sign up without an email. Password-reset emails still only reach members of the Supabase organization.

Before strangers can join:

1. **Email.** Supabase's built-in email only reaches members of the Supabase organization, a couple per hour. Connect an email service (custom SMTP) in Supabase under Authentication.
2. **Addresses.** Add the live site address, plus `/auth/callback`, under Authentication, URL Configuration.
3. **Plan.** Free gives 1 GB of storage in total and pauses after a week without use.

Known limits: there is no storage limit per person.

### Removed features

Brady asked for all of these to go on December 21, 2026. **Do not rebuild any of them unless asked.** A Git merge with Jacob's branch would bring them back, so watch for that.

- Star points, milestones and the star shop; gifts; avatar frames and effects; song and album cover flair.
- Star and sky effects (moons, rays, aurora, meteors and so on) and the planet surface sliders.
- Stem splitter, speed and pitch, discs within an album, the admin menu, the Windows desktop app.
- The old Home, Projects, Activity and Starred screens, and the "Orbit" showcase star.
- A two-deck DJ controller that was built locally and never committed.

The database was not changed. `discs`, `disc_number`, `flair`, `fx`, `stars` and `themes` are still there but unused; `lib/cloudLibrary.ts` saves fixed values where `save_library` needs them.

A full copy from before the cleanup is beside the project folder: `../orbit-backup-before-cleanup-2026-12-21.tar.gz`.

Checked in the demo on December 23, 2026: the grid, search, list view, project and song pages, playing, uploading, making a project, a password link opened by a listener, Trash and restore, the home and project pages at phone size, and a production build. Not checked with a real account.

## Design rules (decided with the user)

- **Old web, in space** (Brady, December 21, 2026; replaces the earlier Apple-like direction). A 2005 web portal floating in pixel space: glossy glass buttons, small Arial, underlined links, navy boxes with a double line and blue or orange title bars, square orange bullets, white-framed thumbnails, dashed rules. Things change at once; avoid soft shadows, blur, rounded corners and long fades.
- Buttons (Brady, December 25, 2026; replaces the worn grey ones): Frutiger Aero glass pills, pale blue with a sharp line across the middle; pressed or switched on is dark blue glass; orange for the one main button on a screen (`.btn-primary`, but small `.btn-sm` ones stay pale). My Music, Shared Links and Trash are glass balls with a label (`.rt-orbs`, `components/PageTabs.tsx`), orange for the page you are on (`public/ui/ball-hot.svg`). Round play and pause buttons are blue balls (`public/ui/ball.svg`). All of it is plain CSS in `retro.css`.
- Player (Brady, December 21, 2026): `components/PlayerDock.tsx` shows the full grey bar for 3 seconds when music starts and whenever the mouse is on it. Otherwise it gets `is-compact`: no bar, just cover, title, buttons and waveform. Phones and touch screens always get the full bar.
- The style lives in `app/styles/retro.css` (boxes, buttons, pages) and `app/styles/space.css` (sky), switched on by `class="retro"` in `app/layout.tsx`. Build new pages from the `.rt-*` classes and `--rt-*` colors. `components/PortalNav.tsx` is the shared logo and page buttons. `public/ui/worn-*.png`, `hot-a*.png` and `scripts/worn-buttons.mjs` are the old button faces and are no longer used.
- **The sky is pixel art.** `SpaceBackdrop.tsx` paints it on small canvases stretched with `image-rendering: pixelated`, two screen pixels per dot: a dithered nebula in a few flat shades, blinking stars and scan lines (the old Grain setting). Keep positions on whole pixels, or it blurs. `PageSky` puts the same sky behind ordinary pages.
- No all-caps labels or `[ bracketed ]` eyebrows in new UI.
- Only core features should be visible: the grid, upload, projects, player, sharing and the public listen page. Avoid adding extra options and customization; Brady had a lot of it taken out.
- Respect `prefers-reduced-motion`. Animate `transform` and `opacity`. Keep animations interruptible.
- Do not copy other sites' logos, artwork or code.
- Brand: the app is **orbit**. There is **one logo** (Brady, December 21, 2026), a see-through worn PNG with or without its reflection and tagline: a glossy blue ball with a replay arrow and orange dot, dark glossy letters and an orange BETA tag. White letters (`orbit-logo-worn-white-*`) go on dark areas, which is nearly everywhere; dark letters only on light spots. It sits straight on the background: no box, outline or glow, and no flat or one-color versions. Files, guide and where each is used: `brand-kit/`.

## How the app is laid out

```
app/
  layout.tsx            global CSS imports + metadata
  styles/               tokens.css, base.css, music.css (header and grid), space.css (sky),
                        retro.css (the old-web look), modals.css, drawer.css, ...
  api/                  upload, file, library, actions, profile, share, tracks,
                        demo + cover + media (Maya demo files)
  auth/callback/        links from account emails
  s/[token]/            public share/listen page
  icon.png, favicon.ico, apple-icon.png, manifest.ts   app icons
components/
  Workspace.tsx         the app shell: state, onboarding, modals, player, which view shows
  Onboarding.tsx        welcome, sign-up and login
  PortalNav.tsx         logo, page buttons, My Profile and Log Out
  views/MusicView.tsx   the home grid: search, sorting, grid or list
  views/ProjectDetail.tsx, TrackDetail.tsx, SharesView.tsx, TrashView.tsx
  views/SpaceBackdrop.tsx  the pixel sky: stars, nebula, scan lines
  modals/               Upload, Project, Profile, Share
  Logo.tsx, Modal.tsx, Player.tsx, TrackDrawer.tsx, ...
lib/
  library.ts            opens the signed-in person's library (or the demo)
  cloudLibrary.ts       database rows <-> library, and what changed
  shareAccess.ts        what listeners can open
  sky.ts                the sky's colours, the same for everyone
  uploads.ts            reads and checks uploads
  supabase/             connection helpers
  useAudioPlayer.ts     player; takes a flat Track[]
  store.ts, types.ts, format.ts, client.ts
data/seed.json          demo library (9 tracks, 4 projects, 5 shares)
data/uploads/           demo audio
public/covers/          the default cover photos
public/brand/           logo files the site uses
brand-kit/              brand guide and the one logo
HANDOFF.md              this file (local, untracked)
```

`Workspace` opens on `view = 'music'`. Cmd/Ctrl+K goes there and puts the cursor in search.

## Launch checklist

Done in the code: no fake people, demo library refused and not bundled in production, error and not-found pages, security headers, share pages hidden from search engines, working settings on existing share links.

Still needed, outside the code:

1. Host the app (for example Vercel). Set the two values from `.env.example` there.
2. In Supabase, Authentication, URL Configuration: set the live address and add `<live address>/auth/callback`.
3. In Supabase, Authentication: connect an email service (custom SMTP). Without it, only members of the Supabase organization get emails.
4. Decide on the Supabase plan. Free holds 1 GB for everyone together and pauses after a week unused. There is no storage limit per person.
5. Turn on leaked password protection in Supabase if the plan includes it.
6. Write a privacy policy and terms before opening sign-ups to the public.

## Other behaviour worth knowing

- Upload dialog has a per-file cover-art picker (jpg, png, webp, gif).
- Existing tracks cannot change their cover yet.
- Cover photos are square (`border-radius: 0`). New photos should be trimmed so there are no baked-in white or black bars.
- Brand text everywhere says "orbit". The package name is still `liner-music`; the repo name is Jacob's call.

## Known gaps and next steps

- No way to change an existing track's cover.
- The repository has no committed automated test suite.

Suggested order:

1. Agree with Jacob how PR #2 and PR #3 come together in `main`.
2. Work through the launch checklist.

## How to verify your work

1. `npm run typecheck`.
2. Run the dev server, open http://localhost:3000, and look. Screenshot at 1280×800, and check the console for errors. Old messages from previous page loads can linger; reload and reproduce.
3. In a private window, check the welcome screen, sign-up questions and login.
4. Check the grid, search, list view, a project, a song, playing, a dialog, a share link and phone size.
5. Reset any browser viewport emulation when done.
