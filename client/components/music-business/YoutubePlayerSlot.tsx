"use client";

import { useEffect, useRef } from "react";
import { useYoutubePlayer, type PlayerScope } from "@/contexts/YoutubePlayerContext";

interface Props {
  scope: PlayerScope;
  id: number;
  className?: string;
}

export function YoutubePlayerSlot({ scope, id, className = "aspect-video w-full overflow-hidden rounded-lg bg-black" }: Props) {
  const { session, registerSlot } = useYoutubePlayer();
  const ref = useRef<HTMLDivElement>(null);
  const matches = session?.scope === scope && session.id === id;

  useEffect(() => {
    if (!matches) return;
    registerSlot(ref.current);
    return () => registerSlot(null);
  }, [matches, registerSlot]);

  return <div ref={ref} className={className} />;
}
