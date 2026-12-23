"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement,
        options: {
          videoId: string;
          events: {
            onReady: () => void;
            onStateChange: (event: { data: number }) => void;
          };
        }
      ) => YouTubePlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YouTubePlayerInstance {
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

export interface AzwLyricsYouTubePlayerHandle {
  seekAndPlay: (seconds: number) => void;
  skipBy: (seconds: number) => void;
  getCurrentTime: () => number;
}

let apiLoadPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.body.appendChild(script);
  });
  return apiLoadPromise;
}

interface Props {
  videoId: string;
  onReady?: () => void;
  onTimeUpdate?: (seconds: number) => void;
  onDurationChange?: (seconds: number) => void;
}

export const AzwLyricsYouTubePlayer = forwardRef<AzwLyricsYouTubePlayerHandle, Props>(function AzwLyricsYouTubePlayer(
  { videoId, onReady, onTimeUpdate, onDurationChange },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      seekAndPlay: (seconds: number) => {
        playerRef.current?.seekTo(Math.max(0, seconds), true);
        playerRef.current?.playVideo();
      },
      skipBy: (deltaSeconds: number) => {
        const player = playerRef.current;
        if (!player) return;
        const next = Math.max(0, player.getCurrentTime() + deltaSeconds);
        player.seekTo(next, true);
      },
      getCurrentTime: () => playerRef.current?.getCurrentTime() ?? 0,
    }),
    []
  );

  useEffect(() => {
    let cancelled = false;

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !containerRef.current || !window.YT) return;
      playerRef.current = new window.YT.Player(containerRef.current, {
        videoId,
        events: {
          onReady: () => {
            onReady?.();
            pollRef.current = setInterval(() => {
              const player = playerRef.current;
              if (!player) return;
              onTimeUpdate?.(player.getCurrentTime());
              onDurationChange?.(player.getDuration());
            }, 500);
          },
          onStateChange: () => {
            const player = playerRef.current;
            if (player) onTimeUpdate?.(player.getCurrentTime());
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
      playerRef.current?.destroy();
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  return <div ref={containerRef} className="h-full w-full" />;
});
