import type { TimeSpan } from "../sentence/caption-track";
import { LINGER_MS, MIN_DURATION_MS, MIN_GAP_MS } from "./caption-limits";

function spokenTogether(first: TimeSpan, second: TimeSpan): boolean {
  if (second.startMs >= first.endMs) return false;

  return second.startMs - first.startMs < MIN_DURATION_MS || second.endMs <= first.endMs;
}

function slotEnd({ startMs, endMs }: TimeSpan, following: TimeSpan | undefined): number {
  const shortest = Math.max(endMs, startMs + MIN_DURATION_MS);
  const wanted = Math.max(endMs + LINGER_MS, shortest);

  if (following === undefined) return wanted;

  const latest = following.startMs - MIN_GAP_MS;

  if (latest >= shortest) return Math.min(wanted, latest);

  return following.startMs;
}

function lendTime(slot: TimeSpan, following: TimeSpan): number {
  const wanted = slot.startMs + MIN_DURATION_MS;
  const lent = Math.max(following.startMs, wanted);

  return following.endMs - lent >= MIN_DURATION_MS ? lent : following.startMs;
}

export function slotsOf(spoken: TimeSpan[]): TimeSpan[] {
  const spans = spoken.map(({ startMs, endMs }) => ({ startMs, endMs }));

  return spans.map((span, index) => {
    const following = spans.slice(index + 1).find((later) => !spokenTogether(span, later));

    if (following !== undefined && slotEnd(span, following) === following.startMs)
      following.startMs = lendTime(span, following);

    return { startMs: span.startMs, endMs: slotEnd(span, following) };
  });
}
