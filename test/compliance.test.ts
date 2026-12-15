import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  collectProjectFiles,
  COMPLIANCE_STORAGE_KEY,
  isSubmitCommand,
  metadataEntry,
  parseGuardVerdict,
  parseXmlPlist,
  readComplianceState,
  recordComplianceState,
  renderComplianceReport,
  scanCompliance,
  severityCounts,
  submitGate,
  upstreamGuardPath,
  verdictFor,
  type ComplianceState,
  type KeyValueStorage,
  type ScannedFile,
} from "../src/lib/compliance.ts";

const tempDirs: string[] = [];
async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "compliance-test-"));
  tempDirs.push(dir);
  return dir;
}
afterEach(async () => {
  while (tempDirs.length)
    await rm(tempDirs.pop()!, { recursive: true, force: true });
});

function file(path: string, content = ""): ScannedFile {
  return { path, content };
}

const INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key>
  <string>com.example.app</string>
  <key>ITSAppUsesNonExemptEncryption</key>
  <false/>
</dict>
</plist>`;

const INFO_PLIST_CAMERA = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSCameraUsageDescription</key>
  <string>Scan receipts with the camera.</string>
  <key>ITSAppUsesNonExemptEncryption</key>
  <false/>
</dict>
</plist>`;

const MANIFEST = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSPrivacyTracking</key>
  <false/>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>CA92.1</string>
      </array>
    </dict>
  </array>
  <key>NSPrivacyCollectedDataTypes</key>
  <array/>
</dict>
</plist>`;

function scan(files: ScannedFile[], extra: Record<string, unknown> = {}) {
  return scanCompliance({
    root: "/app",
    files,
    scannedAt: "2026-12-14T10:00:00Z",
    ...extra,
  });
}

describe("parseXmlPlist", () => {
  test("parses dicts, arrays, strings, numbers and booleans", () => {
    const value = parseXmlPlist(`<plist><dict>
      <key>name</key><string>App</string>
      <key>count</key><integer>3</integer>
      <key>flag</key><true/>
      <key>list</key><array><string>a</string><string>b</string></array>
    </dict></plist>`);
    expect(value).toEqual({
      name: "App",
      count: 3,
      flag: true,
      list: ["a", "b"],
    });
  });

  test("ignores XML comments, including markup inside them", () => {
    const value = parseXmlPlist(`<plist>
    <!-- <key>fake</key><string>evil</string> -->
    <dict>
      <!-- comment before a key -->
      <key>name</key><string>App</string>
    </dict>
  </plist>`);
    expect(value).toEqual({ name: "App" });
  });

  test("returns undefined for unreadable input", () => {
    expect(parseXmlPlist("")).toBeUndefined();
    expect(parseXmlPlist("<plist><dict><key>a</key></dict></plist>")).toEqual(
      {}
    );
  });
});

describe("metadataEntry", () => {
  test("recognises fastlane metadata files", () => {
    expect(metadataEntry(file("fastlane/metadata/en-US/name.txt"))).toEqual({
      locale: "en-US",
      field: "name",
    });
  });

  test("ignores review information and ordinary files", () => {
    expect(
      metadataEntry(file("fastlane/metadata/review_information/notes.txt"))
    ).toBeUndefined();
    expect(metadataEntry(file("src/App.swift"))).toBeUndefined();
  });
});

describe("scanCompliance", () => {
  test("blocks on a missing purpose string", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/Camera.swift", "let d = AVCaptureDevice.default(for: .video)"),
    ]);
    expect(report.verdict).toBe("blocked");
    expect(report.findings.map((f) => f.id)).toContain(
      "purpose-string.missing.NSCameraUsageDescription"
    );
  });

  test("accepts a real purpose string", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST_CAMERA),
      file("App/Camera.swift", "AVCaptureDevice.default(for: .video)"),
    ]);
    expect(report.findings.some((f) => f.id.startsWith("purpose-string"))).toBe(
      false
    );
  });

  test("flags a placeholder purpose string", () => {
    const plist = INFO_PLIST.replace(
      "</dict>",
      "<key>NSCameraUsageDescription</key><string>TODO</string></dict>"
    );
    const report = scan([
      file("App/Info.plist", plist),
      file("App/Camera.swift", "AVCaptureDevice.default(for: .video)"),
    ]);
    expect(report.findings.map((f) => f.id)).toContain(
      "purpose-string.placeholder.NSCameraUsageDescription"
    );
  });

  test("reports a missing Info.plist once", () => {
    const report = scan([
      file(
        "App/Camera.swift",
        "AVCaptureDevice.default(for: .video); CLLocationManager()"
      ),
    ]);
    expect(
      report.findings.filter((f) => f.id === "info-plist.missing")
    ).toHaveLength(1);
    expect(report.verdict).toBe("blocked");
  });

  test("flags a missing privacy manifest", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/Prefs.swift", 'UserDefaults.standard.set(1, forKey: "x")'),
    ]);
    expect(report.findings.map((f) => f.id)).toContain(
      "privacy-manifest.missing"
    );
  });

  test("flags a declared category without reasons", () => {
    const manifest = MANIFEST.replace(
      "<array>\n        <string>CA92.1</string>\n      </array>",
      "<array/>"
    );
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/PrivacyInfo.xcprivacy", manifest),
      file("App/Prefs.swift", "UserDefaults.standard"),
    ]);
    expect(report.findings.map((f) => f.id)).toContain(
      "privacy-reason.empty.NSPrivacyAccessedAPICategoryUserDefaults"
    );
  });

  test("flags tracking that is not declared", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/PrivacyInfo.xcprivacy", MANIFEST),
      file("App/Ads.swift", "ATTrackingManager.requestTrackingAuthorization"),
      file("App/Prefs.swift", "UserDefaults.standard"),
    ]);
    expect(report.findings.map((f) => f.id)).toContain(
      "privacy-tracking.undeclared"
    );
  });

  test("flags tracking without domains", () => {
    const manifest = MANIFEST.replace(
      "<key>NSPrivacyTracking</key>\n  <false/>",
      "<key>NSPrivacyTracking</key>\n  <true/>"
    );
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/PrivacyInfo.xcprivacy", manifest),
      file("App/Ads.swift", "ATTrackingManager.requestTrackingAuthorization"),
      file("App/Prefs.swift", "UserDefaults.standard"),
    ]);
    expect(report.findings.map((f) => f.id)).toContain(
      "privacy-tracking.domains"
    );
  });

  test("flags collected data that is empty while analytics is used", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/PrivacyInfo.xcprivacy", MANIFEST),
      file("App/Analytics.swift", "import FirebaseAnalytics"),
    ]);
    expect(report.findings.map((f) => f.id)).toContain(
      "privacy-collected-data.empty"
    );
  });

  test("flags a missing account deletion flow and demo account", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/Login.swift", "Auth0.login()"),
    ]);
    const ids = report.findings.map((f) => f.id);
    expect(ids).toContain("account-deletion.missing");
    expect(ids).toContain("demo-account.missing");
  });

  test("accepts deletion and demo evidence", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/Login.swift", "Auth0.login(); func deleteAccount() {}"),
      file(
        "fastlane/metadata/review_information/demo_user.txt",
        "reviewer@example.com"
      ),
    ]);
    const ids = report.findings.map((f) => f.id);
    expect(ids).not.toContain("account-deletion.missing");
    expect(ids).not.toContain("demo-account.missing");
  });

  test("flags purchases without restore and without legal links", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/Pay.swift", "import StoreKit; Product.products(for: [])"),
    ]);
    const ids = report.findings.map((f) => f.id);
    expect(ids).toContain("iap.restore-missing");
    expect(ids).toContain("iap.terms-links");
  });

  test("flags export compliance gaps", () => {
    const noKey = INFO_PLIST.replace(
      "  <key>ITSAppUsesNonExemptEncryption</key>\n  <false/>\n",
      ""
    );
    const missing = scan([file("App/Info.plist", noKey)]);
    expect(missing.findings.map((f) => f.id)).toContain(
      "export-compliance.missing"
    );
    const wrong = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/Crypto.swift", "import CryptoKit"),
    ]);
    expect(wrong.findings.map((f) => f.id)).toContain(
      "export-compliance.crypto"
    );
  });

  test("flags background location without a purpose string", () => {
    const plist = INFO_PLIST.replace(
      "</dict>",
      "<key>UIBackgroundModes</key><array><string>location</string></array></dict>"
    );
    const report = scan([file("App/Info.plist", plist)]);
    expect(report.findings.map((f) => f.id)).toContain(
      "background-location.purpose"
    );
  });

  test("audits listing metadata", () => {
    const longName = "x".repeat(31);
    const report = scan([
      file("fastlane/metadata/en-US/name.txt", longName),
      file(
        "fastlane/metadata/en-US/description.txt",
        "Coming soon to Android! #1 best app"
      ),
      file("fastlane/metadata/en-US/privacy_url.txt", "not-a-url"),
      file(
        "fastlane/metadata/en-US/support_url.txt",
        "https://example.com/support"
      ),
    ]);
    const ids = report.findings.map((f) => f.id);
    expect(ids).toContain("metadata.limit.name");
    expect(ids).toContain("metadata.future.description");
    expect(ids).toContain("metadata.other-platform.description");
    expect(ids).toContain("metadata.claim.description");
    expect(ids).toContain("metadata.url.privacy_url");
    expect(ids).toContain("metadata.required.copyright");
  });

  test("flags placeholder metadata", () => {
    const report = scan([file("fastlane/metadata/en-US/subtitle.txt", "TODO")]);
    expect(report.findings.map((f) => f.id)).toContain(
      "metadata.placeholder.subtitle"
    );
  });

  test("notes a stale upstream rule pack", () => {
    const report = scan([], {
      upstream: { ran: true, verdict: "stale", output: "Rule pack STALE." },
    });
    expect(report.findings.map((f) => f.id)).toContain("upstream.guard.stale");
  });

  test("adds a critical finding when the upstream guard is blocked", () => {
    const report = scan([], {
      upstream: { ran: true, verdict: "blocked", exitCode: 2 },
    });
    expect(report.verdict).toBe("blocked");
    expect(report.findings.map((f) => f.id)).toContain(
      "upstream.guard.blocked"
    );
  });

  test("records when the upstream guard was not run", () => {
    const report = scan([], {
      upstream: { ran: false, output: "No checkout" },
    });
    expect(report.skipped).toContain("No checkout");
  });

  test("is clear with no findings and always lists blind spots", () => {
    const report = scan([file("App/Info.plist", INFO_PLIST)]);
    expect(report.verdict).toBe("clear");
    expect(report.counts).toEqual({ critical: 0, high: 0, medium: 0, low: 0 });
    expect(report.skipped.some((s) => s.includes("Developer account"))).toBe(
      true
    );
  });
});

describe("severityCounts and verdictFor", () => {
  test("counts severities and picks the verdict", () => {
    const findings = [
      { id: "a", severity: "high" as const, title: "", detail: "", fix: "" },
      {
        id: "b",
        severity: "critical" as const,
        title: "",
        detail: "",
        fix: "",
      },
      { id: "c", severity: "high" as const, title: "", detail: "", fix: "" },
    ];
    expect(severityCounts(findings)).toEqual({
      critical: 1,
      high: 2,
      medium: 0,
      low: 0,
    });
    expect(verdictFor(findings)).toBe("blocked");
    expect(verdictFor([findings[0]])).toBe("review");
    expect(verdictFor([])).toBe("clear");
  });
});

describe("renderComplianceReport", () => {
  test("renders verdict, findings and sections", () => {
    const report = scan([
      file("App/Info.plist", INFO_PLIST),
      file("App/Camera.swift", "AVCaptureDevice"),
    ]);
    const markdown = renderComplianceReport(report);
    expect(markdown).toContain("# App Store compliance report");
    expect(markdown).toContain("**BLOCKED**");
    expect(markdown).toContain(
      "purpose-string.missing.NSCameraUsageDescription"
    );
    expect(markdown).toContain("## What was checked");
    expect(markdown).toContain("## What this scan cannot check");
  });

  test("renders the upstream output", () => {
    const report = scan([], {
      upstream: {
        ran: true,
        checkout: "/repo",
        exitCode: 0,
        verdict: "clear",
        output: "CLEAR.",
      },
    });
    const markdown = renderComplianceReport(report);
    expect(markdown).toContain("## Upstream guard");
    expect(markdown).toContain("CLEAR.");
  });
});

describe("isSubmitCommand", () => {
  test("matches upload and submit commands", () => {
    expect(isSubmitCommand("xcrun altool --upload-app -f app.ipa")).toBe(true);
    expect(isSubmitCommand("xcrun notarytool submit app.zip")).toBe(true);
    expect(isSubmitCommand("bundle exec fastlane deliver")).toBe(true);
    expect(isSubmitCommand("fastlane pilot upload")).toBe(true);
    expect(isSubmitCommand("eas submit --platform ios")).toBe(true);
    expect(isSubmitCommand("xcrun iTMSTransporter")).toBe(true);
  });

  test("ignores builds and tests", () => {
    expect(isSubmitCommand("xcodebuild -scheme App test")).toBe(false);
    expect(isSubmitCommand("xcodebuild -exportArchive")).toBe(false);
    expect(isSubmitCommand("swift test")).toBe(false);
    expect(isSubmitCommand("xcrun altool --validate-app -f app.ipa")).toBe(
      false
    );
  });
});

function fakeStorage(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: KeyValueStorage = {
    async get(key) {
      return data.get(key);
    },
    async set(key, value) {
      data.set(key, value);
    },
  };
  return { storage, data };
}

describe("compliance state and submit gate", () => {
  const state: ComplianceState = {
    verdict: "blocked",
    at: "2026-12-14T10:00:00Z",
    critical: 2,
    high: 1,
  };

  test("round-trips state through storage", async () => {
    const { storage } = fakeStorage();
    expect(await readComplianceState(storage)).toBeUndefined();
    await recordComplianceState(
      storage,
      {
        root: "/app",
        scannedAt: "2026-12-14T10:00:00Z",
        verdict: "blocked",
        counts: { critical: 2, high: 1, medium: 0, low: 0 },
        findings: [],
        checked: [],
        skipped: [],
      },
      "/app/docs/qa/report.md"
    );
    expect(await readComplianceState(storage)).toEqual({
      ...state,
      reportPath: "/app/docs/qa/report.md",
    });
  });

  test("ignores malformed state", async () => {
    const { storage } = fakeStorage({
      [COMPLIANCE_STORAGE_KEY]: { verdict: "nope" },
    });
    expect(await readComplianceState(storage)).toBeUndefined();
  });

  test("asks when there is no report or the report is blocked", () => {
    expect(submitGate(undefined).ask).toBe(true);
    expect(submitGate(state).ask).toBe(true);
    expect(submitGate(state).message).toContain("BLOCKED");
    expect(submitGate({ ...state, verdict: "review" }).ask).toBe(false);
    expect(submitGate({ ...state, verdict: "clear" }).ask).toBe(false);
  });
});

describe("upstream checkout", () => {
  test("finds the guard in APP_STORE_COMPLIANCE_HOME", async () => {
    const dir = await tempDir();
    await mkdir(join(dir, "agent-os/hooks"), { recursive: true });
    await writeFile(
      join(dir, "agent-os/hooks/app-store-compliance-guard.sh"),
      "#!/bin/sh\n"
    );
    expect(
      upstreamGuardPath({ APP_STORE_COMPLIANCE_HOME: dir }, "/home/u")
    ).toBe(join(dir, "agent-os/hooks/app-store-compliance-guard.sh"));
  });

  test("falls back to the default clone path and returns undefined when absent", async () => {
    const home = await tempDir();
    expect(upstreamGuardPath({}, home)).toBeUndefined();
    const checkout = join(
      home,
      "repositories/app-store-compliance/agent-os/hooks"
    );
    await mkdir(checkout, { recursive: true });
    await writeFile(
      join(checkout, "app-store-compliance-guard.sh"),
      "#!/bin/sh\n"
    );
    expect(upstreamGuardPath({}, home)).toBe(
      join(checkout, "app-store-compliance-guard.sh")
    );
  });

  test("parses the guard verdict lines", () => {
    expect(parseGuardVerdict("BLOCKED. 2 critical")).toBe("blocked");
    expect(parseGuardVerdict("CLEAR. reviewer still checks")).toBe("clear");
    expect(parseGuardVerdict("Rule pack STALE. pull")).toBe("stale");
    expect(parseGuardVerdict("NOT CHECKED. no project")).toBe("not-checked");
    expect(parseGuardVerdict("something else")).toBe("unknown");
  });
});

describe("collectProjectFiles", () => {
  test("reads text files and skips dependencies", async () => {
    const root = await tempDir();
    await mkdir(join(root, "App"), { recursive: true });
    await mkdir(join(root, "node_modules/pkg"), { recursive: true });
    await writeFile(join(root, "App/Info.plist"), INFO_PLIST);
    await writeFile(join(root, "App/App.swift"), "import SwiftUI");
    await writeFile(join(root, "App/notes.bin"), "ignored");
    await writeFile(join(root, "node_modules/pkg/index.js"), "AVCaptureDevice");
    const files = await collectProjectFiles(root);
    const paths = files.map((f) => f.path).sort();
    expect(paths).toEqual(["App/App.swift", "App/Info.plist"]);
  });
});
