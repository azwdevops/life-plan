import TrackPlayer, { Event, RepeatMode, State } from 'react-native-track-player';
import { ensureTrackPlayerSetup, isTrackPlayerSetUp } from './trackPlayerSetup';

export async function loadAndPlayBeat(uri: string, fileName: string, speed: number): Promise<void> {
  await ensureTrackPlayerSetup();
  await TrackPlayer.reset();
  await TrackPlayer.add({ id: uri, url: uri, title: fileName });
  await TrackPlayer.setRepeatMode(RepeatMode.Track);
  await TrackPlayer.setRate(speed);
  await TrackPlayer.play();
}

export async function setBeatRate(speed: number): Promise<void> {
  if (!isTrackPlayerSetUp()) return;
  await TrackPlayer.setRate(speed);
}

export async function toggleBeatPlayPause(): Promise<void> {
  if (!isTrackPlayerSetUp()) return;
  const { state } = await TrackPlayer.getPlaybackState();
  if (state === State.Playing) {
    await TrackPlayer.pause();
  } else {
    await TrackPlayer.play();
  }
}

// Pauses and rewinds to the start, but keeps the track loaded (matches the
// original LMMS player's Stop button) - use clearBeat() to actually drop the
// loaded media, e.g. when switching to a different beats folder.
export async function stopBeat(): Promise<void> {
  if (!isTrackPlayerSetUp()) return;
  await TrackPlayer.pause();
  await TrackPlayer.seekTo(0);
}

export async function clearBeat(): Promise<void> {
  if (!isTrackPlayerSetUp()) return;
  await TrackPlayer.reset();
}

export function subscribeToBeatPlaybackState(onState: (isPlaying: boolean) => void): () => void {
  const sub = TrackPlayer.addEventListener(Event.PlaybackState, e => onState(e.state === State.Playing));
  return () => sub.remove();
}

export function subscribeToBeatPlaybackErrors(onError: (message: string) => void): () => void {
  const sub1 = TrackPlayer.addEventListener(Event.PlaybackError, e => {
    onError(`Playback error (${e.code}): ${e.message}`);
  });
  const sub2 = TrackPlayer.addEventListener(Event.PlayerError, e => {
    onError(`Player error (${e.code}): ${e.message}`);
  });
  return () => {
    sub1.remove();
    sub2.remove();
  };
}
