# SwiftUI Performance Code Smells

A catalog for code-first audits. Work in triage order: broad invalidation first, then identity, then main-thread work, then images, then layout and animation. Each entry: what it looks like, why it costs, and the fix.

## Triage order

1. Broad invalidation (observation fan-out, environment reads)
2. Unstable identity (lists, conditionals)
3. Main-thread work (formatting, sorting, decoding)
4. Image cost
5. Layout and animation complexity

## 1. Broad invalidation

**Smell:** a large view reads a large `@Observable` model, or an `ObservableObject` is observed by many views.

**Why:** on iOS 17+, every view whose body read the changed property is invalidated; with legacy `objectWillChange`, every observer is invalidated on any change.

**Fix:** pass narrow values into small subviews; split views so each reads one property; avoid injecting a global store into rows.

## 2. Unstable identity

**Smell:** `ForEach(items, id: \.self)`, index-based ids, ids that change on update, `AnyView` rows, inline filtering, or a top-level `if` swapping trees.

**Why:** changed identity destroys row state and recreates views; conditional roots tear down layout and state.

**Fix:** stable `Identifiable` ids; one constant view per element; filter and sort before the `ForEach`; localize conditions inside sections or through modifiers (`opacity`, `overlay`, `disabled`).

## 3. Main-thread work in body

**Smell:** `DateFormatter`, `NumberFormatter`, sorting/filtering, grouping, image resizing, or JSON parsing inside `body` or a computed property it uses.

**Why:** `body` runs on every update; O(n log n) work multiplies with scrolling and state changes.

**Fix:** cache formatters; precompute derived arrays in the model layer or in `onChange`; move parsing off the main thread.

```swift
// Avoid
Text(DateFormatter.relative.localizedString(from: date))

// Prefer
Text(date.relativeDescription)
```

## 4. Heavy init in body

**Smell:** creating services, formatters, arrays, or network clients inline in `body` (for example `Service()` inside a view builder).

**Why:** every update allocates again and may reset state.

**Fix:** hold long-lived objects in `@State`, the environment, or the model layer.

## 5. Image cost

**Smell:** `Image(uiImage: UIImage(data:))`, full-resolution remote images, resizing in `body`.

**Why:** decode and resize block frames and blow up memory.

**Fix:** downsample to the display size off the main thread, cache the prepared image, use `AsyncImage` only for small thumbnails.

## 6. Layout thrash

**Smell:** `GeometryReader` around list rows, long preference chains, deeply nested stacks, flexible frames inside lazy containers.

**Why:** each pass remeasures the tree; preferences bubble and re-run.

**Fix:** fixed sizes and aspect ratios, fewer nested layouts, derive geometry once at a stable level, no `GeometryReader` per cell.

## 7. Animation cost

**Smell:** `withAnimation` around a whole screen, `.animation(_:)` on a broad container, transitions on long lists.

**Why:** everything inside animates and interpolates every frame.

**Fix:** scope animations to the changing subtree, use explicit `value:` animations, do not animate the layout of large hierarchies.

## 8. `@State` as cache

**Smell:** storing derived data in `@State` that can go stale, or using `@State` to dodge recomputation.

**Why:** `@State` is view-owned lifetime, not memoization; it must be kept in sync by hand.

**Fix:** derive in the model layer, or update explicitly from inputs (`onChange(of:initial:)`) and invalidate when the source changes.

## 9. `.equatable()` everywhere

**Smell:** wrapping every subview in `.equatable()`.

**Why:** it helps only when equality is cheaper than recomputing the subtree and the inputs are truly value-semantic; reference types and closures often defeat it.

**Fix:** measure first; apply it to stable, value-typed subtrees with expensive bodies.

## Reporting

For each smell: file and line, the symptom it explains, confidence (suspicion vs trace-backed), the fix, and how to validate after the change.