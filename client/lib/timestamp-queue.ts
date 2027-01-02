import type { YoutubeQueueTimestamp } from "@/lib/api/youtube-watch-videos";

export interface QueueItem {
  videoId: number;
  youtubeId: string;
  videoTitle: string;
  timestampId: number;
  name: string;
  start: number;
  end: number | null;
}

interface QueueVideo {
  id: number;
  name: string;
  youtube_video_id: string;
}

export function buildQueue(videos: QueueVideo[], timestamps: YoutubeQueueTimestamp[]): QueueItem[] {
  return videos.flatMap((video) => {
    const cues = timestamps
      .filter((row) => row.video_id === video.id)
      .flatMap((row) => row.seconds_list.map((start) => ({ row, start })))
      .sort((a, b) => a.start - b.start || a.row.id - b.row.id);
    return cues.map(({ row, start }) => ({
      videoId: video.id,
      youtubeId: video.youtube_video_id,
      videoTitle: video.name,
      timestampId: row.id,
      name: row.name,
      start,
      end:
        row.end_seconds !== null && row.end_seconds > start
          ? row.end_seconds
          : cues.find((cue) => cue.start > start)?.start ?? null,
    }));
  });
}
