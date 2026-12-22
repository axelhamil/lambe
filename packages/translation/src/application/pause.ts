export type Pause = (ms: number, signal: AbortSignal) => Promise<void>;

export const timerPause: Pause = (ms, signal) =>
  new Promise((resolve) => {
    if (signal.aborted || ms <= 0) {
      resolve();

      return;
    }

    const finish = (): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);

    signal.addEventListener("abort", finish, { once: true });
  });
