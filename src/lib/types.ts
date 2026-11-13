export type Privacy = "public" | "unlisted" | "private";

/** A channel we watch for freshly uploaded videos. */
export type ChannelRef = {
  channelId: string;
  title: string;
  handle?: string;
  /** YouTube's per-channel "uploads" playlist, used to list recent videos cheaply. */
  uploadsPlaylistId: string;
  thumbnailUrl?: string;
};

export type VideoRef = {
  videoId: string;
  title: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl?: string;
  durationLabel?: string;
};

/**
 * An ordered slot in a routine's playlist. A slot resolves to zero or more
 * videos at run time: `fixed` always yields the same video, `latest` yields the
 * newest uploads from a channel that pass the freshness and title filters.
 */
type ItemSchedule = {
  /** When true, this slot is skipped on Saturday and Sunday in the routine timezone. */
  weekdaysOnly?: boolean;
  /** When true, this slot runs only on Saturday and Sunday. */
  weekendsOnly?: boolean;
  /**
   * Inclusive start date (YYYY-MM-DD) in the routine timezone. Before this day the
   * slot is skipped — useful for one-day or seasonal pins.
   */
  activeFrom?: string;
  /**
   * Inclusive finished date (YYYY-MM-DD) in the routine timezone. After this day
   * the slot is skipped — set this on seasonal / recurring Daily slots so they
   * stop when the novena or series ends.
   */
  activeUntil?: string;
  /**
   * Keep this slot after every other slot that runs the same day. New pins
   * (a novena, another prayer) are inserted ahead of it, so it stays last.
   */
  alwaysLast?: boolean;
};

export type FixedItem = {
  id: string;
  kind: "fixed";
  label: string;
  /** Empty until the user picks a video; the slot is then skipped. */
  videoId: string;
  /** Cached metadata so the UI stays useful without a network round trip. */
  cached?: VideoRef;
} & ItemSchedule;

/** Which matching upload to keep when several pass the title and age filters. */
export type MatchPreference = "newest" | "oldest";

export type LatestItem = {
  id: string;
  kind: "latest";
  label: string;
  channel: ChannelRef;
  /** How many matching uploads to pull in (from the preferred end of the list). */
  maxVideos: number;
  /** Only consider uploads published within this many hours of the run. */
  maxAgeHours: number;
  /** Optional case-insensitive substring or /regex/ the title must match. */
  titleFilter?: string;
  /**
   * When several uploads match, keep the newest (default) or the oldest.
   * Useful for seasonal series that exist in more than one year.
   */
  matchPreference?: MatchPreference;
  /** Fail the run when no upload matches, instead of skipping the slot. */
  required: boolean;
} & ItemSchedule;

export type RoutineItem = FixedItem | LatestItem;

export type PlaylistMode = "rolling" | "daily";

export type RoutineConfig = {
  id: string;
  name: string;
  emoji: string;
  enabled: boolean;
  /** Local wall-clock time, "HH:MM". */
  runAt: string;
  timezone: string;
  /** Language used for dates in the playlist title and description. */
  locale: string;
  playlistMode: PlaylistMode;
  /** Target playlist for `rolling`; the most recent created one for `daily`. */
  playlistId?: string;
  titleTemplate: string;
  descriptionTemplate: string;
  privacy: Privacy;
  items: RoutineItem[];
  /** When true, the whole routine is skipped on Saturday and Sunday. */
  weekdaysOnly?: boolean;
  /**
   * When a required slot has no upload yet, keep retrying every few minutes until
   * this local wall-clock time on the same day (overrides retryWindowHours).
   */
  retryUntil?: string;
  /**
   * Fallback retry length in hours when retryUntil is not set.
   */
  retryWindowHours: number;
  lastRunAt?: string;
  lastRunStatus?: RunStatus;
  /**
   * When the playlist was last built completely. A build counts for a given
   * scheduled slot only if it happened at or after that slot's time.
   */
  lastSuccessAt?: string;
};

export type RunStatus = "success" | "partial" | "failed";

export type RunTrigger = "schedule" | "manual" | "cron";

export type PlaylistOp = {
  action: "create-playlist" | "add" | "remove" | "move" | "keep";
  videoId?: string;
  title?: string;
  from?: number;
  to?: number;
  /** Human-readable explanation of why this operation is needed. */
  reason?: string;
};

export type ReconcileEntry = {
  videoId: string;
  title?: string;
  position: number;
  slotLabel?: string;
};

export type ReconcileSnapshot = {
  current: ReconcileEntry[];
  desired: ReconcileEntry[];
};

export type ResolvedSlot = {
  itemId: string;
  label: string;
  kind: RoutineItem["kind"];
  videos: VideoRef[];
  warning?: string;
};

export type RoutinePlan = {
  routineId: string;
  routineName: string;
  generatedAt: string;
  localDate: string;
  playlistTitle: string;
  playlistDescription: string;
  slots: ResolvedSlot[];
  videos: VideoRef[];
  warnings: string[];
};

export type Run = {
  id: string;
  routineId: string;
  routineName: string;
  startedAt: string;
  finishedAt: string;
  trigger: RunTrigger;
  status: RunStatus;
  dryRun: boolean;
  playlistId?: string;
  playlistTitle?: string;
  playlistUrl?: string;
  videos: VideoRef[];
  ops: PlaylistOp[];
  /** Before/after playlist state used to decide add/remove/move ops. */
  reconcile?: ReconcileSnapshot;
  warnings: string[];
  /** True when a required daily video had not been uploaded yet. */
  awaitingUpload?: boolean;
  /** True when the playlist was created or its items/metadata were updated. */
  changed?: boolean;
  error?: string;
};

export type AppConfig = {
  routines: RoutineConfig[];
};

export type StoreShape = {
  config: AppConfig;
  runs: Run[];
  /** Playlists the agent created, keyed by `${routineId}:${localDate}`. */
  createdPlaylists: Record<string, string>;
  simulated: SimulationState;
};

export type PlaylistItem = { playlistItemId: string; videoId: string };

export type SimulatedPlaylist = {
  id: string;
  title: string;
  description: string;
  privacy: Privacy;
  items: PlaylistItem[];
};

export type SimulationState = {
  playlists: Record<string, SimulatedPlaylist>;
};

export type ReadSource = "api" | "feed";
export type WriteTarget = "youtube" | "simulated";
