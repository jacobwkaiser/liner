export type TrackVersion = {
  id: string;
  number: number;
  audioUrl: string;
  duration: number;
  size: number;
  peaks: number[];
  createdAt: string;
  note?: string;
  /** The name of the audio file that was imported for this version. */
  originalFileName?: string;
};

export type Track = {
  id: string;
  title: string;
  artist: string;
  projectId: string | null;
  folderId: string | null;
  artwork: string;
  audioUrl: string;
  /** The name of the audio file that was imported, so the file can be found again. */
  originalFileName?: string;
  duration: number;
  size: number;
  mime: string;
  peaks: number[];
  version: number;
  currentVersionId: string;
  versions: TrackVersion[];
  notes: string;
  /** Old single on/off favorite. Kept so old libraries load. Use `rating` instead. */
  favorite?: boolean;
  /** Your own rating for this track, from 1 to 5 stars. 0 means not rated. */
  rating?: number;
  /** Sum of star ratings from listeners on share links. */
  ratingsSum?: number;
  /** How many listeners have rated this track on share links. */
  ratingsCount?: number;
  /** How many listener ratings were 5 stars. Missing in old libraries; treat as 0. */
  ratingsFive?: number;
  /** Pinned tracks stay at the top of lists. */
  pinned?: boolean;
  bpm: number | null;
  musicalKey: string;
  plays: number;
  listeners: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type Project = {
  id: string;
  title: string;
  description: string;
  artwork: string;
  folderId: string | null;
  trackIds: string[];
  tags: string[];
  credits: string;
  /** Pinned projects stay at the top of lists. */
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type Folder = {
  id: string;
  name: string;
  createdAt: string;
};

export type Share = {
  id: string;
  token: string;
  targetType: 'project' | 'track';
  targetId: string;
  passwordHash: string | null;
  allowDownload: boolean;
  listed: boolean;
  active: boolean;
  createdAt: string;
  plays: number;
  listeners: number;
};

export type SharePublic = Omit<Share, 'passwordHash'> & {
  hasPassword: boolean;
};

export type ActivityItem = {
  id: string;
  kind: 'listen' | 'upload' | 'version' | 'share' | 'note';
  text: string;
  detail?: string;
  trackId?: string;
  projectId?: string;
  actor: string;
  createdAt: string;
  read: boolean;
};

export type User = {
  name: string;
  handle: string;
  email: string;
  studioName: string;
  /** Profile photo as a small image data URL. */
  avatar?: string;
};

export type Db = {
  user: User;
  folders: Folder[];
  projects: Project[];
  tracks: Track[];
  shares: Share[];
  activity: ActivityItem[];
  /** What Maya posted on the social page. Demo library only; accounts keep posts in the database. */
  demoPosts?: { id: string; shareId?: string; title: string; body: string; createdAt: string }[];
  createdAt: string;
  updatedAt: string;
};

/** Who is signed in, and what follows them between devices. */
export type Account = {
  id: string;
  /** True for the Maya testing library, which is shared and not a real account. */
  demo: boolean;
  /** False until the welcome tour has been seen. */
  onboarded: boolean;
  /** Saved solar system look. See lib/customize.ts. */
  look: unknown;
};

export type LibraryData = Omit<Db, 'shares'> & {
  shares: SharePublic[];
};

export type PublicTrack = {
  id: string;
  title: string;
  duration: number;
  audioUrl: string;
  peaks: number[];
  version: number;
  artwork: string;
  bpm: number | null;
  musicalKey: string;
  /** Sum of star ratings from listeners. Divide by `ratingsCount` for the average. */
  ratingsSum: number;
  ratingsCount: number;
};

export type PublicOwner = {
  name: string;
  handle: string;
  studioName: string;
};

export type DiscoverItem = {
  token: string;
  targetType: 'project' | 'track';
  title: string;
  description: string;
  artwork: string;
  creator: PublicOwner;
  trackCount: number;
  duration: number;
  plays: number;
  listeners: number;
  passwordProtected: boolean;
  previewTracks: Array<{ title: string; duration: number }>;
  createdAt: string;
};

export type SharePayload = {
  locked: false;
  share: {
    id: string;
    token: string;
    targetType: 'project' | 'track';
    allowDownload: boolean;
    listed: boolean;
    createdAt: string;
    plays: number;
    listeners: number;
  };
  owner: PublicOwner;
  project: {
    id: string;
    title: string;
    description: string;
    artwork: string;
    createdAt: string;
    updatedAt: string;
  };
  tracks: PublicTrack[];
};

export type LockedSharePayload = {
  locked: true;
  invalid?: boolean;
  owner: PublicOwner;
};

export type TrackPatch = Partial<
  Pick<Track, 'title' | 'projectId' | 'folderId' | 'notes' | 'bpm' | 'musicalKey' | 'artwork' | 'rating'>
>;

export type ProjectPatch = Partial<
  Pick<Project, 'title' | 'description' | 'artwork' | 'folderId' | 'tags' | 'credits'>
>;

/** A song or album someone posted on the social page. */
export type SocialSong = {
  token: string;
  /** What the poster wrote, or empty. */
  note: string;
  title: string;
  /** Set when this is a whole album. */
  trackCount: number;
  artwork: string;
  tags: string[];
  plays: number;
  author: { name: string; handle: string };
  mine: boolean;
  postedAt: string;
  tracks: PublicTrack[];
};

export type SocialPost = {
  id: string;
  title: string;
  body: string;
  author: { name: string; handle: string };
  mine: boolean;
  createdAt: string;
};

export type SocialPage = { songs: SocialSong[]; posts: SocialPost[] };
