export interface BuildQueue {
  /** Enqueue a task; it starts only after every earlier task has settled. */
  run: <T>(task: () => Promise<T>) => Promise<T>;
  /** Number of tasks that are queued or currently running. */
  pending: () => number;
}

/**
 * Serialized build queue: one Xcode build at a time per instance, FIFO order.
 * A rejected task settles its own promise and never blocks the tasks behind it.
 *
 * A task must not await another run() on the same queue: it would wait for
 * itself. Use one queue per plugin instance and enqueue independent builds.
 */
export function createBuildQueue(): BuildQueue {
  let tail: Promise<unknown> = Promise.resolve();
  let inFlight = 0;

  return {
    run<T>(task: () => Promise<T>): Promise<T> {
      inFlight += 1;
      const execute = async (): Promise<T> => {
        try {
          return await task();
        } finally {
          inFlight -= 1;
        }
      };
      const result = tail.then(execute);
      // Swallow the outcome on the chain so one rejection cannot break FIFO.
      tail = result.then(
        () => undefined,
        () => undefined
      );
      return result;
    },
    pending(): number {
      return inFlight;
    },
  };
}
