export type TimerHandle = ReturnType<typeof setTimeout>;

export interface TimerLike {
  set: (callback: () => void, ms: number) => TimerHandle;
  clear: (handle: TimerHandle) => void;
}

export interface ReloadQueue {
  trigger: () => void;
  stop: () => void;
}

const defaultTimer: TimerLike = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (handle) => clearTimeout(handle),
};

/**
 * Debounced, serialized reload queue: bursts collapse into one reload, and a
 * trigger while a reload is running schedules exactly one follow-up.
 */
export function createReloadQueue(
  run: () => Promise<void>,
  delayMs: number,
  timer: TimerLike = defaultTimer,
  onError?: (error: unknown) => void
): ReloadQueue {
  let handle: TimerHandle | undefined;
  let running = false;
  let pending = false;
  let stopped = false;

  const execute = async (): Promise<void> => {
    if (stopped) return;
    running = true;
    try {
      await run();
    } catch (error) {
      onError?.(error);
    } finally {
      running = false;
      if (pending) {
        pending = false;
        schedule();
      }
    }
  };

  const schedule = (): void => {
    if (stopped) return;
    if (handle !== undefined) timer.clear(handle);
    handle = timer.set(() => {
      handle = undefined;
      void execute();
    }, delayMs);
  };

  return {
    trigger() {
      if (stopped) return;
      if (running) {
        pending = true;
        return;
      }
      schedule();
    },
    stop() {
      stopped = true;
      if (handle !== undefined) {
        timer.clear(handle);
        handle = undefined;
      }
    },
  };
}
