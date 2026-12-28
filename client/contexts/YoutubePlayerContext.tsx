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
import { useSaveYoutubeVideoPosition } from "@/lib/hooks/use-youtube-media";
import type { YoutubePlayerHandle } from "@/components/music-business/YoutubePlayer";

export type PlayerScope = "watch" | "media";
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

function replaysFor(loop: LoopMode): number {
  if (loop === "once") return 1;
  if (loop === "infinite") return Number.POSITIVE_INFINITY;
  return 0;
}

export interface PlayerSession {
  scope: PlayerScope;
  id: number;
  title: string;
  youtubeId: string | null;
  homePath: string;
  nonce: number;
}

export interface PlayInput {
  scope: PlayerScope;
  id: number;
  title: string;
  youtubeId?: string | null;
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
  const { mutate: saveMediaPosition } = useSaveYoutubeVideoPosition();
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
    if (!current || !playerReadyRef.current) return;
    const seconds = handleRef.current?.getCurrentTime();
    if (typeof seconds === "number" && Number.isFinite(seconds)) {
      if (current.scope === "watch") {
        saveWatchPosition({ id: current.id, seconds, percent: toWatchedPercent(seconds, durationRef.current) });
      } else saveMediaPosition({ id: current.id, seconds });
    }
  }, [saveWatchPosition, saveMediaPosition]);

  const play = useCallback(
    (input: PlayInput) => {
      const previous = sessionRef.current;
      if (previous && (previous.scope !== input.scope || previous.id !== input.id)) {
        savePositionNow();
      }
      playerReadyRef.current = false;
      segmentRef.current = null;
      setIsPlaying(false);
      nonceRef.current += 1;
      setPlayback(0, 0);
      commitSession({
        scope: input.scope,
        id: input.id,
        title: input.title,
        youtubeId: input.youtubeId ?? null,
        homePath: `${window.location.pathname}${window.location.search}`,
        nonce: nonceRef.current,
      });
    },
    [commitSession, savePositionNow, setPlayback]
  );

  const closeNow = useCallback(() => {
    playerReadyRef.current = false;
    segmentRef.current = null;
    setIsPlaying(false);
    setConfirmCloseOpen(false);
    setPlayback(0, 0);
    commitSession(null);
  }, [commitSession, setPlayback]);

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

  const seekAndPlay = useCallback((seconds: number) => {
    segmentRef.current = null;
    handleRef.current?.seekAndPlay(seconds);
  }, []);

  const playSegment = useCallback((start: number, end: number | null, loop: LoopMode) => {
    segmentRef.current = {
      start,
      end,
      replaysLeft: replaysFor(loop),
      cooldownUntil: Date.now() + SEGMENT_COOLDOWN_MS,
    };
    handleRef.current?.seekAndPlay(start);
  }, []);

  const setSegmentLoop = useCallback((loop: LoopMode) => {
    const segment = segmentRef.current;
    if (segment) segment.replaysLeft = replaysFor(loop);
  }, []);

  const handleVideoEnded = useCallback(() => {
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
  }, []);

  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => {
      const segment = segmentRef.current;
      const handle = handleRef.current;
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
  }, [session]);
  const skipBy = useCallback((seconds: number) => handleRef.current?.skipBy(seconds), []);
  const getCurrentTime = useCallback(() => handleRef.current?.getCurrentTime() ?? 0, []);
  const pausePlayback = useCallback(() => handleRef.current?.pause(), []);
  const resumePlayback = useCallback(() => handleRef.current?.resume(), []);
  const stopPlayback = useCallback((seconds: number) => {
    segmentRef.current = null;
    handleRef.current?.pause();
    handleRef.current?.seek(seconds);
    setIsPlaying(false);
  }, []);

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
