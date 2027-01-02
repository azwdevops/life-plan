import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AppSettings,
  AudioSchedule,
  BeatsFolder,
  IdeaPendingDeletes,
  LocalIdea,
  LocalIdeaCategory,
  Playlist,
  Task,
  TaskTemplate,
  Tune,
} from './types';
import { DEFAULT_SETTINGS } from './types';
import type { InstalledApp } from './nativeAppListener';

const TASKS_KEY = 'lifeplan:tasks';
const TASK_TEMPLATES_KEY = 'lifeplan:task_templates';
const AUDIO_SCHEDULES_KEY = 'lifeplan:audio_schedules';
const SETTINGS_KEY = 'lifeplan:settings';
const PLAYLISTS_KEY = 'lifeplan:playlists';
const TRACK_PLAY_STATE_KEY = 'lifeplan:track_play_state';
const AUTH_TOKEN_KEY = 'lifeplan:auth_token';
const BEATS_FOLDER_KEY = 'lifeplan:beats_folder';
const BEAT_BPM_KEY = 'lifeplan:beat_bpm_overrides';
const IDEAS_KEY = 'lifeplan:ideas';
const IDEA_CATEGORIES_KEY = 'lifeplan:idea_categories';
const IDEA_PENDING_DELETES_KEY = 'lifeplan:idea_pending_deletes';
const IDEA_LAST_SYNCED_KEY = 'lifeplan:idea_last_synced';
const TUNES_KEY = 'lifeplan:tunes';
const APP_LISTENER_APP_KEY = 'lifeplan:app_listener_app';

export interface TrackPlayState {
  lastPositionSeconds: number;
  playCount: number;
}

export async function loadTasks(): Promise<Task[]> {
  const raw = await AsyncStorage.getItem(TASKS_KEY);
  return raw ? (JSON.parse(raw) as Task[]) : [];
}

export async function saveTasks(tasks: Task[]): Promise<void> {
  await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
}

export async function loadTaskTemplates(): Promise<TaskTemplate[]> {
  const raw = await AsyncStorage.getItem(TASK_TEMPLATES_KEY);
  return raw ? (JSON.parse(raw) as TaskTemplate[]) : [];
}

export async function saveTaskTemplates(templates: TaskTemplate[]): Promise<void> {
  await AsyncStorage.setItem(TASK_TEMPLATES_KEY, JSON.stringify(templates));
}

export async function loadAudioSchedules(): Promise<AudioSchedule[]> {
  const raw = await AsyncStorage.getItem(AUDIO_SCHEDULES_KEY);
  if (!raw) return [];
  const parsed = JSON.parse(raw) as AudioSchedule[];
  return parsed.map(s => ({ ...s, tracks: Array.isArray(s.tracks) ? s.tracks : [] }));
}

export async function saveAudioSchedules(schedules: AudioSchedule[]): Promise<void> {
  await AsyncStorage.setItem(AUDIO_SCHEDULES_KEY, JSON.stringify(schedules));
}

export async function loadSettings(): Promise<AppSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) } : DEFAULT_SETTINGS;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function loadPlaylists(): Promise<Playlist[]> {
  const raw = await AsyncStorage.getItem(PLAYLISTS_KEY);
  return raw ? (JSON.parse(raw) as Playlist[]) : [];
}

export async function savePlaylists(playlists: Playlist[]): Promise<void> {
  await AsyncStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
}

// Keyed by track URI (stable per file) rather than per-playlist, so the same
// file's resume position/play count hold regardless of which playlist it's
// viewed from.
export async function loadTrackPlayState(): Promise<Record<string, TrackPlayState>> {
  const raw = await AsyncStorage.getItem(TRACK_PLAY_STATE_KEY);
  return raw ? (JSON.parse(raw) as Record<string, TrackPlayState>) : {};
}

export async function saveTrackPlayState(state: Record<string, TrackPlayState>): Promise<void> {
  await AsyncStorage.setItem(TRACK_PLAY_STATE_KEY, JSON.stringify(state));
}

export async function loadBeatsFolder(): Promise<BeatsFolder | null> {
  const raw = await AsyncStorage.getItem(BEATS_FOLDER_KEY);
  return raw ? (JSON.parse(raw) as BeatsFolder) : null;
}

export async function saveBeatsFolder(folder: BeatsFolder): Promise<void> {
  await AsyncStorage.setItem(BEATS_FOLDER_KEY, JSON.stringify(folder));
}

// Keyed by track URI (stable per file), same pattern as loadTrackPlayState -
// a manually-entered BPM is remembered per file regardless of how its name
// changes or the folder is re-read.
export async function loadBeatBpmOverrides(): Promise<Record<string, number>> {
  const raw = await AsyncStorage.getItem(BEAT_BPM_KEY);
  return raw ? (JSON.parse(raw) as Record<string, number>) : {};
}

export async function saveBeatBpmOverrides(overrides: Record<string, number>): Promise<void> {
  await AsyncStorage.setItem(BEAT_BPM_KEY, JSON.stringify(overrides));
}

export async function loadIdeas(): Promise<LocalIdea[]> {
  const raw = await AsyncStorage.getItem(IDEAS_KEY);
  return raw ? (JSON.parse(raw) as LocalIdea[]) : [];
}

export async function saveIdeas(ideas: LocalIdea[]): Promise<void> {
  await AsyncStorage.setItem(IDEAS_KEY, JSON.stringify(ideas));
}

export async function loadIdeaCategories(): Promise<LocalIdeaCategory[]> {
  const raw = await AsyncStorage.getItem(IDEA_CATEGORIES_KEY);
  return raw ? (JSON.parse(raw) as LocalIdeaCategory[]) : [];
}

export async function saveIdeaCategories(categories: LocalIdeaCategory[]): Promise<void> {
  await AsyncStorage.setItem(IDEA_CATEGORIES_KEY, JSON.stringify(categories));
}

export async function loadIdeaPendingDeletes(): Promise<IdeaPendingDeletes> {
  const raw = await AsyncStorage.getItem(IDEA_PENDING_DELETES_KEY);
  return raw ? (JSON.parse(raw) as IdeaPendingDeletes) : { ideaIds: [], categoryIds: [] };
}

export async function saveIdeaPendingDeletes(deletes: IdeaPendingDeletes): Promise<void> {
  await AsyncStorage.setItem(IDEA_PENDING_DELETES_KEY, JSON.stringify(deletes));
}

export async function loadIdeaLastSyncedAt(): Promise<string | null> {
  return AsyncStorage.getItem(IDEA_LAST_SYNCED_KEY);
}

export async function saveIdeaLastSyncedAt(iso: string): Promise<void> {
  await AsyncStorage.setItem(IDEA_LAST_SYNCED_KEY, iso);
}

export async function loadAuthToken(): Promise<string | null> {
  return AsyncStorage.getItem(AUTH_TOKEN_KEY);
}

export async function saveAuthToken(token: string): Promise<void> {
  await AsyncStorage.setItem(AUTH_TOKEN_KEY, token);
}

export async function clearAuthToken(): Promise<void> {
  await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
}

export async function loadTunes(): Promise<Tune[]> {
  const raw = await AsyncStorage.getItem(TUNES_KEY);
  return raw ? (JSON.parse(raw) as Tune[]) : [];
}

export async function saveTunes(tunes: Tune[]): Promise<void> {
  await AsyncStorage.setItem(TUNES_KEY, JSON.stringify(tunes));
}

export async function loadListenedApp(): Promise<InstalledApp | null> {
  const raw = await AsyncStorage.getItem(APP_LISTENER_APP_KEY);
  return raw ? (JSON.parse(raw) as InstalledApp) : null;
}

export async function saveListenedApp(app: InstalledApp): Promise<void> {
  await AsyncStorage.setItem(APP_LISTENER_APP_KEY, JSON.stringify(app));
}
