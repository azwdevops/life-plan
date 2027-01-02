"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement,
        options: {
          videoId: string;
          playerVars?: { start?: number; autoplay?: 0 | 1; playsinline?: 0 | 1 };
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
  pauseVideo: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  destroy: () => void;
}

export interface YoutubePlayerHandle {
  seekAndPlay: (seconds: number) => void;
  loadVideo: (videoId: string, startSeconds: number) => void;
  skipBy: (seconds: number) => void;
  pause: () => void;
  resume: () => void;
  seek: (seconds: number) => void;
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
  startSeconds?: number;
  autoplay?: boolean;
  onPlayerStateChange?: (state: number, seconds: number) => void;
}

export const YoutubePlayer = forwardRef<YoutubePlayerHandle, Props>(function YoutubePlayer(
  { videoId, onReady, onTimeUpdate, onDurationChange, startSeconds, autoplay, onPlayerStateChange },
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
      loadVideo: (nextVideoId: string, start: number) => {
        playerRef.current?.loadVideoById({ videoId: nextVideoId, startSeconds: Math.max(0, start) });
      },
      pause: () => {
        playerRef.current?.pauseVideo();
      },
      resume: () => {
        playerRef.current?.playVideo();
      },
      seek: (seconds: number) => {
        playerRef.current?.seekTo(Math.max(0, seconds), true);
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
    const host = containerRef.current;
    const mount = document.createElement("div");
    mount.className = "h-full w-full";
    host?.appendChild(mount);

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !window.YT) return;
      playerRef.current = new window.YT.Player(mount, {
        videoId,
        playerVars: {
          playsinline: 1,
          ...(startSeconds && startSeconds > 0 ? { start: Math.floor(startSeconds) } : {}),
          ...(autoplay ? { autoplay: 1 as const } : {}),
        },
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
          onStateChange: (event) => {
            const player = playerRef.current;
            if (!player) return;
            const seconds = player.getCurrentTime();
            onTimeUpdate?.(seconds);
            onPlayerStateChange?.(event.data, seconds);
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
      playerRef.current?.destroy();
      playerRef.current = null;
      host?.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  return <div ref={containerRef} className="h-full w-full" />;
});
