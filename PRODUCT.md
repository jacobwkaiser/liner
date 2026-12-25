# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
A solo artist or producer with unreleased music: demos, rough mixes, and several versions of the same track. They want one private place to keep it all and to share chosen tracks with a few friends for feedback. Friends listen through a public link and need no account.

## Product Purpose
orbit houses unreleased music and makes sharing it easy. Success is: upload a track, keep its versions together, group tracks into projects, and send a friend a clean link they can press play on.

## Positioning
A quiet, private home for unreleased music, with one shared orbit for the songs you choose to make public.

## Operating Context
Used on a Mac or phone, usually by one person at a time. Audio is the content: tracks have versions, durations and waveforms. The public share page is opened by friends on any device.

## Capabilities and Constraints
This is the music-only version (branch `music-only`, December 23, 2026). It has one home page, a grid of projects and loose songs with search, sorting and a list view, plus upload, versions, notes, the audio player, Trash, and private share links with a public listen page.
The orbit (branch `group-orbits`) is one public solar system for the whole app: anyone can listen, and anyone with an account can add their own songs as discs. The most played songs sit closest to the sun. Private groups are set aside. Songs can also be tagged with artists.
Left out of this version: the personal sun and orbits, Customize, the full version's tour, Social, Discover, star ratings and voice recording. They are still in the full version on `supabase-backend`.
Removed on December 21, 2026 (see HANDOFF.md): Activity, Starred, star points and shop, gifts, flair, stems, speed and pitch, discs, admin menu, desktop app.
Accounts and music are in Supabase; the seeded demo is for testing on a developer computer only.
Two people (Brady and Jacob) are building it and review each other's work through pull requests on GitHub.

## Brand Commitments
Name: orbit (the repo is still called liner). Logo, colors, type, voice and the old-web look: see `brand-kit/brand-guide.html`. It replaces the earlier Apple-like direction.

## Evidence on Hand
Demo seed data in data/seed.json and sample audio in data/uploads/. No real users, testimonials or metrics exist; do not invent any.

## Product Principles
1. Only core features are visible; everything else waits.
2. The music is the content; the interface stays out of its way.
3. Fewer words: one-word labels. The only tagline is “always in rotation.”
4. Sharing a track should take as few steps as possible.
