export const MIN_BPM = 20;
export const MAX_BPM = 400;
export const MIN_SPEED = 0.5;
export const MAX_SPEED = 2.0;

const BPM_PATTERN = /(?<![\d.])(\d{2,3}(?:\.\d+)?)[\s_-]*bpm/i;
const EXTENSION_PATTERN = /\.[A-Za-z0-9]{1,5}$/;
const SEPARATOR_PATTERN = /[_\s]+/g;

export function parseBpm(fileName: string): number | null {
  const match = BPM_PATTERN.exec(fileName);
  if (!match) return null;
  const value = Number(match[1]);
  if (Number.isNaN(value) || value < MIN_BPM || value > MAX_BPM) return null;
  return value;
}

export function displayName(fileName: string): string {
  const withoutExtension = fileName.replace(EXTENSION_PATTERN, '');
  const withoutBpm = withoutExtension.replace(BPM_PATTERN, '');
  const cleaned = withoutBpm.replace(SEPARATOR_PATTERN, ' ').trim().replace(/^[-_]+|[-_]+$/g, '');
  return cleaned || withoutExtension;
}

export function clampBpm(bpm: number, originalBpm: number): number {
  const min = originalBpm * MIN_SPEED;
  const max = originalBpm * MAX_SPEED;
  return Math.min(Math.max(bpm, min), max);
}

export function speedForBpm(bpm: number, originalBpm: number): number {
  const ratio = bpm / originalBpm;
  return Math.min(Math.max(ratio, MIN_SPEED), MAX_SPEED);
}

export function formatBpm(bpm: number): string {
  const rounded = Math.round(bpm);
  return Math.abs(bpm - rounded) < 0.05 ? String(rounded) : bpm.toFixed(1);
}
