export type TaskType = 'manual' | 'automated';

export type DayOfWeek = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export interface Task {
  id: string;
  text: string;
  type: TaskType;
  done: boolean;
  ignored: boolean;
  createdAt: string;
  /** automated only: time of day (HH:MM:SS) the first reminder fires */
  startTime?: string;
  /** automated only: minutes between repeat reminders until done/ignored */
  repeatMinutes?: number;
  /** set when this task was auto-created from a recurring TaskTemplate */
  templateId?: string;
  /** YYYY-MM-DD the task was created for - paired with templateId to avoid
   * re-creating the same day's occurrence twice */
  instanceDate?: string;
}

/** A recurring task definition: on each selected weekday, a fresh Task
 * instance is auto-created (if one doesn't already exist for that day). */
export interface TaskTemplate {
  id: string;
  text: string;
  type: TaskType;
  startTime?: string;
  repeatMinutes?: number;
  days: DayOfWeek[];
  createdAt: string;
}

export interface AudioTrack {
  uri: string;
  fileName: string;
}

export interface AudioSchedule {
  id: string;
  label: string;
  tracks: AudioTrack[];
  startTime: string;
  endTime: string;
  enabled: boolean;
  createdAt: string;
}

export interface AppSettings {
  taskSnoozeSeconds: number;
  backendUrl: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  taskSnoozeSeconds: 300,
  backendUrl: '',
};

/** A picked folder, treated as a playlist - its tracks are re-read from the
 * folder each time it's opened rather than cached, so it always reflects
 * what's actually in the folder. */
export interface Playlist {
  id: string;
  name: string;
  folderUri: string;
  createdAt: string;
}

/** A single practice loop found in the beats folder. `bpm` resolves to
 * whichever is known: parsed from the file name, else a saved manual
 * override, else null (not yet set). */
export interface Beat extends AudioTrack {
  bpm: number | null;
}

/** The single folder the Beats screen reads loops from - same shape as
 * Playlist, but only one is kept (matching the original LMMS player app). */
export interface BeatsFolder {
  id: string;
  name: string;
  folderUri: string;
  createdAt: string;
}

/** Ideas are offline-first: the Ideas screen only ever reads/writes this
 * local copy, keyed by an on-device-generated id (see src/id.ts's newId,
 * also sent to the server as its client_id). `dirty: true` means changed
 * locally since the last successful sync and still needs pushing - cleared
 * once src/ideaSync.ts's syncIdeas() confirms it round-tripped. */
export interface LocalIdeaCategory {
  id: string;
  name: string;
  dirty: boolean;
}

export interface LocalIdea {
  id: string;
  content: string;
  categoryIds: string[];
  createdAt: string;
  updatedAt: string;
  dirty: boolean;
}

/** Ids deleted locally but not yet confirmed deleted on the server - a
 * leftover id here just means a harmless 404 on next sync, which is
 * ignored. */
export interface IdeaPendingDeletes {
  ideaIds: string[];
  categoryIds: string[];
}

export interface Tune {
  id: string;
  name: string;
  fileName: string;
  path: string;
  createdAtMillis: number;
  durationSeconds: number;
}
