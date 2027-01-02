"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useSaveYoutubeWatchPosition } from "@/lib/hooks/use-youtube-watch-videos";
import { toWatchedPercent } from "@/lib/api/youtube-watch-videos";
import type { QueueItem } from "@/lib/timestamp-queue";
import type { YoutubePlayerHandle } from "@/components/music-business/YoutubePlayer";

export type LoopMode = "off" | "once" | "infinite";

interface Segment {
  start: number;
  end: number | null;
  replaysLeft: number;
  cooldownUntil: number;
}

const SEGMENT_POLL_MS = 100;
const SEGMENT_OVERSHOOT_SECONDS = 2;
const SEGMENT_COOLDOWN_MS = 700;
const QUEUE_START_TOLERANCE_SECONDS = 2;

export interface PlayQueue {
  items: QueueItem[];
  index: number;
  repeat: boolean;
}

function replaysFor(loop: LoopMode): number {
  if (loop === "once") return 1;
  if (loop === "infinite") return Number.POSITIVE_INFINITY;
  return 0;
}

export interface PlayerSession {
  id: number;
  title: string;
  homePath: string;
  nonce: number;
  initial: { youtubeId: string; start: number } | null;
}

export interface PlayInput {
  id: number;
  title: string;
}

interface PlayerContextValue {
  session: PlayerSession | null;
  slotElement: HTMLElement | null;
  registerSlot: (element: HTMLElement | null) => void;
  play: (input: PlayInput) => void;
  requestClose: () => void;
  closeNow: () => void;
  confirmClose: () => void;
  cancelClose: () => void;
  confirmCloseOpen: boolean;
  expand: () => void;
  handleRef: MutableRefObject<YoutubePlayerHandle | null>;
  playerReadyRef: MutableRefObject<boolean>;
  seekAndPlay: (seconds: number) => void;
  playSegment: (start: number, end: number | null, loop: LoopMode) => void;
  setSegmentLoop: (loop: LoopMode) => void;
  handleVideoEnded: () => boolean;
  skipBy: (seconds: number) => void;
  getCurrentTime: () => number;
  pausePlayback: () => void;
  resumePlayback: () => void;
  stopPlayback: (seconds: number) => void;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  setPlayback: (seconds: number, duration: number) => void;
  savePositionNow: () => void;
  recordPosition: (seconds: number, ended: boolean) => void;
  queue: PlayQueue | null;
  startQueue: (items: QueueItem[]) => void;
  stepQueue: (delta: number) => void;
  toggleQueueRepeat: () => void;
}

interface PlaybackValue {
  playbackSec: number;
  durationSec: number;
}

const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);
const PlaybackContext = createContext<PlaybackValue>({ playbackSec: 0, durationSec: 0 });

export function YoutubePlayerProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { mutate: saveWatchPosition } = useSaveYoutubeWatchPosition();
  const [session, setSession] = useState<PlayerSession | null>(null);
  const [slotElement, setSlotElement] = useState<HTMLElement | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playback, setPlaybackState] = useState<PlaybackValue>({ playbackSec: 0, durationSec: 0 });
  const sessionRef = useRef<PlayerSession | null>(null);
  const nonceRef = useRef(0);
  const handleRef = useRef<YoutubePlayerHandle | null>(null);
  const playerReadyRef = useRef(false);
  const segmentRef = useRef<Segment | null>(null);
  const durationRef = useRef(0);
  const [queue, setQueue] = useState<PlayQueue | null>(null);
  const queueRef = useRef<PlayQueue | null>(null);
  const queueProgressRef = useRef({ armed: false, done: false });
  const loadedYoutubeIdRef = useRef<string | null>(null);

  const commitQueue = useCallback((next: PlayQueue | null) => {
    queueRef.current = next;
    setQueue(next);
  }, []);

  const commitSession = useCallback((next: PlayerSession | null) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  const setPlayback = useCallback((seconds: number, duration: number) => {
    const sec = Math.floor(seconds);
    const dur = Math.floor(duration);
    durationRef.current = duration;
    setPlaybackState((prev) =>
      prev.playbackSec === sec && prev.durationSec === dur ? prev : { playbackSec: sec, durationSec: dur }
    );
  }, []);

  const savePositionNow = useCallback(() => {
    const current = sessionRef.current;
    if (!current || !playerReadyRef.current || queueRef.current) return;
    const seconds = handleRef.current?.getCurrentTime();
    if (typeof seconds === "number" && Number.isFinite(seconds)) {
      saveWatchPosition({ id: current.id, seconds, percent: toWatchedPercent(seconds, durationRef.current) });
    }
  }, [saveWatchPosition]);

  const openSession = useCallback(
    (input: PlayInput, initial: PlayerSession["initial"]) => {
      playerReadyRef.current = false;
      segmentRef.current = null;
      setIsPlaying(false);
      nonceRef.current += 1;
      setPlayback(0, 0);
      commitSession({
        id: input.id,
        title: input.title,
        homePath: `${window.location.pathname}${window.location.search}`,
        nonce: nonceRef.current,
        initial,
      });
    },
    [commitSession, setPlayback]
  );

  const play = useCallback(
    (input: PlayInput) => {
      const previous = sessionRef.current;
      if (previous && previous.id !== input.id) {
        savePositionNow();
      }
      commitQueue(null);
      openSession(input, null);
    },
    [commitQueue, openSession, savePositionNow]
  );

  const showQueueItem = useCallback(
    (next: PlayQueue) => {
      const item = next.items[next.index];
      const current = sessionRef.current;
      const handle = handleRef.current;
      commitQueue(next);
      segmentRef.current = null;
      queueProgressRef.current = { armed: false, done: false };
      if (!current || !handle || !playerReadyRef.current) {
        loadedYoutubeIdRef.current = item.youtubeId;
        openSession({ id: item.videoId, title: item.videoTitle }, { youtubeId: item.youtubeId, start: item.start });
        return;
      }
      commitSession({ ...current, id: item.videoId, title: item.videoTitle });
      if (loadedYoutubeIdRef.current === item.youtubeId) handle.seekAndPlay(item.start);
      else {
        loadedYoutubeIdRef.current = item.youtubeId;
        handle.loadVideo(item.youtubeId, item.start);
      }
    },
    [commitQueue, commitSession, openSession]
  );

  const startQueue = useCallback(
    (items: QueueItem[]) => {
      if (items.length === 0) return;
      savePositionNow();
      playerReadyRef.current = false;
      showQueueItem({ items, index: 0, repeat: queueRef.current?.repeat ?? false });
    },
    [savePositionNow, showQueueItem]
  );

  const stepQueue = useCallback(
    (delta: number) => {
      const current = queueRef.current;
      if (!current) return;
      const length = current.items.length;
      let index = current.index + delta;
      if (current.repeat) index = (index + length) % length;
      if (index < 0 || index >= length) return;
      showQueueItem({ ...current, index });
    },
    [showQueueItem]
  );

  const toggleQueueRepeat = useCallback(() => {
    const current = queueRef.current;
    if (current) commitQueue({ ...current, repeat: !current.repeat });
  }, [commitQueue]);

  const finishQueueItem = useCallback(() => {
    const current = queueRef.current;
    if (!current) return;
    if (current.repeat || current.index < current.items.length - 1) {
      stepQueue(1);
      return;
    }
    queueProgressRef.current = { armed: false, done: true };
    handleRef.current?.pause();
  }, [stepQueue]);

  const recordPosition = useCallback(
    (seconds: number, ended: boolean) => {
      const current = sessionRef.current;
      if (!current || queueRef.current) return;
      saveWatchPosition({
        id: current.id,
        seconds: ended ? 0 : seconds,
        percent: ended ? 100 : toWatchedPercent(seconds, durationRef.current),
      });
    },
    [saveWatchPosition]
  );

  const closeNow = useCallback(() => {
    playerReadyRef.current = false;
    segmentRef.current = null;
    setIsPlaying(false);
    setConfirmCloseOpen(false);
    setPlayback(0, 0);
    commitQueue(null);
    commitSession(null);
  }, [commitQueue, commitSession, setPlayback]);

  const confirmClose = useCallback(() => {
    savePositionNow();
    closeNow();
  }, [closeNow, savePositionNow]);

  const requestClose = useCallback(() => setConfirmCloseOpen(true), []);
  const cancelClose = useCallback(() => setConfirmCloseOpen(false), []);

  const expand = useCallback(() => {
    const current = sessionRef.current;
    if (current) router.push(current.homePath);
  }, [router]);

  const seekAndPlay = useCallback(
    (seconds: number) => {
      commitQueue(null);
      segmentRef.current = null;
      handleRef.current?.seekAndPlay(seconds);
    },
    [commitQueue]
  );

  const playSegment = useCallback((start: number, end: number | null, loop: LoopMode) => {
    segmentRef.current = {
      start,
      end,
      replaysLeft: replaysFor(loop),
      cooldownUntil: Date.now() + SEGMENT_COOLDOWN_MS,
    };
    commitQueue(null);
    handleRef.current?.seekAndPlay(start);
  }, [commitQueue]);

  const setSegmentLoop = useCallback((loop: LoopMode) => {
    const segment = segmentRef.current;
    if (segment) segment.replaysLeft = replaysFor(loop);
  }, []);

  const handleVideoEnded = useCallback(() => {
    if (queueRef.current) {
      if (queueProgressRef.current.armed) finishQueueItem();
      return true;
    }
    const segment = segmentRef.current;
    if (!segment) return false;
    if (segment.replaysLeft > 0) {
      segment.replaysLeft -= 1;
      segment.cooldownUntil = Date.now() + SEGMENT_COOLDOWN_MS;
      handleRef.current?.seekAndPlay(segment.start);
      return true;
    }
    segmentRef.current = null;
    return false;
  }, [finishQueueItem]);

  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => {
      const segment = segmentRef.current;
      const handle = handleRef.current;
      const active = queueRef.current;
      if (active) {
        const progress = queueProgressRef.current;
        if (progress.done || !handle || !playerReadyRef.current) return;
        const { start, end } = active.items[active.index];
        const time = handle.getCurrentTime();
        if (!progress.armed) {
          progress.armed = time >= start - QUEUE_START_TOLERANCE_SECONDS && (end === null || time < end);
        } else if (end !== null && time >= end) {
          finishQueueItem();
        }
        return;
      }
      if (!segment || segment.end === null || !handle || Date.now() < segment.cooldownUntil) return;
      const time = handle.getCurrentTime();
      if (time < segment.end) return;
      if (time >= segment.end + SEGMENT_OVERSHOOT_SECONDS) {
        segmentRef.current = null;
        return;
      }
      if (segment.replaysLeft > 0) {
        segment.replaysLeft -= 1;
        segment.cooldownUntil = Date.now() + SEGMENT_COOLDOWN_MS;
        handle.seekAndPlay(segment.start);
        return;
      }
      segmentRef.current = null;
      handle.pause();
    }, SEGMENT_POLL_MS);
    return () => window.clearInterval(timer);
  }, [session, finishQueueItem]);
  const skipBy = useCallback((seconds: number) => handleRef.current?.skipBy(seconds), []);
  const getCurrentTime = useCallback(() => handleRef.current?.getCurrentTime() ?? 0, []);
  const pausePlayback = useCallback(() => handleRef.current?.pause(), []);
  const resumePlayback = useCallback(() => handleRef.current?.resume(), []);
  const stopPlayback = useCallback((seconds: number) => {
    commitQueue(null);
    segmentRef.current = null;
    handleRef.current?.pause();
    handleRef.current?.seek(seconds);
    setIsPlaying(false);
  }, [commitQueue]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      session,
      slotElement,
      registerSlot: setSlotElement,
      play,
      requestClose,
      closeNow,
      confirmClose,
      cancelClose,
      confirmCloseOpen,
      expand,
      handleRef,
      playerReadyRef,
      seekAndPlay,
      playSegment,
      setSegmentLoop,
      handleVideoEnded,
      skipBy,
      getCurrentTime,
      pausePlayback,
      resumePlayback,
      stopPlayback,
      isPlaying,
      setIsPlaying,
      setPlayback,
      savePositionNow,
      recordPosition,
      queue,
      startQueue,
      stepQueue,
      toggleQueueRepeat,
    }),
    [
      session,
      slotElement,
      play,
      requestClose,
      closeNow,
      confirmClose,
      cancelClose,
      confirmCloseOpen,
      expand,
      seekAndPlay,
      playSegment,
      setSegmentLoop,
      handleVideoEnded,
      skipBy,
      getCurrentTime,
      pausePlayback,
      resumePlayback,
      stopPlayback,
      isPlaying,
      setPlayback,
      savePositionNow,
      recordPosition,
      queue,
      startQueue,
      stepQueue,
      toggleQueueRepeat,
    ]
  );

  return (
    <PlayerContext.Provider value={value}>
      <PlaybackContext.Provider value={playback}>{children}</PlaybackContext.Provider>
    </PlayerContext.Provider>
  );
}

export function useYoutubePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error("useYoutubePlayer must be used within a YoutubePlayerProvider");
  }
  return context;
}

export function useYoutubePlayback(): PlaybackValue {
  return useContext(PlaybackContext);
}
