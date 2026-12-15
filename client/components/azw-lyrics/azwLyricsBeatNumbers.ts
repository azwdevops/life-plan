const BEAT_NUMBER_CODES: Record<string, string> = {
  "Beat 1": "1a",
  "Beat 1 Love Songs": "1b",
  "Beat 2": "2a",
  "Beat 2 Love Songs": "2b",
  "Beat 6": "6a",
  "Beat 8": "8a",
  "Beat 8 Love Songs": "8b",
};

export function getAzwLyricsBeatNumber(labelNames: string[]): string {
  for (const name of labelNames) {
    const code = BEAT_NUMBER_CODES[name];
    if (code) return code;
  }
  return "";
}
