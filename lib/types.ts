export type TrackVersion = {
  id: string;
  number: number;
  audioUrl: string;
  duration: number;
  size: number;
  peaks: number[];
  createdAt: string;
  note?: string;
};

export type Track = {
  id: string;
  title: string;
  artist: string;
  projectId: string | null;
  folderId: string | null;
  /** Album disc number inside a project. Missing means Disc 1. */
  discNumber?: number;
  artwork: string;
  audioUrl: string;
  duration: number;
  size: number;
  mime: string;
  peaks: number[];
  version: number;
  currentVersionId: string;
  versions: TrackVersion[];
  notes: string;
  favorite: boolean;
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
  /** How many discs the album has. Missing means 1. */
  discs?: number;
  tags: string[];
  credits: string;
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
  Pick<Track, 'title' | 'projectId' | 'folderId' | 'discNumber' | 'notes' | 'bpm' | 'musicalKey' | 'artwork' | 'favorite'>
>;

export type ProjectPatch = Partial<
  Pick<Project, 'title' | 'description' | 'artwork' | 'folderId' | 'tags' | 'credits'>
>;
