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

/** Someone tagged on a song. `handle` is set when they are on orbit. */
export type Artist = { name: string; handle?: string };

export type Track = {
  id: string;
  title: string;
  /** The uploader's name when the song was added. Not shown; see `artists`. */
  artist: string;
  /** Artists tagged on the song. Saved apart from the rest of the track. */
  artists?: Artist[];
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
  /** Star ratings are not shown in this version. They are carried along so saving never erases them. */
  rating?: number;
  ratingsSum?: number;
  ratingsCount?: number;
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
  /** Saved look from the full version of orbit. Nothing here uses or changes it. */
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
};

export type PublicOwner = {
  name: string;
  handle: string;
  studioName: string;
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
  Pick<Track, 'title' | 'projectId' | 'folderId' | 'notes' | 'bpm' | 'musicalKey' | 'artwork'>
>;

export type ProjectPatch = Partial<
  Pick<Project, 'title' | 'description' | 'artwork' | 'folderId' | 'tags' | 'credits'>
>;
