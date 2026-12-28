export interface RunLimits {
  parts: number;
  maxSize: number;
}

export function balancedRuns<T>(
  items: T[],
  { parts, maxSize }: RunLimits,
  weight: (item: T) => number,
): T[][] {
  const weights = items.map(weight);
  const total = weights.reduce((sum, value) => sum + value, 0);
  const runs: T[][] = [];
  let run: T[] = [];
  let reached = 0;

  items.forEach((item, index) => {
    run.push(item);
    reached += weights[index] ?? 0;

    const left = items.length - index - 1;
    const partsLeft = parts - runs.length - 1;
    const target = (total * (runs.length + 1)) / parts - (weights[index + 1] ?? 0) / 2;
    const balanced = reached >= target && left <= partsLeft * maxSize;

    if (left === 0 || !(run.length >= maxSize || balanced || left <= partsLeft)) return;

    runs.push(run);
    run = [];
  });

  if (run.length > 0) runs.push(run);

  return runs;
}
