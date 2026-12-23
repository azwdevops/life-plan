"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AzwLyricsActionsMenu } from "@/components/azw-lyrics/AzwLyricsActionsMenu";
import { Dialog } from "@/components/Dialog";
import { RightDrawer } from "@/components/RightDrawer";
import { SearchableSelect } from "@/components/SearchableSelect";
import { useAuth } from "@/lib/hooks/use-auth";
import { getYoutubeAccounts, youtubeChannelName, type YoutubeChannel } from "@/lib/api/youtube";
import {
  createPromotion,
  createPromotionType,
  deletePromotion,
  deletePromotionType,
  getChannelPromotedIn,
  getPromotionAllVideos,
  getPromotionChannelVideos,
  getPromotionTypes,
  getVideoPromotions,
  syncPromotionChannelVideos,
  updatePromotionType,
  type PromotedIn,
  type Promotion,
  type PromotionVideo,
} from "@/lib/api/youtube-promotion";

const SELECTED_CHANNEL_STORAGE_KEY = "youtube-promotion-channel";

type TargetKind = "video" | "channel" | "url";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";
const iconButtonClass =
  "flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-zinc-300 px-2.5 text-sm text-blue-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:text-blue-400 dark:hover:bg-zinc-800";
const primaryButtonClass =
  "rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60";

function extractYoutubeId(raw: string): string | null {
  const value = raw.trim();
  const match = value.match(
    /(?:v=|youtu\.be\/|shorts\/|live\/|embed\/|channel\/)(UC[A-Za-z0-9_-]{22}|[A-Za-z0-9_-]{11})/
  );
  if (match) return match[1];
  return /^[A-Za-z0-9_-]{11}$/.test(value) ? value : null;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function Thumb({ src, className = "h-12 w-20" }: { src: string | null; className?: string }) {
  if (!src) {
    return <div className={`${className} shrink-0 rounded bg-zinc-200 dark:bg-zinc-700`} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${className} shrink-0 rounded object-cover`} />
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
      {children}
    </span>
  );
}

function SyncIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      className={`h-4 w-4 ${spinning ? "animate-spin" : ""}`}
      fill="none"
      stroke="currentColor"
      viewBox="3 3 18 18"
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </svg>
  );
}

function PromotionTypesDrawer({
  open,
  onClose,
  token,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const typesQuery = useQuery({
    queryKey: ["youtube-promotion-types", token],
    queryFn: () => getPromotionTypes(token),
    enabled: !!token && open,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["youtube-promotion-types"] });

  const addMutation = useMutation({
    mutationFn: (value: string) => createPromotionType(token, value),
    onSuccess: () => {
      setName("");
      setError(null);
      invalidate();
    },
    onError: (e: Error) => setError(e.message),
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, value }: { id: number; value: string }) =>
      updatePromotionType(token, id, value),
    onSuccess: () => {
      setEditingId(null);
      setError(null);
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-video"] });
    },
    onError: (e: Error) => setError(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deletePromotionType(token, id),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (e: Error) => setError(e.message),
  });

  const types = typesQuery.data ?? [];

  return (
    <RightDrawer open={open} onClose={onClose} title="Promotion types" width="lg" stackLevel={2}>
      <div className="space-y-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) addMutation.mutate(name.trim());
          }}
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. End screen, Info card"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={!name.trim() || addMutation.isPending}
            className={primaryButtonClass}
          >
            Add
          </button>
        </form>
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        {types.length === 0 && !typesQuery.isLoading ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">No types yet. Add the ones you use.</p>
        ) : null}
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-700 dark:border-zinc-700">
          {types.map((t) => (
            <li key={t.id} className="flex items-center gap-2 px-3 py-2">
              {editingId === t.id ? (
                <form
                  className="flex min-w-0 flex-1 gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editName.trim()) renameMutation.mutate({ id: t.id, value: editName.trim() });
                  }}
                >
                  <input
                    autoFocus
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className={inputClass}
                  />
                  <button type="submit" className={primaryButtonClass}>
                    Save
                  </button>
                </form>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{t.name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {t.usage_count} {t.usage_count === 1 ? "promotion" : "promotions"}
                    </p>
                  </div>
                  <AzwLyricsActionsMenu
                    items={[
                      {
                        label: "Rename",
                        onClick: () => {
                          setEditingId(t.id);
                          setEditName(t.name);
                          setError(null);
                        },
                      },
                      ...(t.usage_count === 0
                        ? [
                            {
                              label: "Delete",
                              destructive: true,
                              onClick: () => deleteMutation.mutate(t.id),
                            },
                          ]
                        : []),
                    ]}
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </RightDrawer>
  );
}

function AddPromotionDrawer({
  open,
  onClose,
  token,
  sourceVideo,
  channels,
  onOpenTypes,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  sourceVideo: PromotionVideo | null;
  channels: YoutubeChannel[];
  onOpenTypes: () => void;
}) {
  const queryClient = useQueryClient();
  const [typeId, setTypeId] = useState<string | number>("");
  const [kind, setKind] = useState<TargetKind>("video");
  const [targetVideoId, setTargetVideoId] = useState<string | number>("");
  const [targetChannelId, setTargetChannelId] = useState<string | number>("");
  const [targetUrl, setTargetUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const typesQuery = useQuery({
    queryKey: ["youtube-promotion-types", token],
    queryFn: () => getPromotionTypes(token),
    enabled: !!token && open,
  });
  const videosQuery = useQuery({
    queryKey: ["youtube-promotion-all-videos", token],
    queryFn: () => getPromotionAllVideos(token),
    enabled: !!token && open,
  });
  const existingQuery = useQuery({
    queryKey: ["youtube-promotion-video", sourceVideo?.id ?? null, token],
    queryFn: () => getVideoPromotions(token, sourceVideo!.id),
    enabled: !!token && open && !!sourceVideo,
  });

  const alreadyForType = useMemo(
    () =>
      typeId === ""
        ? []
        : (existingQuery.data?.promotes ?? []).filter((p) => p.type_id === Number(typeId)),
    [existingQuery.data, typeId]
  );

  useEffect(() => {
    if (open) {
      setKind("video");
      setTargetVideoId("");
      setTargetChannelId("");
      setTargetUrl("");
      setError(null);
    }
  }, [open, sourceVideo?.id]);

  const typeOptions = (typesQuery.data ?? []).map((t) => ({ value: t.id, label: t.name }));
  const promotedVideoIds = new Set(
    alreadyForType.filter((p) => p.target.kind === "video").map((p) => p.target.id)
  );
  const promotedChannelIds = new Set(
    alreadyForType.filter((p) => p.target.kind === "channel").map((p) => p.target.id)
  );
  const videoOptions = (videosQuery.data ?? [])
    .filter((v) => v.id !== sourceVideo?.id && !promotedVideoIds.has(v.id))
    .map((v) => ({
      value: v.id,
      label: v.channel_title ? `${v.title} — ${v.channel_title}` : v.title,
      searchText: v.youtube_video_id,
    }));
  const channelOptions = channels
    .filter((c) => !promotedChannelIds.has(c.id))
    .map((c) => ({ value: c.id, label: youtubeChannelName(c), searchText: c.title }));

  const pastedId = kind === "url" ? extractYoutubeId(targetUrl) : null;
  const urlAlreadyAdded =
    pastedId !== null && alreadyForType.some((p) => p.target.youtube_id === pastedId);

  const targetReady =
    kind === "video"
      ? targetVideoId !== ""
      : kind === "channel"
        ? targetChannelId !== ""
        : targetUrl.trim() !== "" && !urlAlreadyAdded;

  const addMutation = useMutation({
    mutationFn: () =>
      createPromotion(token, {
        source_video_id: sourceVideo!.id,
        type_id: Number(typeId),
        ...(kind === "video" ? { target_video_id: Number(targetVideoId) } : {}),
        ...(kind === "channel" ? { target_channel_id: Number(targetChannelId) } : {}),
        ...(kind === "url" ? { target_url: targetUrl.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-video"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-channel-videos"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-channel-promoted-in"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-all-videos"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-types"] });
      onClose();
    },
    onError: (e: Error) =>
      setError(/already recorded/i.test(e.message) ? "Already added" : e.message),
  });

  return (
    <RightDrawer open={open} onClose={onClose} title="Add promotion" width="md" stackLevel={1}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (sourceVideo && typeId !== "" && targetReady) addMutation.mutate();
        }}
      >
        {sourceVideo ? (
          <div className="flex items-center gap-3 rounded-lg border border-zinc-200 p-2 dark:border-zinc-700">
            <Thumb src={sourceVideo.thumbnail_url} className="h-10 w-16" />
            <p className="min-w-0 flex-1 truncate text-sm text-zinc-800 dark:text-zinc-200">
              {sourceVideo.title}
            </p>
          </div>
        ) : null}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Type</label>
            <button
              type="button"
              onClick={onOpenTypes}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Manage types
            </button>
          </div>
          <SearchableSelect
            options={typeOptions}
            value={typeId}
            onChange={setTypeId}
            placeholder="Select type"
            searchPlaceholder="Search types…"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Promotes</label>
          <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
            {(
              [
                ["video", "Video"],
                ["channel", "Channel"],
                ["url", "By link"],
              ] as Array<[TargetKind, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setKind(value)}
                className={`rounded-md px-2 py-1.5 text-sm font-medium transition-colors ${
                  kind === value
                    ? "bg-white text-blue-700 shadow-sm dark:bg-zinc-700 dark:text-blue-300"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {kind === "video" ? (
            <SearchableSelect
              options={videoOptions}
              value={targetVideoId}
              onChange={setTargetVideoId}
              placeholder="Select a synced video"
              searchPlaceholder="Search videos…"
            />
          ) : null}
          {kind === "channel" ? (
            <SearchableSelect
              options={channelOptions}
              value={targetChannelId}
              onChange={setTargetChannelId}
              placeholder="Select a linked channel"
              searchPlaceholder="Search channels…"
            />
          ) : null}
          {kind === "url" ? (
            <div className="space-y-1">
              <input
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="YouTube video or channel link, or @handle"
                className={inputClass}
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                For videos or channels that aren&apos;t in your synced list.
              </p>
              {urlAlreadyAdded ? (
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400">Already added</p>
              ) : null}
            </div>
          ) : null}
        </div>

        {alreadyForType.length > 0 ? (
          <div className="space-y-1">
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Already promoted with this type ({alreadyForType.length})
            </p>
            <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-700 dark:border-zinc-700">
              {alreadyForType.map((p) => (
                <li key={p.id} className="flex items-center gap-2 px-2 py-1.5">
                  <Thumb src={p.target.thumbnail_url} className="h-8 w-14" />
                  <span className="min-w-0 flex-1 truncate text-xs text-zinc-800 dark:text-zinc-200">
                    {p.target.title}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

        <button
          type="submit"
          disabled={!sourceVideo || typeId === "" || !targetReady || addMutation.isPending}
          className={`${primaryButtonClass} w-full`}
        >
          {addMutation.isPending ? "Adding…" : "Add promotion"}
        </button>
      </form>
    </RightDrawer>
  );
}

function PromotesRow({
  item,
  onRemove,
  mutual,
}: {
  item: Promotion;
  onRemove: () => void;
  mutual?: boolean;
}) {
  const kindLabel =
    item.target.kind === "video" ? "Video" : item.target.kind === "channel" ? "Channel" : "External channel";
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <Thumb src={item.target.thumbnail_url} className="h-10 w-16" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{item.target.title}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <Badge>{item.type_name}</Badge>
          {mutual ? <Badge>Also promotes back</Badge> : null}
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {kindLabel}
            {item.target.kind === "video" && item.target.subtitle ? ` · ${item.target.subtitle}` : ""}
          </span>
        </div>
      </div>
      <AzwLyricsActionsMenu
        items={[
          { label: "Open on YouTube", onClick: () => window.open(item.target.url, "_blank", "noopener,noreferrer") },
          { label: "Remove", destructive: true, onClick: onRemove },
        ]}
      />
    </li>
  );
}

function PromotedInRow({
  item,
  onRemove,
  mutual,
}: {
  item: PromotedIn;
  onRemove?: () => void;
  mutual?: boolean;
}) {
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <Thumb src={item.source_video.thumbnail_url} className="h-10 w-16" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
          {item.source_video.title}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <Badge>{item.type_name}</Badge>
          {mutual ? <Badge>Also promotes back</Badge> : null}
          {item.source_video.channel_title ? (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{item.source_video.channel_title}</span>
          ) : null}
        </div>
      </div>
      <AzwLyricsActionsMenu
        items={[
          {
            label: "Open on YouTube",
            onClick: () => window.open(item.source_video.url, "_blank", "noopener,noreferrer"),
          },
          ...(onRemove ? [{ label: "Remove", destructive: true, onClick: onRemove }] : []),
        ]}
      />
    </li>
  );
}

function SectionList({
  title,
  count,
  empty,
  action,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          {title} <span className="font-normal text-zinc-500 dark:text-zinc-400">({count})</span>
        </h3>
        {action}
      </div>
      {count === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 px-3 py-4 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          {empty}
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-700 dark:border-zinc-700">
          {children}
        </ul>
      )}
    </section>
  );
}

export function YoutubePromotionContent() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = token ?? "";

  const [selectedChannelId, setSelectedChannelId] = useState<number | null>(null);
  const [filter, setFilter] = useState("");
  const [onlyNotPromoted, setOnlyNotPromoted] = useState(false);
  const [onlyNotPromoting, setOnlyNotPromoting] = useState(false);
  const [openVideoId, setOpenVideoId] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [typesOpen, setTypesOpen] = useState(false);
  const [channelPromotedOpen, setChannelPromotedOpen] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<number | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const accountsQuery = useQuery({
    queryKey: ["youtube-accounts", token],
    queryFn: () => getYoutubeAccounts(accessToken),
    enabled: !!token,
  });

  const channels = useMemo(
    () => (accountsQuery.data ?? []).flatMap((a) => a.channels),
    [accountsQuery.data]
  );

  useEffect(() => {
    if (channels.length === 0) return;
    setSelectedChannelId((current) => {
      if (current !== null && channels.some((c) => c.id === current)) return current;
      const stored = Number(localStorage.getItem(SELECTED_CHANNEL_STORAGE_KEY));
      if (stored && channels.some((c) => c.id === stored)) return stored;
      return channels[0].id;
    });
  }, [channels]);

  const selectChannel = (value: string | number) => {
    const id = Number(value);
    setSelectedChannelId(id);
    setOpenVideoId(null);
    setFilter("");
    setOnlyNotPromoted(false);
    setOnlyNotPromoting(false);
    setSyncMessage(null);
    setSyncError(null);
    localStorage.setItem(SELECTED_CHANNEL_STORAGE_KEY, String(id));
  };

  const videosQuery = useQuery({
    queryKey: ["youtube-promotion-channel-videos", selectedChannelId, token],
    queryFn: () => getPromotionChannelVideos(accessToken, selectedChannelId as number),
    enabled: !!token && selectedChannelId !== null,
  });

  const channelPromotedInQuery = useQuery({
    queryKey: ["youtube-promotion-channel-promoted-in", selectedChannelId, token],
    queryFn: () => getChannelPromotedIn(accessToken, selectedChannelId as number),
    enabled: !!token && selectedChannelId !== null,
  });

  const videos = useMemo(() => videosQuery.data ?? [], [videosQuery.data]);
  const openVideo = videos.find((v) => v.id === openVideoId) ?? null;

  const promotionsQuery = useQuery({
    queryKey: ["youtube-promotion-video", openVideoId, token],
    queryFn: () => getVideoPromotions(accessToken, openVideoId as number),
    enabled: !!token && openVideoId !== null,
  });

  const filteredVideos = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return videos.filter(
      (v) =>
        (!q || v.title.toLowerCase().includes(q)) &&
        (!onlyNotPromoted || v.promoted_in_count === 0) &&
        (!onlyNotPromoting || v.promotes_count === 0)
    );
  }, [videos, filter, onlyNotPromoted, onlyNotPromoting]);

  const syncMutation = useMutation({
    mutationFn: () => syncPromotionChannelVideos(accessToken, selectedChannelId as number),
    onSuccess: (result) => {
      setSyncError(null);
      setSyncMessage(
        result.added === 0 && result.updated === 0
          ? `Up to date (${result.total} videos)`
          : `${result.added} new, ${result.updated} updated (${result.total} videos)`
      );
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-channel-videos"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-all-videos"] });
    },
    onError: (e: Error) => {
      setSyncMessage(null);
      setSyncError(e.message);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: number) => deletePromotion(accessToken, id),
    onSuccess: () => {
      setPendingRemove(null);
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-video"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-channel-videos"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-channel-promoted-in"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-promotion-types"] });
    },
  });

  const channelOptions = channels.map((c) => ({
    value: c.id,
    label: youtubeChannelName(c),
    searchText: c.title,
  }));
  const promotes = promotionsQuery.data?.promotes ?? [];
  const promotedIn = promotionsQuery.data?.promoted_in ?? [];
  const channelPromotedIn = channelPromotedInQuery.data ?? [];
  const promotesVideoYoutubeIds = new Set(
    promotes.filter((p) => p.target.kind === "video").map((p) => p.target.youtube_id)
  );
  const promotedInYoutubeIds = new Set(promotedIn.map((p) => p.source_video.youtube_video_id));

  if (accountsQuery.isLoading) {
    return <div className="p-4 text-sm text-zinc-500 dark:text-zinc-400">Loading…</div>;
  }

  if (channels.length === 0) {
    return (
      <div className="p-4 text-sm text-zinc-500 dark:text-zinc-400">
        Connect a YouTube channel on the YouTube page first.
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-3 px-4 pb-4 pt-3 md:px-6">
      <div className="space-y-2 md:flex md:items-center md:gap-2 md:space-y-0">
        <div className="md:w-72">
          <SearchableSelect
            options={channelOptions}
            value={selectedChannelId ?? ""}
            onChange={selectChannel}
            placeholder="Select channel"
            searchPlaceholder="Search channels…"
          />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => syncMutation.mutate()}
            disabled={selectedChannelId === null || syncMutation.isPending}
            title="Fetch new videos from YouTube"
            aria-label="Sync videos"
            className={iconButtonClass}
          >
            <SyncIcon spinning={syncMutation.isPending} />
            <span className="hidden sm:inline">Sync</span>
          </button>
          <input
            type="text"
            placeholder="Filter videos…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="min-w-0 flex-1 rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={() => setChannelPromotedOpen(true)}
            className={iconButtonClass}
            title="Where this channel is promoted"
          >
            <span>Channel</span>
            <span className="rounded-full bg-blue-50 px-1.5 text-xs dark:bg-blue-950">
              {channelPromotedIn.length}
            </span>
          </button>
          <button type="button" onClick={() => setTypesOpen(true)} className={iconButtonClass}>
            Types
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={onlyNotPromoted}
            onChange={(e) => setOnlyNotPromoted(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-300 text-blue-600"
          />
          Not promoted yet
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={onlyNotPromoting}
            onChange={(e) => setOnlyNotPromoting(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-300 text-blue-600"
          />
          Not promoting anything yet
        </label>
        {onlyNotPromoted || onlyNotPromoting || filter.trim() ? (
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {filteredVideos.length} of {videos.length}
          </span>
        ) : null}
      </div>

      {syncMessage ? <p className="text-xs text-green-700 dark:text-green-400">{syncMessage}</p> : null}
      {syncError ? <p className="text-xs text-red-600 dark:text-red-400">{syncError}</p> : null}

      {videosQuery.isLoading ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading videos…</p>
      ) : videos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 px-3 py-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          No videos yet. Click Sync to fetch this channel&apos;s videos.
        </p>
      ) : filteredVideos.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">No videos match the current filters.</p>
      ) : (
        <>
          <ul className="space-y-2 md:hidden">
            {filteredVideos.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => setOpenVideoId(v.id)}
                  className="flex w-full items-center gap-3 rounded-lg border border-zinc-200 bg-white p-2 text-left dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <Thumb src={v.thumbnail_url} />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">{v.title}</p>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDate(v.published_at)}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Badge>Promotes {v.promotes_count}</Badge>
                      <Badge>Promoted in {v.promoted_in_count}</Badge>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900 md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs uppercase text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Video</th>
                  <th className="w-32 px-3 py-2 font-medium">Published</th>
                  <th className="w-24 px-3 py-2 text-right font-medium">Promotes</th>
                  <th className="w-28 px-3 py-2 text-right font-medium">Promoted in</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-700">
                {filteredVideos.map((v) => (
                  <tr
                    key={v.id}
                    onClick={() => setOpenVideoId(v.id)}
                    className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                  >
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-3">
                        <Thumb src={v.thumbnail_url} className="h-10 w-16" />
                        <span className="line-clamp-2 font-medium text-zinc-900 dark:text-zinc-100">{v.title}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-zinc-600 dark:text-zinc-300">{formatDate(v.published_at)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-zinc-700 dark:text-zinc-200">
                      {v.promotes_count}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-zinc-700 dark:text-zinc-200">
                      {v.promoted_in_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <RightDrawer
        open={openVideoId !== null}
        onClose={() => setOpenVideoId(null)}
        width="5xl"
        title={<span className="line-clamp-1">{openVideo?.title ?? "Video"}</span>}
        actions={
          openVideo ? (
            <button type="button" onClick={() => setAddOpen(true)} className={primaryButtonClass}>
              + Add promotion
            </button>
          ) : undefined
        }
      >
        {openVideo ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Thumb src={openVideo.thumbnail_url} className="h-16 w-28" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{formatDate(openVideo.published_at)}</p>
                <a
                  href={openVideo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Open on YouTube
                </a>
              </div>
            </div>

            {promotionsQuery.isLoading ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
            ) : (
              <>
                <SectionList
                  title="Promotes"
                  count={promotes.length}
                  empty="This video doesn't promote anything yet."
                >
                  {promotes.map((p) => (
                    <PromotesRow
                      key={p.id}
                      item={p}
                      mutual={p.target.kind === "video" && promotedInYoutubeIds.has(p.target.youtube_id)}
                      onRemove={() => setPendingRemove(p.id)}
                    />
                  ))}
                </SectionList>
                <SectionList
                  title="Promoted in"
                  count={promotedIn.length}
                  empty="This video isn't promoted in any other video yet."
                >
                  {promotedIn.map((p) => (
                    <PromotedInRow
                      key={p.id}
                      item={p}
                      mutual={promotesVideoYoutubeIds.has(p.source_video.youtube_video_id)}
                      onRemove={() => setPendingRemove(p.id)}
                    />
                  ))}
                </SectionList>
              </>
            )}
          </div>
        ) : null}
      </RightDrawer>

      <RightDrawer
        open={channelPromotedOpen}
        onClose={() => setChannelPromotedOpen(false)}
        title="Channel promoted in"
        width="5xl"
      >
        <SectionList
          title="Videos promoting this channel"
          count={channelPromotedIn.length}
          empty="No video promotes this channel yet."
        >
          {channelPromotedIn.map((p) => (
            <PromotedInRow key={p.id} item={p} onRemove={() => setPendingRemove(p.id)} />
          ))}
        </SectionList>
      </RightDrawer>

      <AddPromotionDrawer
        open={addOpen}
        onClose={() => setAddOpen(false)}
        token={accessToken}
        sourceVideo={openVideo}
        channels={channels}
        onOpenTypes={() => setTypesOpen(true)}
      />

      <PromotionTypesDrawer open={typesOpen} onClose={() => setTypesOpen(false)} token={accessToken} />

      <Dialog
        isOpen={pendingRemove !== null}
        onClose={() => setPendingRemove(null)}
        title="Remove promotion?"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            This removes the record from both the source video and the promoted item.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingRemove(null)}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={removeMutation.isPending}
              onClick={() => pendingRemove !== null && removeMutation.mutate(pendingRemove)}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              Remove
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
