import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, extname, join, relative, sep } from "node:path";
import { sh } from "./exec.ts";

export type Severity = "critical" | "high" | "medium" | "low";
export type ComplianceVerdict = "blocked" | "review" | "clear";

export interface Finding {
  /** Stable rule id, for example purpose-string.missing.NSCameraUsageDescription. */
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  /** Apple guideline number when one applies. */
  guideline?: string;
  /** Project-relative file the finding points at, when there is one. */
  file?: string;
  fix: string;
}

export interface ScannedFile {
  /** Project-relative path with forward slashes. */
  path: string;
  content: string;
}

export interface UpstreamResult {
  ran: boolean;
  checkout?: string;
  exitCode?: number;
  verdict?: "blocked" | "clear" | "stale" | "not-checked" | "unknown";
  output?: string;
}

export interface ComplianceReport {
  root: string;
  scannedAt: string;
  verdict: ComplianceVerdict;
  counts: Record<Severity, number>;
  findings: Finding[];
  checked: string[];
  skipped: string[];
  upstream?: UpstreamResult;
}

// ---------------------------------------------------------------------------
// XML plist parsing (Info.plist and PrivacyInfo.xcprivacy are small XML files)
// ---------------------------------------------------------------------------

export type PlistValue =
  string | number | boolean | PlistValue[] | { [key: string]: PlistValue };

interface PlistToken {
  kind: "open" | "close" | "empty" | "text";
  name?: string;
  text?: string;
}

function tokenizePlist(xml: string): PlistToken[] {
  const tokens: PlistToken[] = [];
  const pattern =
    /<!--[\s\S]*?-->|<\/([A-Za-z]+)\s*>|<([A-Za-z]+)(?:\s[^>]*?)?(\/?)>|([^<]+)/g;
  for (const match of xml.matchAll(pattern)) {
    if (match[0].startsWith("<!--")) continue;
    if (match[1]) tokens.push({ kind: "close", name: match[1] });
    else if (match[2])
      tokens.push({
        kind: match[3] === "/" ? "empty" : "open",
        name: match[2],
      });
    else if (match[4] && match[4].trim())
      tokens.push({ kind: "text", text: match[4] });
  }
  return tokens;
}

/** Parse an XML plist into plain values. Returns undefined for unreadable input. */
export function parseXmlPlist(xml: string): PlistValue | undefined {
  const tokens = tokenizePlist(xml);
  let index = 0;
  const skipText = () => {
    while (index < tokens.length && tokens[index].kind === "text") index++;
  };
  const parseValue = (): PlistValue | undefined => {
    skipText();
    const token = tokens[index];
    if (!token) return undefined;
    if (token.kind === "empty") {
      index++;
      if (token.name === "true") return true;
      if (token.name === "false") return false;
      return token.name === "string" ? "" : undefined;
    }
    if (token.kind !== "open" || !token.name) return undefined;
    const name = token.name;
    index++;
    if (name === "plist") return parseValue();
    if (name === "dict") {
      const out: Record<string, PlistValue> = {};
      while (index < tokens.length) {
        skipText();
        const next = tokens[index];
        if (!next) return out;
        if (next.kind === "close" && next.name === "dict") {
          index++;
          return out;
        }
        if (next.kind !== "open" || next.name !== "key") return out;
        index++;
        const keyToken = tokens[index];
        const key =
          keyToken?.kind === "text" ? (keyToken.text ?? "").trim() : "";
        if (keyToken?.kind === "text") index++;
        skipText();
        if (tokens[index]?.kind === "close" && tokens[index]?.name === "key")
          index++;
        const value = parseValue();
        if (value !== undefined) out[key] = value;
      }
      return out;
    }
    if (name === "array") {
      const out: PlistValue[] = [];
      while (index < tokens.length) {
        skipText();
        const next = tokens[index];
        if (!next) return out;
        if (next.kind === "close" && next.name === "array") {
          index++;
          return out;
        }
        const value = parseValue();
        if (value === undefined) {
          index++;
          continue;
        }
        out.push(value);
      }
      return out;
    }
    if (name === "true" || name === "false") {
      if (tokens[index]?.kind === "close" && tokens[index]?.name === name)
        index++;
      return name === "true";
    }
    const textToken = tokens[index];
    let text = "";
    if (textToken?.kind === "text") {
      text = textToken.text ?? "";
      index++;
    }
    skipText();
    if (tokens[index]?.kind === "close" && tokens[index]?.name === name)
      index++;
    if (name === "integer" || name === "real") {
      const value = Number(text.trim());
      return Number.isFinite(value) ? value : 0;
    }
    return text;
  };
  return parseValue();
}

function plistGet(
  values: PlistValue | undefined,
  key: string
): PlistValue | undefined {
  if (!values || typeof values !== "object" || Array.isArray(values))
    return undefined;
  return values[key];
}

function plistString(
  values: PlistValue | undefined,
  key: string
): string | undefined {
  const value = plistGet(values, key);
  return typeof value === "string" ? value : undefined;
}

function plistHasKey(values: PlistValue | undefined, key: string): boolean {
  return (
    !!values &&
    typeof values === "object" &&
    !Array.isArray(values) &&
    Object.prototype.hasOwnProperty.call(values, key)
  );
}

// ---------------------------------------------------------------------------
// File collection
// ---------------------------------------------------------------------------

const TEXT_EXTENSIONS = new Set([
  ".swift",
  ".m",
  ".mm",
  ".h",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".json",
  ".txt",
  ".md",
  ".sh",
  ".yml",
  ".yaml",
  ".entitlements",
  ".xcconfig",
  ".storekit",
  ".pbxproj",
]);

const SKIP_DIRECTORIES = new Set([
  "node_modules",
  "DerivedData",
  ".build",
  ".git",
  ".swiftpm",
  "build",
  "Pods",
  "Carthage",
  "vendor",
  "dist",
  "coverage",
]);

const MAX_FILES = 4000;
const MAX_BYTES = 1_000_000;

/**
 * Read the project's text files (source, plists, manifests, metadata, docs)
 * for the compliance scan. Skips dependency and build directories, binary
 * plists are converted to XML with plutil.
 */
export async function collectProjectFiles(
  root: string
): Promise<ScannedFile[]> {
  const files: ScannedFile[] = [];
  const walk = async (dir: string): Promise<void> => {
    if (files.length >= MAX_FILES) return;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= MAX_FILES) return;
      if (entry.isSymbolicLink()) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        const hidden = entry.name.startsWith(".") && entry.name !== ".github";
        if (!hidden && !SKIP_DIRECTORIES.has(entry.name)) await walk(path);
        continue;
      }
      const isPlist =
        entry.name === "Info.plist" || entry.name.endsWith(".plist");
      const isManifest = entry.name === "PrivacyInfo.xcprivacy";
      const extension = extname(entry.name).toLowerCase();
      if (!isPlist && !isManifest && !TEXT_EXTENSIONS.has(extension)) continue;
      const buffer = await readFile(path);
      if (buffer.byteLength > MAX_BYTES) continue;
      let content: string;
      if (buffer.subarray(0, 8).toString("latin1") === "bplist00") {
        const converted = await sh("plutil", [
          "-convert",
          "xml1",
          "-o",
          "-",
          path,
        ]);
        content = converted.code === 0 ? converted.stdout : "";
      } else {
        content = buffer.toString("utf8");
      }
      if (!content) continue;
      files.push({
        path: relative(root, path).split(sep).join("/"),
        content,
      });
    }
  };
  await walk(root);
  return files;
}

// ---------------------------------------------------------------------------
// Scan rules
// ---------------------------------------------------------------------------

interface Capability {
  key: string;
  label: string;
  pattern: RegExp;
}

const CAPABILITIES: Capability[] = [
  {
    key: "NSCameraUsageDescription",
    label: "camera",
    pattern:
      /AVCaptureDevice|UIImagePickerController|VNDocumentCameraViewController/,
  },
  {
    key: "NSPhotoLibraryUsageDescription",
    label: "photo library",
    pattern: /PHPhotoLibrary|UIImagePickerController/,
  },
  {
    key: "NSPhotoLibraryAddUsageDescription",
    label: "saving photos",
    pattern:
      /UIImageWriteToSavedPhotosAlbum|PHPhotoLibrary\.shared\(\)\.performChanges/,
  },
  {
    key: "NSMicrophoneUsageDescription",
    label: "microphone",
    pattern:
      /AVAudioRecorder|requestRecordPermission|AVAudioApplication|AVCaptureDevice.*audio/,
  },
  {
    key: "NSLocationWhenInUseUsageDescription",
    label: "location",
    pattern: /CLLocationManager|requestWhenInUseAuthorization/,
  },
  {
    key: "NSLocationAlwaysAndWhenInUseUsageDescription",
    label: "background location",
    pattern: /requestAlwaysAuthorization/,
  },
  {
    key: "NSContactsUsageDescription",
    label: "contacts",
    pattern: /CNContactStore/,
  },
  {
    key: "NSCalendarsUsageDescription",
    label: "calendars",
    pattern: /EKEventStore/,
  },
  {
    key: "NSHealthShareUsageDescription",
    label: "health data",
    pattern: /HKHealthStore/,
  },
  {
    key: "NSMotionUsageDescription",
    label: "motion data",
    pattern: /CMMotionActivityManager|CMPedometer/,
  },
  {
    key: "NSBluetoothAlwaysUsageDescription",
    label: "Bluetooth",
    pattern: /CBCentralManager|CBPeripheralManager/,
  },
  {
    key: "NSFaceIDUsageDescription",
    label: "Face ID",
    pattern: /LAContext/,
  },
  {
    key: "NSUserTrackingUsageDescription",
    label: "tracking",
    pattern: /ATTrackingManager|ASIdentifierManager|AdSupport/,
  },
  {
    key: "NSSpeechRecognitionUsageDescription",
    label: "speech recognition",
    pattern: /SFSpeechRecognizer/,
  },
  {
    key: "NSAppleMusicUsageDescription",
    label: "Apple Music",
    pattern: /MPMediaLibrary|MusicKit/,
  },
  {
    key: "NSLocalNetworkUsageDescription",
    label: "local network",
    pattern: /NWBrowser|NetService|Multicast/,
  },
];

interface RequiredReasonApi {
  category: string;
  label: string;
  pattern: RegExp;
}

const REQUIRED_REASON_APIS: RequiredReasonApi[] = [
  {
    category: "NSPrivacyAccessedAPICategoryUserDefaults",
    label: "UserDefaults",
    pattern: /UserDefaults|NSUserDefaults/,
  },
  {
    category: "NSPrivacyAccessedAPICategoryFileTimestamp",
    label: "file timestamps",
    pattern:
      /attributesOfItem|creationDate|modificationDate|contentModificationDate|fileModificationDate/,
  },
  {
    category: "NSPrivacyAccessedAPICategorySystemBootTime",
    label: "system boot time",
    pattern: /systemUptime|mach_absolute_time/,
  },
  {
    category: "NSPrivacyAccessedAPICategoryDiskSpace",
    label: "disk space",
    pattern: /volumeAvailableCapacity|statfs|availableCapacity/,
  },
  {
    category: "NSPrivacyAccessedAPICategoryActiveKeyboards",
    label: "active keyboards",
    pattern: /activeInputModes/,
  },
];

const TRACKING_PATTERN = /ATTrackingManager|ASIdentifierManager|AdSupport/;
const ANALYTICS_PATTERN =
  /FirebaseAnalytics|Amplitude|Mixpanel|Segment|AppsFlyer|Adjust|Sentry/;
const AUTH_PATTERN =
  /FirebaseAuth|Auth0|SupabaseClient|Clerk|signUp|signIn|createUser|LoginView|login\(/;
const ACCOUNT_DELETION_PATTERN =
  /deleteAccount|delete account|accountDeletion|requestAccountDeletion|deleteUser|DeleteAccount/;
const DEMO_ACCOUNT_PATTERN =
  /demo (account|user|login)|demo@|review account|test account|demo credentials/i;
const PURCHASE_PATTERN =
  /StoreKit|SKPaymentQueue|Product\.products|purchase\(|SubscriptionStoreView|subscri/i;
const RESTORE_PATTERN =
  /restorePurchases|AppStore\.sync|\.restore\b|restore purchases/i;
const TERMS_PATTERN = /terms of use|termsOfUse|EULA/i;
const PRIVACY_PATTERN = /privacy policy|privacyPolicy/i;
const CRYPTO_PATTERN = /CryptoKit|CommonCrypto|SecKey|AES\.GCM/;

const CODE_EXTENSIONS = new Set([
  ".swift",
  ".m",
  ".mm",
  ".h",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
]);

interface MetadataEntry {
  locale: string;
  field: string;
  file: string;
  content: string;
}

/** Recognise fastlane-style metadata files: <...>/metadata/<locale>/<field>.txt. */
export function metadataEntry(
  file: ScannedFile
): { locale: string; field: string } | undefined {
  const parts = file.path.split("/");
  const index = parts.lastIndexOf("metadata");
  if (index < 0 || index + 2 >= parts.length) return undefined;
  const locale = parts[index + 1];
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(locale)) return undefined;
  const field = parts[parts.length - 1].replace(/\.txt$/, "");
  if (!/^[a-z_]+$/.test(field)) return undefined;
  return { locale, field };
}

const METADATA_LIMITS: Record<string, { limit: number; severity: Severity }> = {
  name: { limit: 30, severity: "high" },
  subtitle: { limit: 30, severity: "high" },
  keywords: { limit: 100, severity: "high" },
  promotional_text: { limit: 170, severity: "medium" },
  description: { limit: 4000, severity: "high" },
  release_notes: { limit: 4000, severity: "medium" },
};

const METADATA_REQUIRED = ["name", "description", "privacy_url", "support_url"];

function isCodeFile(file: ScannedFile): boolean {
  if (metadataEntry(file)) return false;
  return CODE_EXTENSIONS.has(extname(file.path).toLowerCase());
}

function pushFinding(
  findings: Finding[],
  seen: Set<string>,
  finding: Finding
): void {
  const key = finding.id + "\u0000" + (finding.file ?? "");
  if (seen.has(key)) return;
  seen.add(key);
  findings.push(finding);
}

export function severityCounts(
  findings: readonly Finding[]
): Record<Severity, number> {
  const counts: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  for (const finding of findings) counts[finding.severity]++;
  return counts;
}

export function verdictFor(findings: readonly Finding[]): ComplianceVerdict {
  if (findings.some((finding) => finding.severity === "critical"))
    return "blocked";
  if (
    findings.some(
      (finding) => finding.severity === "high" || finding.severity === "medium"
    )
  )
    return "review";
  return "clear";
}

export interface ScanInput {
  root: string;
  files: readonly ScannedFile[];
  scannedAt?: string;
  upstream?: UpstreamResult;
}

export function scanCompliance(input: ScanInput): ComplianceReport {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const checked: string[] = [];
  const skipped: string[] = [];
  const { files } = input;

  const plists = files.filter((file) => basename(file.path) === "Info.plist");
  const parsedPlists = plists.map((file) => ({
    file: file.path,
    values: parseXmlPlist(file.content),
  }));
  const manifests = files.filter(
    (file) => basename(file.path) === "PrivacyInfo.xcprivacy"
  );
  const parsedManifests = manifests.map((file) => ({
    file: file.path,
    values: parseXmlPlist(file.content),
  }));
  const metadata: MetadataEntry[] = [];
  for (const file of files) {
    const entry = metadataEntry(file);
    if (entry)
      metadata.push({ ...entry, file: file.path, content: file.content });
  }
  const source = files
    .filter(isCodeFile)
    .map((file) => file.content)
    .join("\n");
  const allText = files.map((file) => file.content).join("\n");

  // 1. Purpose strings ------------------------------------------------------
  checked.push(
    plists.length
      ? `Info.plist purpose strings across ${plists.length} plist(s)`
      : "Info.plist purpose strings (no Info.plist found)"
  );
  if (!plists.length)
    skipped.push("Purpose strings: no Info.plist in the project");
  const hasPlistKey = (key: string) =>
    parsedPlists.some((plist) => plistHasKey(plist.values, key));
  const usedCapabilities = CAPABILITIES.filter((capability) =>
    capability.pattern.test(source)
  );
  if (!plists.length && usedCapabilities.length) {
    pushFinding(findings, seen, {
      id: "info-plist.missing",
      severity: "critical",
      title: "No Info.plist found",
      detail: `Source uses ${usedCapabilities
        .map((capability) => capability.label)
        .join(", ")}, but no Info.plist was found to declare purpose strings.`,
      guideline: "5.1.1",
      fix: "Add Info.plist to the app target and declare the usage keys.",
    });
  } else {
    for (const capability of usedCapabilities) {
      const value = parsedPlists
        .map((plist) => plistString(plist.values, capability.key))
        .find((candidate) => candidate !== undefined);
      if (value === undefined) {
        pushFinding(findings, seen, {
          id: `purpose-string.missing.${capability.key}`,
          severity: "critical",
          title: `Missing ${capability.key}`,
          detail: `Source uses ${capability.label} APIs without a purpose string. iOS terminates the app on first use, which is an automatic rejection.`,
          guideline: "5.1.1",
          fix: `Add ${capability.key} with a specific, user-facing reason to Info.plist.`,
        });
      } else if (
        value.trim().length < 8 ||
        /^(todo|tbd|description|required|placeholder|xxx)/i.test(value.trim())
      ) {
        pushFinding(findings, seen, {
          id: `purpose-string.placeholder.${capability.key}`,
          severity: "high",
          title: `Weak ${capability.key}`,
          detail: `The ${capability.label} purpose string looks like a placeholder: "${value}".`,
          guideline: "5.1.1",
          fix: "Explain what the app does with this data and why the user benefits.",
        });
      }
    }
  }

  // Background location needs a purpose string even when the API is in a package.
  const backgroundModes = parsedPlists
    .map((plist) => plistGet(plist.values, "UIBackgroundModes"))
    .find((value): value is PlistValue[] => Array.isArray(value));
  if (
    backgroundModes?.includes("location") &&
    !hasPlistKey("NSLocationWhenInUseUsageDescription") &&
    !hasPlistKey("NSLocationAlwaysAndWhenInUseUsageDescription")
  ) {
    pushFinding(findings, seen, {
      id: "background-location.purpose",
      severity: "high",
      title: "Background location without a purpose string",
      detail:
        "UIBackgroundModes declares location, but no location usage description is present.",
      guideline: "5.1.1",
      fix: "Add NSLocationWhenInUseUsageDescription (or the Always variant) or remove the background mode.",
    });
  }

  // 2. Privacy manifest ----------------------------------------------------
  checked.push("Privacy manifest required-reason APIs and tracking");
  const usedApis = REQUIRED_REASON_APIS.filter((api) =>
    api.pattern.test(source)
  );
  const declared = new Map<string, string[]>();
  for (const manifest of parsedManifests) {
    const types = plistGet(manifest.values, "NSPrivacyAccessedAPITypes");
    if (!Array.isArray(types)) continue;
    for (const type of types) {
      if (!type || typeof type !== "object" || Array.isArray(type)) continue;
      const category = type.NSPrivacyAccessedAPIType;
      if (typeof category !== "string") continue;
      const reasons = type.NSPrivacyAccessedAPITypeReasons;
      declared.set(
        category,
        Array.isArray(reasons)
          ? reasons.filter(
              (reason): reason is string => typeof reason === "string"
            )
          : []
      );
    }
  }
  if (usedApis.length && !manifests.length) {
    pushFinding(findings, seen, {
      id: "privacy-manifest.missing",
      severity: "high",
      title: "Missing PrivacyInfo.xcprivacy",
      detail: `Source uses required-reason APIs (${usedApis
        .map((api) => api.label)
        .join(", ")}) but the app has no privacy manifest.`,
      guideline: "5.1.1",
      fix: "Add PrivacyInfo.xcprivacy to the app target and declare each required-reason category with an approved reason.",
    });
  }
  if (!manifests.length && !usedApis.length) {
    skipped.push("Privacy manifest: no required-reason API usage detected");
  }
  for (const api of usedApis) {
    if (!manifests.length) break;
    const reasons = declared.get(api.category);
    if (reasons === undefined) {
      pushFinding(findings, seen, {
        id: `privacy-reason.missing.${api.category}`,
        severity: "high",
        title: `Privacy manifest missing ${api.category}`,
        detail: `Source uses ${api.label} APIs, but no manifest declares this category.`,
        guideline: "5.1.1",
        fix: "Add the category to NSPrivacyAccessedAPITypes with an approved reason.",
      });
    } else if (!reasons.length) {
      pushFinding(findings, seen, {
        id: `privacy-reason.empty.${api.category}`,
        severity: "high",
        title: `No reason for ${api.category}`,
        detail: `${api.label} is declared in the manifest without any NSPrivacyAccessedAPITypeReasons.`,
        guideline: "5.1.1",
        fix: "Add at least one approved reason code for the category.",
      });
    }
  }
  if (manifests.length && TRACKING_PATTERN.test(source)) {
    for (const manifest of parsedManifests) {
      const tracking = plistGet(manifest.values, "NSPrivacyTracking");
      const domains = plistGet(manifest.values, "NSPrivacyTrackingDomains");
      if (tracking !== true) {
        pushFinding(findings, seen, {
          id: "privacy-tracking.undeclared",
          severity: "medium",
          title: "Tracking not declared",
          detail:
            "Source uses App Tracking Transparency or advertising identifiers, but NSPrivacyTracking is not true.",
          file: manifest.file,
          guideline: "5.1.1",
          fix: "Set NSPrivacyTracking to true and list tracking domains, or remove the tracking SDKs.",
        });
      } else if (!Array.isArray(domains) || !domains.length) {
        pushFinding(findings, seen, {
          id: "privacy-tracking.domains",
          severity: "medium",
          title: "Tracking declared without domains",
          detail:
            "NSPrivacyTracking is true but NSPrivacyTrackingDomains is empty.",
          file: manifest.file,
          guideline: "5.1.1",
          fix: "List every domain your tracking SDK contacts.",
        });
      }
    }
  }
  if (
    manifests.length &&
    (ANALYTICS_PATTERN.test(source) || AUTH_PATTERN.test(source))
  ) {
    const emptyData = parsedManifests.every((manifest) => {
      const dataTypes = plistGet(
        manifest.values,
        "NSPrivacyCollectedDataTypes"
      );
      return !Array.isArray(dataTypes) || dataTypes.length === 0;
    });
    if (emptyData) {
      pushFinding(findings, seen, {
        id: "privacy-collected-data.empty",
        severity: "medium",
        title: "No collected data types declared",
        detail:
          "The app uses analytics or authentication, but NSPrivacyCollectedDataTypes is empty in every manifest.",
        guideline: "5.1.1",
        fix: "Declare each data type the app or its SDKs collect, with linked/tracking flags and purposes.",
      });
    }
  }

  // 3. Account deletion, demo account -------------------------------------
  checked.push("Account deletion, demo account, purchase disclosures");
  const usesAuth = AUTH_PATTERN.test(source);
  if (usesAuth && !ACCOUNT_DELETION_PATTERN.test(source)) {
    pushFinding(findings, seen, {
      id: "account-deletion.missing",
      severity: "high",
      title: "No account deletion flow found",
      detail:
        "Source creates accounts or signs users in, but no account deletion code was found. Apps that support account creation must let users delete the account in the app.",
      guideline: "5.1.1(v)",
      fix: "Add an in-app deletion flow and an API endpoint that deletes the account and its data.",
    });
  }
  const hasDemoHint =
    DEMO_ACCOUNT_PATTERN.test(allText) ||
    files.some(
      (file) =>
        /review_information\/(demo_user|demo_password|notes)\.txt$/.test(
          file.path
        ) && file.content.trim().length > 0
    ) ||
    metadata.some(
      (entry) =>
        entry.field.startsWith("demo_") && entry.content.trim().length > 0
    );
  if (usesAuth && !hasDemoHint) {
    pushFinding(findings, seen, {
      id: "demo-account.missing",
      severity: "medium",
      title: "No demo account found",
      detail:
        "The app requires login but no demo credentials appear in source, review notes or metadata. Reviewers cannot get past the login screen.",
      guideline: "2.1",
      fix: "Create a demo account with a live backend and put its credentials in the App Store Connect review notes.",
    });
  }
  const usesPurchase = PURCHASE_PATTERN.test(source);
  if (usesPurchase && !RESTORE_PATTERN.test(source)) {
    pushFinding(findings, seen, {
      id: "iap.restore-missing",
      severity: "high",
      title: "No restore purchases path found",
      detail:
        "Source uses StoreKit or subscriptions, but no restore path was found. Restorable purchases must be restorable.",
      guideline: "3.1.1",
      fix: "Add a Restore Purchases action that calls AppStore.sync() or restorePurchases().",
    });
  }
  if (usesPurchase) {
    const missing: string[] = [];
    if (!TERMS_PATTERN.test(source)) missing.push("terms of use");
    if (!PRIVACY_PATTERN.test(source)) missing.push("privacy policy");
    if (missing.length) {
      pushFinding(findings, seen, {
        id: "iap.terms-links",
        severity: "medium",
        title: "Subscription screens miss required links",
        detail: `Source uses purchases or subscriptions, but no ${missing.join(
          " or "
        )} reference was found. Auto-renewable subscriptions must show title, length, price, and links to terms and privacy.`,
        guideline: "3.1.2",
        fix: "Show the subscription title, duration, price, and working Terms of Use and Privacy Policy links on the purchase screen.",
      });
    }
  }

  // 4. Export compliance ---------------------------------------------------
  checked.push("Export compliance key");
  if (plists.length) {
    const values = parsedPlists
      .map((plist) => plistGet(plist.values, "ITSAppUsesNonExemptEncryption"))
      .filter((value) => value !== undefined);
    if (!values.length) {
      pushFinding(findings, seen, {
        id: "export-compliance.missing",
        severity: "medium",
        title: "ITSAppUsesNonExemptEncryption is not set",
        detail:
          "Every upload asks about export compliance. Setting the key in Info.plist answers it consistently.",
        fix: "Add ITSAppUsesNonExemptEncryption (false when the app only uses exempt encryption such as HTTPS).",
      });
    } else if (CRYPTO_PATTERN.test(source) && values.includes(false)) {
      pushFinding(findings, seen, {
        id: "export-compliance.crypto",
        severity: "high",
        title: "Export compliance says no, but the app uses crypto APIs",
        detail:
          "Source uses CryptoKit, CommonCrypto or SecKey while ITSAppUsesNonExemptEncryption is false. A wrong answer is a compliance problem even when review passes.",
        fix: "Answer export compliance for the encryption the app actually uses, and upload the required documentation if it is non-exempt.",
      });
    }
  }

  // 5. Listing metadata ----------------------------------------------------
  if (metadata.length) {
    const locales = [...new Set(metadata.map((entry) => entry.locale))].sort();
    checked.push(`App Store listing metadata (${locales.length} locale(s))`);
    const defaultLocale = locales.includes("en-US") ? "en-US" : locales[0];
    for (const entry of metadata) {
      const value = entry.content.trim();
      const limit = METADATA_LIMITS[entry.field];
      if (limit && value.length > limit.limit) {
        pushFinding(findings, seen, {
          id: `metadata.limit.${entry.field}`,
          severity: limit.severity,
          title: `${entry.field} exceeds ${limit.limit} characters (${entry.locale})`,
          detail: `${value.length} characters. App Store Connect rejects the upload over the limit.`,
          file: entry.file,
          guideline: "2.3",
          fix: "Shorten the text without dropping the product value.",
        });
      }
      if (/\b(todo|tbd|lorem ipsum|placeholder|xxx)\b/i.test(value)) {
        pushFinding(findings, seen, {
          id: `metadata.placeholder.${entry.field}`,
          severity: "high",
          title: `Placeholder text in ${entry.field} (${entry.locale})`,
          detail: `"${value.slice(0, 80)}"`,
          file: entry.file,
          guideline: "2.3",
          fix: "Write the real listing copy.",
        });
      }
      if (
        ["name", "subtitle", "description", "promotional_text"].includes(
          entry.field
        ) &&
        /\b(android|google play|windows phone)\b/i.test(value)
      ) {
        pushFinding(findings, seen, {
          id: `metadata.other-platform.${entry.field}`,
          severity: "medium",
          title: `Other platform mentioned in ${entry.field} (${entry.locale})`,
          detail:
            "Apple rejects listings that present the app as a cross-platform port or advertise a competing store.",
          file: entry.file,
          guideline: "2.3.10",
          fix: "Describe only the iOS app in App Store metadata.",
        });
      }
      if (
        ["description", "promotional_text", "release_notes"].includes(
          entry.field
        ) &&
        /\b(coming soon|will be available|future release|not yet implemented)\b/i.test(
          value
        )
      ) {
        pushFinding(findings, seen, {
          id: `metadata.future.${entry.field}`,
          severity: "high",
          title: `Future functionality in ${entry.field} (${entry.locale})`,
          detail: "Describing unreleased features is a rejection cause.",
          file: entry.file,
          guideline: "2.3.1",
          fix: "Describe only what the submitted build does.",
        });
      }
      if (
        ["name", "subtitle", "description", "promotional_text"].includes(
          entry.field
        ) &&
        /(#1\b|number one|best app|top rated|award[- ]winning)/i.test(value)
      ) {
        pushFinding(findings, seen, {
          id: `metadata.claim.${entry.field}`,
          severity: "medium",
          title: `Unverifiable claim in ${entry.field} (${entry.locale})`,
          detail: "Ranking and award claims need to be verifiable.",
          file: entry.file,
          guideline: "2.3.1",
          fix: "Remove the claim or replace it with something the app shows.",
        });
      }
      if (
        ["privacy_url", "support_url", "marketing_url"].includes(entry.field) &&
        value &&
        !/^https?:\/\/\S+$/.test(value)
      ) {
        pushFinding(findings, seen, {
          id: `metadata.url.${entry.field}`,
          severity: "high",
          title: `Invalid ${entry.field} (${entry.locale})`,
          detail: `"${value}" is not an http(s) URL.`,
          file: entry.file,
          guideline: "2.3",
          fix: "Use a live https URL.",
        });
      }
    }
    const defaultFields = new Set(
      metadata
        .filter((entry) => entry.locale === defaultLocale)
        .map((entry) => entry.field)
    );
    for (const field of METADATA_REQUIRED) {
      if (!defaultFields.has(field)) {
        pushFinding(findings, seen, {
          id: `metadata.required.${field}`,
          severity:
            field === "name" || field === "description" ? "high" : "medium",
          title: `Missing ${field} (${defaultLocale})`,
          detail: `No ${field}.txt in the default locale metadata.`,
          guideline: "2.3",
          fix: `Add ${field}.txt to fastlane metadata for the default locale.`,
        });
      }
    }
    if (!defaultFields.has("copyright")) {
      pushFinding(findings, seen, {
        id: "metadata.required.copyright",
        severity: "low",
        title: `Missing copyright (${defaultLocale})`,
        detail: "The copyright field is displayed on the App Store.",
        guideline: "2.3",
        fix: "Add copyright.txt with the rights holder and year.",
      });
    }
  } else {
    skipped.push(
      "Listing metadata: no fastlane metadata directory found (pull it from App Store Connect first)"
    );
  }

  // 6. Upstream guard ------------------------------------------------------
  if (input.upstream) {
    const upstream = input.upstream;
    if (upstream.ran && upstream.verdict === "blocked") {
      pushFinding(findings, seen, {
        id: "upstream.guard.blocked",
        severity: "critical",
        title: "app-store-compliance guard reported critical risks",
        detail:
          "The upstream guard scanned the project and printed BLOCKED. Its findings are in the report's upstream section.",
        fix: "Fix each [CRITICAL] line it printed, then run the scan again.",
      });
    } else if (upstream.ran && upstream.verdict === "stale") {
      pushFinding(findings, seen, {
        id: "upstream.guard.stale",
        severity: "medium",
        title: "app-store-compliance rule pack is stale",
        detail: "The upstream checkout is more than 60 days old.",
        fix: "Run git pull in the app-store-compliance checkout and scan again.",
      });
    } else if (!upstream.ran) {
      skipped.push(
        upstream.output ??
          "Upstream guard: no app-store-compliance checkout found"
      );
    }
  } else {
    skipped.push(
      "Upstream guard: not requested (pass upstream: true and set APP_STORE_COMPLIANCE_HOME)"
    );
  }

  // What a scan cannot prove.
  skipped.push(
    "Developer account, agreements, tax and banking state (App Store Connect)",
    "Live listing text (pull it into fastlane metadata first)",
    "Whether the demo account works against the live backend",
    "Whether declared privacy answers match each SDK's runtime behavior"
  );

  const sorted = [...findings].sort((a, b) => {
    const order: Severity[] = ["critical", "high", "medium", "low"];
    const delta = order.indexOf(a.severity) - order.indexOf(b.severity);
    if (delta) return delta;
    return (
      (a.file ?? "").localeCompare(b.file ?? "") || a.id.localeCompare(b.id)
    );
  });
  return {
    root: input.root,
    scannedAt: input.scannedAt ?? new Date().toISOString(),
    verdict: verdictFor(sorted),
    counts: severityCounts(sorted),
    findings: sorted,
    checked,
    skipped,
    upstream: input.upstream,
  };
}

// ---------------------------------------------------------------------------
// Report rendering
// ---------------------------------------------------------------------------

const VERDICT_LABEL: Record<ComplianceVerdict, string> = {
  blocked: "BLOCKED",
  review: "NEEDS REVIEW",
  clear: "CLEAR",
};

export function renderComplianceReport(report: ComplianceReport): string {
  const lines: string[] = [];
  lines.push("# App Store compliance report", "");
  lines.push(`- Project: \`${report.root}\``);
  lines.push(`- Scanned: ${report.scannedAt}`);
  lines.push(`- Verdict: **${VERDICT_LABEL[report.verdict]}**`);
  lines.push(
    `- Findings: ${report.counts.critical} critical, ${report.counts.high} high, ${report.counts.medium} medium, ${report.counts.low} low`
  );
  lines.push("");
  if (report.verdict === "clear") {
    lines.push(
      "No critical or high risk was found in the code and metadata that was scanned. This is not an approval: the reviewer still checks what a scan cannot see.",
      ""
    );
  }
  for (const severity of ["critical", "high", "medium", "low"] as Severity[]) {
    const group = report.findings.filter(
      (finding) => finding.severity === severity
    );
    if (!group.length) continue;
    lines.push(`## ${severity[0].toUpperCase() + severity.slice(1)}`, "");
    for (const finding of group) {
      lines.push(`### \`${finding.id}\` ${finding.title}`, "");
      if (finding.guideline)
        lines.push(`- **Guideline:** ${finding.guideline}`);
      if (finding.file) lines.push(`- **Where:** \`${finding.file}\``);
      lines.push(`- **Why:** ${finding.detail}`);
      lines.push(`- **Fix:** ${finding.fix}`);
      lines.push("");
    }
  }
  if (report.upstream) {
    const upstream = report.upstream;
    lines.push("## Upstream guard", "");
    lines.push(`- Ran: ${upstream.ran ? "yes" : "no"}`);
    if (upstream.checkout) lines.push(`- Checkout: \`${upstream.checkout}\``);
    if (upstream.exitCode !== undefined)
      lines.push(`- Exit code: ${upstream.exitCode}`);
    if (upstream.verdict) lines.push(`- Verdict: ${upstream.verdict}`);
    if (upstream.output) {
      lines.push("", "\`\`\`text", upstream.output.trimEnd(), "\`\`\`");
    }
    lines.push("");
  }
  lines.push("## What was checked", "");
  for (const item of report.checked) lines.push(`- ${item}`);
  lines.push("", "## What this scan cannot check", "");
  for (const item of report.skipped) lines.push(`- ${item}`);
  lines.push("");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Submit guard
// ---------------------------------------------------------------------------

const SUBMIT_PATTERNS: RegExp[] = [
  /\baltool\b[^\n]*--upload-app/i,
  /\bnotarytool\b[^\n]*\bsubmit\b/i,
  /\bfastlane\b[^\n]*\b(deliver|pilot|supply)\b/i,
  /\beas\s+submit\b/i,
  /\biTMSTransporter\b/i,
];

/** True when a shell command uploads or submits a build to a store. */
export function isSubmitCommand(command: string): boolean {
  return SUBMIT_PATTERNS.some((pattern) => pattern.test(command));
}

export interface ComplianceState {
  verdict: ComplianceVerdict;
  at: string;
  reportPath?: string;
  critical: number;
  high: number;
}

export const COMPLIANCE_STORAGE_KEY = "compliance-last-report";

export interface KeyValueStorage {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

function isComplianceState(value: unknown): value is ComplianceState {
  if (typeof value !== "object" || value === null) return false;
  const state = value as Record<string, unknown>;
  return (
    (state.verdict === "blocked" ||
      state.verdict === "review" ||
      state.verdict === "clear") &&
    typeof state.at === "string" &&
    typeof state.critical === "number" &&
    typeof state.high === "number" &&
    (state.reportPath === undefined || typeof state.reportPath === "string")
  );
}

export async function readComplianceState(
  storage: KeyValueStorage
): Promise<ComplianceState | undefined> {
  const value = await storage.get(COMPLIANCE_STORAGE_KEY);
  return isComplianceState(value) ? value : undefined;
}

export async function recordComplianceState(
  storage: KeyValueStorage,
  report: ComplianceReport,
  reportPath?: string
): Promise<ComplianceState> {
  const state: ComplianceState = {
    verdict: report.verdict,
    at: report.scannedAt,
    critical: report.counts.critical,
    high: report.counts.high,
  };
  if (reportPath) state.reportPath = reportPath;
  await storage.set(COMPLIANCE_STORAGE_KEY, state);
  return state;
}

export interface SubmitGate {
  ask: boolean;
  message: string;
}

/** Decide whether a store upload should be confirmed first. */
export function submitGate(state: ComplianceState | undefined): SubmitGate {
  if (!state) {
    return {
      ask: true,
      message:
        "App Store submission guard: no apple_compliance report has run in this session. Run the apple_compliance tool first (skill: ios-app-store-compliance), or approve to upload anyway.",
    };
  }
  if (state.verdict === "blocked") {
    return {
      ask: true,
      message: `App Store submission guard: the last compliance report is BLOCKED (${state.critical} critical, ${state.high} high). Fix the findings and rerun apple_compliance, or approve to upload anyway.${
        state.reportPath ? " Report: " + state.reportPath : ""
      }`,
    };
  }
  return { ask: false, message: "" };
}

// ---------------------------------------------------------------------------
// Optional upstream checkout
// ---------------------------------------------------------------------------

/** Locate the upstream guard script from APP_STORE_COMPLIANCE_HOME or the default clone. */
export function upstreamGuardPath(
  env: Record<string, string | undefined>,
  home: string
): string | undefined {
  const checkout =
    env.APP_STORE_COMPLIANCE_HOME ??
    join(home, "repositories", "app-store-compliance");
  const guard = join(
    checkout,
    "agent-os",
    "hooks",
    "app-store-compliance-guard.sh"
  );
  return existsSync(guard) ? guard : undefined;
}

export function parseGuardVerdict(output: string): UpstreamResult["verdict"] {
  if (/^BLOCKED\./m.test(output)) return "blocked";
  if (/^CLEAR\./m.test(output)) return "clear";
  if (/Rule pack STALE\./i.test(output)) return "stale";
  if (/^NOT CHECKED\./m.test(output)) return "not-checked";
  return "unknown";
}
