# Performance Audit Report Template

Fill this in for every audit and keep the evidence links with it. Delete the guidance before sharing.

## Summary

One short paragraph: what was audited, the symptom, the top cause, and the expected impact of the fix. State whether the conclusion is code-level suspicion or trace-backed.

## Scope

- Target: `<view/feature and file paths>`
- Symptom: `<what the user sees>`
- Repro: `<exact steps>`
- Environment: `<device/simulator, OS, Xcode, Debug/Release>`
- Evidence: `<trace path, screenshots, metrics>`

## Findings

Repeat this block per issue, ordered by impact.

### 1. `<Issue title>`

- **Symptom:** `<what manifests differently>`
- **Likely cause:** `<invalidation, identity, main-thread work, image cost, layout, animation>`
- **Evidence:** `<file:line, trace marker, stack frame, screenshot>`
- **Confidence:** `<suspicion | trace-backed>`
- **Fix:** `<smallest change with the expected effect>`
- **Validation:** `<how to re-measure and what would prove the fix>`

### 2. `<Issue title>`

- **Symptom:**
- **Likely cause:**
- **Evidence:**
- **Confidence:**
- **Fix:**
- **Validation:**

## Metrics

| Metric | Before | After | Notes |
| --- | --- | --- | --- |
| CPU / time in view body | | | |
| Frame drops / hitches | | | |
| Memory peak | | | |

Only fill "After" with the same template, device, build configuration, and interaction. Otherwise leave it empty and say why.

## Fixes by effort

| Fix | Impact (high/medium/low) | Effort (S/M/L) | Risk |
| --- | --- | --- | --- |
| | | | |

## Next step

- [ ] Apply `<fix 1>` and re-capture.
- [ ] Ask for `<missing evidence>` if the cause is still unclear.
- [ ] Pair with `<other skill>` for `<runtime capture, memgraph, refactor>`.

## Notes

- `<anything unverified, or caveats about simulator vs device>`