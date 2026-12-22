const HOUR_S = 3600;

export const HOUR_MS = HOUR_S * 1000;

export function clockOf(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / HOUR_S);
  const minutes = Math.floor((seconds % HOUR_S) / 60);
  const rest = `${seconds % 60}`.padStart(2, "0");

  return hours === 0 ? `${minutes}:${rest}` : `${hours}:${`${minutes}`.padStart(2, "0")}:${rest}`;
}
