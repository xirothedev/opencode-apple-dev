---
name: ios-app-store-compliance
description: Pre-submission App Store compliance for iOS apps. Use before uploading to App Store Connect, after a rejection, or when the user mentions App Store review, rejection, privacy manifest, purpose strings, account deletion, subscription rules, demo account or export compliance.
---

# iOS App Store Compliance

Goal: catch the rejection causes a scan can prove, and be honest about what needs a person.

## 1. Scan the project

Run `apple_compliance` from the project root. It writes `compliance-<timestamp>.md` and `.json` into the project QA directory and records the report in the evidence ledger.

- `blocked` - fix every critical finding, then scan again.
- `review` - read each high finding; fix it or justify it.
- `clear` - no critical risk in the code that was scanned. This is not an approval.

## 2. Load the upstream playbook when you need depth

Do not copy or pin it. Read the current skill on demand:

```bash
npx skills@latest use mjmirza/app-store-compliance@app-store-compliance
```

It brings the rejection taxonomy, the appeal playbook, per-app-type maps, regulatory deadlines and the account readiness checklist. Follow its instructions for the project, but treat Google Play sections as out of scope unless the project ships Android too.

If a checkout exists at `APP_STORE_COMPLIANCE_HOME` (or `~/repositories/app-store-compliance`), call `apple_compliance` with `upstream: true` to run its guard as well.

## 3. Walk what the scan cannot see

- Developer account is active, agreements accepted, tax and banking done.
- App record exists; bundle id and SKU match the build.
- A demo account with a live backend is in the review notes when the app requires login.
- Privacy policy and support URLs are live and match what the app and its SDKs really do.
- Every third-party SDK's privacy manifest and data collection matches your answers.
- Export compliance answers match the encryption the app actually uses.
- Subscription products exist, are localized, and the app shows terms and privacy links.
- Screenshots, description and keywords describe the build being submitted.

## 4. Report

Summarize the verdict, findings by severity, what you fixed, what remains, and the report paths. Never say the app will be approved; the reviewer decides.
