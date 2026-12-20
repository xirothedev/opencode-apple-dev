import { describe, expect, test } from "bun:test";
import {
  createReloadQueue,
  type TimerHandle,
  type TimerLike,
} from "../src/lib/preview/reload-queue.ts";

function fakeTimer(): {
  timer: TimerLike;
  fire: () => void;
  scheduled: () => boolean;
} {
  let callback: (() => void) | undefined;
  return {
    timer: {
      set: (next) => {
        callback = next;
        return 1 as unknown as TimerHandle;
      },
      clear: () => {
        callback = undefined;
      },
    },
    fire: () => {
      const next = callback;
      callback = undefined;
      next?.();
    },
    scheduled: () => callback !== undefined,
  };
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("reload queue", () => {
  test("collapses a burst into one run", async () => {
    const fake = fakeTimer();
    let runs = 0;
    const queue = createReloadQueue(
      async () => {
        runs += 1;
      },
      250,
      fake.timer
    );
    queue.trigger();
    queue.trigger();
    expect(fake.scheduled()).toBe(true);
    fake.fire();
    await tick();
    expect(runs).toBe(1);
  });

  test("runs exactly one follow-up when triggered during a run", async () => {
    const fake = fakeTimer();
    let runs = 0;
    let release: (() => void) | undefined;
    const queue = createReloadQueue(
      () => {
        runs += 1;
        return new Promise<void>((resolve) => {
          release = resolve;
        });
      },
      250,
      fake.timer
    );
    queue.trigger();
    fake.fire();
    expect(runs).toBe(1);
    queue.trigger();
    queue.trigger();
    release?.();
    await tick();
    expect(fake.scheduled()).toBe(true);
    fake.fire();
    release?.();
    await tick();
    expect(runs).toBe(2);
  });

  test("stop cancels scheduled and pending work", async () => {
    const fake = fakeTimer();
    let runs = 0;
    const queue = createReloadQueue(
      async () => {
        runs += 1;
      },
      250,
      fake.timer
    );
    queue.trigger();
    queue.stop();
    expect(fake.scheduled()).toBe(false);
    queue.trigger();
    expect(fake.scheduled()).toBe(false);
    fake.fire();
    await tick();
    expect(runs).toBe(0);
  });
});
