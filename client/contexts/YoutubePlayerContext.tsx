"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useSaveYoutubeWatchPosition } from "@/lib/hooks/use-youtube-watch-videos";
import { useSaveYoutubeVideoPosition } from "@/lib/hooks/use-youtube-media";
import type { YoutubePlayerHandle } from "@/components/music-business/YoutubePlayer";

export type PlayerScope = "watch" | "media";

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
  skipBy: (seconds: number) => void;
  getCurrentTime: () => number;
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
  const [playback, setPlaybackState] = useState<PlaybackValue>({ playbackSec: 0, durationSec: 0 });
  const sessionRef = useRef<PlayerSession | null>(null);
  const nonceRef = useRef(0);
  const handleRef = useRef<YoutubePlayerHandle | null>(null);
  const playerReadyRef = useRef(false);

  const commitSession = useCallback((next: PlayerSession | null) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  const setPlayback = useCallback((seconds: number, duration: number) => {
    const sec = Math.floor(seconds);
    const dur = Math.floor(duration);
    setPlaybackState((prev) =>
      prev.playbackSec === sec && prev.durationSec === dur ? prev : { playbackSec: sec, durationSec: dur }
    );
  }, []);

  const savePositionNow = useCallback(() => {
    const current = sessionRef.current;
    if (!current || !playerReadyRef.current) return;
    const seconds = handleRef.current?.getCurrentTime();
    if (typeof seconds === "number" && Number.isFinite(seconds)) {
      if (current.scope === "watch") saveWatchPosition({ id: current.id, seconds });
      else saveMediaPosition({ id: current.id, seconds });
    }
  }, [saveWatchPosition, saveMediaPosition]);

  const play = useCallback(
    (input: PlayInput) => {
      const previous = sessionRef.current;
      if (previous && (previous.scope !== input.scope || previous.id !== input.id)) {
        savePositionNow();
      }
      playerReadyRef.current = false;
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

  const seekAndPlay = useCallback((seconds: number) => handleRef.current?.seekAndPlay(seconds), []);
  const skipBy = useCallback((seconds: number) => handleRef.current?.skipBy(seconds), []);
  const getCurrentTime = useCallback(() => handleRef.current?.getCurrentTime() ?? 0, []);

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
      skipBy,
      getCurrentTime,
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
      skipBy,
      getCurrentTime,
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
