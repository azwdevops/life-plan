"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { useYoutubePlayer } from "@/contexts/YoutubePlayerContext";
import { useSaveYoutubeWatchPosition } from "@/lib/hooks/use-youtube-watch-videos";
import { toWatchedPercent } from "@/lib/api/youtube-watch-videos";
import { getYoutubeWatchVideo } from "@/lib/api/youtube-watch-videos";
import { fetchYoutubeVideo } from "@/lib/api/youtube-media";
import { useSaveYoutubeVideoPosition } from "@/lib/hooks/use-youtube-media";
import { useAuth } from "@/lib/hooks/use-auth";
import { YoutubePlayer } from "./YoutubePlayer";

const PLAYER_STATE_ENDED = 0;
const PLAYER_STATE_PLAYING = 1;
const PLAYER_STATE_PAUSED = 2;
const POSITION_KEY = "ytMiniPlayerPos";
const MINI_MARGIN = 16;

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface Pos {
  x: number;
  y: number;
}

function clampPos(x: number, y: number, width: number, height: number): Pos {
  const maxX = Math.max(0, window.innerWidth - width);
  const maxY = Math.max(0, window.innerHeight - height);
  return { x: Math.min(Math.max(0, x), maxX), y: Math.min(Math.max(0, y), maxY) };
}

export function GlobalYoutubePlayer() {
  const {
    session,
    slotElement,
    handleRef,
    playerReadyRef,
    setPlayback,
    requestClose,
    confirmClose,
    cancelClose,
    confirmCloseOpen,
    expand,
    handleVideoEnded,
    setIsPlaying,
  } = useYoutubePlayer();
  const { token } = useAuth();
  const { mutate: saveWatchPosition } = useSaveYoutubeWatchPosition();
  const { mutate: saveMediaPosition } = useSaveYoutubeVideoPosition();
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const miniPosRef = useRef<Pos | null>(null);
  const timeRef = useRef(0);
  const durationRef = useRef(0);
  const [mounted, setMounted] = useState(false);
  const [rect, setRect] = useState<Rect | null>(null);
  const [miniPos, setMiniPos] = useState<Pos | null>(null);
  const [loadedVideo, setLoadedVideo] = useState<{ nonce: number; youtubeId: string; resume: number } | null>(null);
  const [failedNonce, setFailedNonce] = useState<number | null>(null);

  const sessionNonce = session?.nonce ?? null;

  useEffect(() => {
    timeRef.current = 0;
    durationRef.current = 0;
  }, [sessionNonce]);
  const sessionScope = session?.scope ?? null;
  const sessionId = session?.id ?? null;

  useEffect(() => {
    setMounted(true);
    try {
      const raw = localStorage.getItem(POSITION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Pos;
        if (typeof parsed.x === "number" && typeof parsed.y === "number") {
          const width = Math.min(288, window.innerWidth * 0.7);
          const next = clampPos(parsed.x, parsed.y, width, (width * 9) / 16 + 32);
          miniPosRef.current = next;
          setMiniPos(next);
        }
      }
    } catch {
      localStorage.removeItem(POSITION_KEY);
    }
  }, []);

  useEffect(() => {
    if (sessionScope === null || sessionId === null || sessionNonce === null || !token) return;
    let cancelled = false;
    const request =
      sessionScope === "watch"
        ? getYoutubeWatchVideo(token, sessionId).then((video) => ({
            youtubeId: video.youtube_video_id,
            resume: video.resume_seconds,
          }))
        : fetchYoutubeVideo(token, sessionId).then((video) => {
            if (!video.youtube_id) throw new Error("Video has no YouTube id");
            return { youtubeId: video.youtube_id, resume: video.resume_seconds };
          });
    request
      .then((video) => {
        if (cancelled) return;
        setFailedNonce(null);
        setLoadedVideo({ nonce: sessionNonce, ...video });
      })
      .catch(() => {
        if (!cancelled) setFailedNonce(sessionNonce);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionScope, sessionId, sessionNonce, token]);

  useEffect(() => {
    if (!slotElement || !session) {
      setRect(null);
      return;
    }
    let frame = 0;
    const tick = () => {
      const r = slotElement.getBoundingClientRect();
      setRect((prev) =>
        prev && prev.top === r.top && prev.left === r.left && prev.width === r.width && prev.height === r.height
          ? prev
          : { top: r.top, left: r.left, width: r.width, height: r.height }
      );
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [slotElement, session]);

  useEffect(() => {
    const onResize = () => {
      const current = miniPosRef.current;
      const el = containerRef.current;
      if (!current || !el) return;
      const next = clampPos(current.x, current.y, el.offsetWidth, el.offsetHeight);
      miniPosRef.current = next;
      setMiniPos(next);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const onHandlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    const el = containerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    dragRef.current = { startX: event.clientX, startY: event.clientY, originX: r.left, originY: r.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const onHandlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = containerRef.current;
    if (!drag || !el) return;
    const next = clampPos(
      drag.originX + event.clientX - drag.startX,
      drag.originY + event.clientY - drag.startY,
      el.offsetWidth,
      el.offsetHeight
    );
    miniPosRef.current = next;
    setMiniPos(next);
  }, []);

  const onHandlePointerUp = useCallback(() => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (miniPosRef.current) {
      localStorage.setItem(POSITION_KEY, JSON.stringify(miniPosRef.current));
    }
  }, []);

  if (!mounted || !session) return null;

  const playable =
    loadedVideo && loadedVideo.nonce === session.nonce
      ? { youtubeId: loadedVideo.youtubeId, start: loadedVideo.resume }
      : null;

  const isInline = slotElement !== null;
  const loadFailed = failedNonce === session.nonce && !playable;

  const containerClass = isInline
    ? "fixed z-30 flex flex-col overflow-hidden rounded-lg bg-black"
    : "fixed z-[60] flex flex-col overflow-hidden rounded-lg border border-zinc-600 bg-zinc-900 shadow-2xl";

  const containerStyle: React.CSSProperties = isInline
    ? rect
      ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
      : { visibility: "hidden", top: 0, left: 0, width: 0, height: 0 }
    : {
        width: "min(18rem, 70vw)",
        ...(miniPos ? { left: miniPos.x, top: miniPos.y } : { right: MINI_MARGIN, bottom: MINI_MARGIN }),
      };

  return (
    <>
      <div ref={containerRef} className={containerClass} style={containerStyle}>
        {!isInline && (
          <div
            onPointerDown={onHandlePointerDown}
            onPointerMove={onHandlePointerMove}
            onPointerUp={onHandlePointerUp}
            onPointerCancel={onHandlePointerUp}
            style={{ touchAction: "none" }}
            className="flex h-8 shrink-0 cursor-grab items-center gap-1 bg-zinc-800 pl-2 pr-1 text-zinc-100 active:cursor-grabbing"
          >
            <span className="min-w-0 flex-1 truncate text-xs font-medium" title={session.title}>
              {session.title}
            </span>
            <button
              type="button"
              onClick={expand}
              aria-label="Open the video page"
              title="Open the video page"
              className="rounded p-1 text-zinc-300 hover:bg-zinc-700 hover:text-white"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
              </svg>
            </button>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close video"
              title="Close video"
              className="rounded p-1 text-zinc-300 hover:bg-zinc-700 hover:text-white"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}
        <div className={isInline ? "min-h-0 flex-1" : "aspect-video w-full"}>
          {playable ? (
            <YoutubePlayer
              key={session.nonce}
              ref={handleRef}
              videoId={playable.youtubeId}
              startSeconds={playable.start}
              autoplay
              onReady={() => {
                playerReadyRef.current = true;
              }}
              onTimeUpdate={(seconds) => {
                timeRef.current = seconds;
                setPlayback(seconds, durationRef.current);
              }}
              onDurationChange={(duration) => {
                durationRef.current = duration;
                setPlayback(timeRef.current, duration);
              }}
              onPlayerStateChange={(state, seconds) => {
                if (state === PLAYER_STATE_PLAYING) setIsPlaying(true);
                else if (state === PLAYER_STATE_PAUSED || state === PLAYER_STATE_ENDED) setIsPlaying(false);
                if (state === PLAYER_STATE_ENDED && handleVideoEnded()) return;
                if (state !== PLAYER_STATE_PAUSED && state !== PLAYER_STATE_ENDED) return;
                const ended = state === PLAYER_STATE_ENDED;
                const position = { id: session.id, seconds: ended ? 0 : seconds };
                if (session.scope === "watch") {
                  const percent = ended ? 100 : toWatchedPercent(seconds, durationRef.current);
                  saveWatchPosition({ ...position, percent });
                } else {
                  saveMediaPosition(position);
                }
              }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-zinc-400">
              {loadFailed ? "Could not load the video." : "Loading..."}
            </div>
          )}
        </div>
      </div>

      <Dialog isOpen={confirmCloseOpen} onClose={cancelClose} title="Close video?" size="sm" variant="danger">
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Close &quot;{session.title}&quot;?
          {" Your current position will be saved."}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={cancelClose}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmClose}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700"
          >
            Close video
          </button>
        </div>
      </Dialog>
    </>
  );
}
