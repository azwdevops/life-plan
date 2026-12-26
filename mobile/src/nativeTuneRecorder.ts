import { NativeModules } from 'react-native';

const NATIVE_MISSING_MESSAGE =
  'Tune recording needs a native rebuild. Run "npm run android" from mobile/ and open the dev app.';

function nativeModule() {
  const module = NativeModules.TuneRecorderModule;
  if (!module) throw new Error(NATIVE_MISSING_MESSAGE);
  return module;
}

export interface RecordedTuneFile {
  fileName: string;
  path: string;
  createdAtMillis: number;
  durationSeconds: number;
}

export async function startTuneRecording(): Promise<void> {
  await nativeModule().start();
}

export async function pauseTuneRecording(): Promise<void> {
  await nativeModule().pause();
}

export async function resumeTuneRecording(): Promise<void> {
  await nativeModule().resume();
}

export async function stopTuneRecording(): Promise<RecordedTuneFile> {
  return nativeModule().stop();
}

export async function getTuneAmplitude(): Promise<number> {
  return nativeModule().getAmplitude();
}

export async function cancelTuneRecording(): Promise<void> {
  await nativeModule().cancel();
}

export async function deleteTuneFile(fileName: string): Promise<void> {
  await nativeModule().deleteTune(fileName);
}
