import { describe, expect, test } from "bun:test";
import { createBuildQueue } from "../src/lib/build-queue.ts";

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("build queue", () => {
  test("starts tasks one at a time in FIFO order", async () => {
    const queue = createBuildQueue();
    const events: string[] = [];
    const gates = [deferred(), deferred(), deferred()];
    let active = 0;
    let maxActive = 0;

    const runs = ["first", "second", "third"].map((name, index) =>
      queue.run(async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        events.push(`start ${name}`);
        await gates[index].promise;
        events.push(`end ${name}`);
        active -= 1;
        return name;
      })
    );

    await tick();
    expect(events).toEqual(["start first"]);
    gates[0].resolve();
    await tick();
    expect(events).toEqual(["start first", "end first", "start second"]);
    gates[1].resolve();
    await tick();
    expect(events).toEqual([
      "start first",
      "end first",
      "start second",
      "end second",
      "start third",
    ]);
    gates[2].resolve();
    expect(await Promise.all(runs)).toEqual(["first", "second", "third"]);
    expect(maxActive).toBe(1);
  });

  test("isolates a rejected task from the rest of the queue", async () => {
    const queue = createBuildQueue();
    const ran: string[] = [];
    const failed = queue.run(async () => {
      ran.push("failed");
      throw new Error("xcodebuild failed");
    });
    const next = queue.run(async () => {
      ran.push("next");
      return 42;
    });

    await expect(failed).rejects.toThrow("xcodebuild failed");
    await expect(next).resolves.toBe(42);
    expect(ran).toEqual(["failed", "next"]);
  });

  test("keeps going after a synchronous throw", async () => {
    const queue = createBuildQueue();
    const failed = queue.run(() => {
      throw new Error("sync failure");
    });
    const next = queue.run(async () => "ok");

    await expect(failed).rejects.toThrow("sync failure");
    await expect(next).resolves.toBe("ok");
  });

  test("pending counts queued and running tasks", async () => {
    const queue = createBuildQueue();
    expect(queue.pending()).toBe(0);

    const gate = deferred();
    const first = queue.run(async () => {
      await gate.promise;
    });
    expect(queue.pending()).toBe(1);

    const second = queue.run(async () => {});
    const third = queue.run(async () => {});
    expect(queue.pending()).toBe(3);

    gate.resolve();
    await Promise.all([first, second, third]);
    expect(queue.pending()).toBe(0);
  });
});
