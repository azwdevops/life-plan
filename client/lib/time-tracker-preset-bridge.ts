import {
  TIME_TRACKER_PRESET_GOAL_EVENT,
  TIME_TRACKER_PRESET_PROJECT_EVENT,
  type TimeTrackerKind,
  type TimeTrackerPresetProjectDetail,
} from "@/lib/time-tracker-storage";

/** Preset payload including kind so the header can be notified without a separate CustomEvent per type. */
export type TrackerPresetWithKind = TimeTrackerPresetProjectDetail & {
  kind: TimeTrackerKind;
};

/** Only one HeaderTimeTracker is ever meant to be mounted at a time (the
 * header's own copy on desktop, or the one embedded in TimeTrackingPanel on
 * mobile, picked by a mutually-exclusive media query) - but a single
 * "last register wins" variable silently drops events if that invariant is
 * ever violated even briefly (e.g. mid-navigation, or a resize that crosses
 * the breakpoint before the outgoing instance's cleanup has run). A Set
 * notifies every handler that's actually mounted right now instead of only
 * whichever one registered most recently. */
const handlers = new Set<(p: TrackerPresetWithKind) => void>();

export function registerTrackerPresetHandler(
  fn: (p: TrackerPresetWithKind) => void
) {
  handlers.add(fn);
  return () => {
    handlers.delete(fn);
  };
}

/** Prefer this from in-app UI: calls the mounted header(s) directly when available. */
export function emitTrackerPreset(p: TrackerPresetWithKind) {
  if (handlers.size > 0) {
    handlers.forEach((fn) => fn(p));
    return;
  }
  const { kind, ...detail } = p;
  window.dispatchEvent(
    new CustomEvent(
      kind === "project"
        ? TIME_TRACKER_PRESET_PROJECT_EVENT
        : TIME_TRACKER_PRESET_GOAL_EVENT,
      { detail }
    )
  );
}
