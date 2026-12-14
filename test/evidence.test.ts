import { describe, expect, test } from "bun:test";
import {
  addEvidence,
  createEvidenceLedger,
  EVIDENCE_STORAGE_KEY,
  summarizeEvidence,
  type EvidenceEntry,
  type EvidenceStorage,
} from "../src/lib/evidence.ts";

function entry(
  kind: EvidenceEntry["kind"],
  path: string,
  at = "2026-12-14T10:00:00Z",
  note?: string
): EvidenceEntry {
  return note === undefined ? { kind, path, at } : { kind, path, at, note };
}

function fakeStorage(initial: Record<string, unknown> = {}) {
  const data = new Map<string, unknown>(Object.entries(initial));
  const storage: EvidenceStorage = {
    async get(key) {
      return data.get(key);
    },
    async set(key, value) {
      data.set(key, value);
    },
  };
  return { storage, data };
}

describe("addEvidence", () => {
  test("appends without mutating the input", () => {
    const base = [entry("build", "build.log")];
    const next = addEvidence(base, entry("screenshot", "home.png"));

    expect(base).toEqual([entry("build", "build.log")]);
    expect(next).toEqual([
      entry("build", "build.log"),
      entry("screenshot", "home.png"),
    ]);
  });
});

describe("summarizeEvidence", () => {
  test("groups by kind with counts and paths", () => {
    const summary = summarizeEvidence([
      entry("screenshot", "a.png"),
      entry("test", "tests.log"),
      entry("screenshot", "b.png"),
      entry("report", "summary.md"),
    ]);

    expect(summary.total).toBe(4);
    expect(summary.groups).toEqual([
      { kind: "screenshot", count: 2, paths: ["a.png", "b.png"] },
      { kind: "test", count: 1, paths: ["tests.log"] },
      { kind: "report", count: 1, paths: ["summary.md"] },
    ]);
  });

  test("returns an empty summary for no entries", () => {
    expect(summarizeEvidence([])).toEqual({ total: 0, groups: [] });
  });
});

describe("evidence ledger", () => {
  test("persists under one key and is shared across instances", async () => {
    const { storage, data } = fakeStorage();
    const first = createEvidenceLedger(storage);
    expect(await first.list()).toEqual([]);

    await first.record(entry("screenshot", "home.png"));
    await first.record(entry("build", "build.log"));
    expect([...data.keys()]).toEqual([EVIDENCE_STORAGE_KEY]);

    const second = createEvidenceLedger(storage);
    expect(await second.list()).toEqual([
      entry("screenshot", "home.png"),
      entry("build", "build.log"),
    ]);
    expect(await second.summary()).toEqual({
      total: 2,
      groups: [
        { kind: "screenshot", count: 1, paths: ["home.png"] },
        { kind: "build", count: 1, paths: ["build.log"] },
      ],
    });

    await second.record(entry("report", "qa.md"));
    expect(await first.list()).toHaveLength(3);
  });

  test("serializes concurrent records without losing entries", async () => {
    const { storage } = fakeStorage();
    const ledger = createEvidenceLedger(storage);

    await Promise.all([
      ledger.record(entry("test", "1.log")),
      ledger.record(entry("test", "2.log")),
      ledger.record(entry("test", "3.log")),
    ]);

    expect((await ledger.list()).map((item) => item.path)).toEqual([
      "1.log",
      "2.log",
      "3.log",
    ]);
  });

  test("treats missing or malformed storage as empty", async () => {
    const { storage } = fakeStorage({ [EVIDENCE_STORAGE_KEY]: "not an array" });
    const ledger = createEvidenceLedger(storage);

    expect(await ledger.list()).toEqual([]);
    await ledger.record(entry("video", "run.mp4"));
    expect(await ledger.list()).toEqual([entry("video", "run.mp4")]);
  });
});
