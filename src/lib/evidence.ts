export const EVIDENCE_KINDS = [
  "screenshot",
  "video",
  "contact-sheet",
  "test",
  "build",
  "profile",
  "memgraph",
  "report",
] as const;

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export interface EvidenceEntry {
  kind: EvidenceKind;
  path: string;
  /** ISO timestamp of when the artifact was produced. */
  at: string;
  note?: string;
}

export interface EvidenceGroup {
  kind: EvidenceKind;
  count: number;
  paths: string[];
}

export interface EvidenceSummary {
  total: number;
  /** Non-empty kinds, in EVIDENCE_KINDS order. */
  groups: EvidenceGroup[];
}

/** Append an entry without mutating the input list. */
export function addEvidence(
  entries: readonly EvidenceEntry[],
  entry: EvidenceEntry
): EvidenceEntry[] {
  return [...entries, entry];
}

/** Group entries by kind, preserving path order within each group. */
export function summarizeEvidence(
  entries: readonly EvidenceEntry[]
): EvidenceSummary {
  const pathsByKind = new Map<EvidenceKind, string[]>();
  for (const entry of entries) {
    const paths = pathsByKind.get(entry.kind);
    if (paths) paths.push(entry.path);
    else pathsByKind.set(entry.kind, [entry.path]);
  }
  const groups = EVIDENCE_KINDS.flatMap((kind) => {
    const paths = pathsByKind.get(kind);
    return paths ? [{ kind, count: paths.length, paths }] : [];
  });
  return { total: entries.length, groups };
}

/** Minimal persistence surface, compatible with OpenCode's ctx.storage. */
export interface EvidenceStorage {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

export interface EvidenceLedger {
  record(entry: EvidenceEntry): Promise<void>;
  list(): Promise<EvidenceEntry[]>;
  summary(): Promise<EvidenceSummary>;
}

/** Single storage key holding the whole ledger. */
export const EVIDENCE_STORAGE_KEY = "evidence-ledger";

function isEvidenceEntry(value: unknown): value is EvidenceEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.path === "string" &&
    typeof entry.at === "string" &&
    typeof entry.kind === "string" &&
    (EVIDENCE_KINDS as readonly string[]).includes(entry.kind) &&
    (entry.note === undefined || typeof entry.note === "string")
  );
}

function parseEntries(value: unknown): EvidenceEntry[] {
  return Array.isArray(value) ? value.filter(isEvidenceEntry) : [];
}

/**
 * Ledger backed by a single storage key. Every instance reads through to
 * storage, so two instances sharing one storage see each other's entries.
 * Writes are serialized per instance; the storage interface has no
 * transaction, so concurrent writes from different instances can still race.
 */
export function createEvidenceLedger(storage: EvidenceStorage): EvidenceLedger {
  let writes: Promise<void> = Promise.resolve();

  const read = async (): Promise<EvidenceEntry[]> =>
    parseEntries(await storage.get(EVIDENCE_STORAGE_KEY));

  return {
    record(entry: EvidenceEntry): Promise<void> {
      const write = writes.then(async () => {
        const entries = addEvidence(await read(), entry);
        await storage.set(EVIDENCE_STORAGE_KEY, entries);
      });
      writes = write.catch(() => undefined);
      return write;
    },
    list: read,
    async summary(): Promise<EvidenceSummary> {
      return summarizeEvidence(await read());
    },
  };
}
