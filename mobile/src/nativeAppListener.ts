import { DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';

const { AppListenerModule } = NativeModules;

export interface InstalledApp {
  packageName: string;
  appName: string;
  icon: string;
}

export interface AppListenerState {
  supported: boolean;
  isListening: boolean;
  isRecording: boolean;
  packageName: string | null;
  appName: string | null;
  message: string | null;
}

export interface AppRecording {
  fileName: string;
  path: string;
  appName: string;
  createdAtMillis: number;
  durationSeconds: number;
}

export async function requestNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
}

export async function getAppListenerState(): Promise<AppListenerState> {
  return AppListenerModule.getState();
}

export async function listInstalledApps(): Promise<InstalledApp[]> {
  return AppListenerModule.listApps();
}

export async function startAppListening(packageName: string): Promise<void> {
  await AppListenerModule.startListening(packageName);
}

export async function stopAppListening(): Promise<void> {
  await AppListenerModule.stopListening();
}

export async function listAppRecordings(): Promise<AppRecording[]> {
  return AppListenerModule.listRecordings();
}

export async function deleteAppRecording(fileName: string): Promise<void> {
  await AppListenerModule.deleteRecording(fileName);
}

export function subscribeToAppListenerUpdates(onUpdate: () => void): () => void {
  const sub = DeviceEventEmitter.addListener('AppListenerUpdate', onUpdate);
  return () => sub.remove();
}
