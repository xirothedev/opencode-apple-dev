---
name: SwiftUI Liquid Glass
description: Use when implementing, improving, or reviewing iOS 26+ Liquid Glass in SwiftUI, including glassEffect composition, availability fallbacks, and design fit.
---

# SwiftUI Liquid Glass

Liquid Glass is a system material that blurs and reflects the content behind it and reacts to touch. Use the native SwiftUI APIs and Apple's design guidance; hand-rolled blurs and gradients will not match system behavior or adapt to context.

## When to use

- Adopting Liquid Glass in a new or existing feature.
- Reviewing glass usage for correctness, composition, and performance.
- Deciding where glass is appropriate and where it is not.

## Decision tree

1. **Reviewing existing UI** → inspect where glass is and is not appropriate; check modifier order, shape usage, and container placement; check `#available(iOS 26, *)` handling and the fallback.
2. **Improving a feature** → identify candidates (surfaces, chips, buttons, cards); group multiple glass elements in a `GlassEffectContainer`; switch to interactive glass only for tappable or focusable elements.
3. **Implementing new UI** → design the surfaces first (shape, prominence, grouping), add glass modifiers after layout and appearance modifiers, then add morphing only where the hierarchy changes with animation.

## Workflow

1. Identify the glass elements and their prominence: `.regular` for most surfaces, `.tint(Color)` for emphasis, `.interactive()` only when the element responds to touch or pointer.
2. Pick the shape deliberately: `.capsule` is the default, `.rect(cornerRadius:)` for cards and panels, `.circle` for round controls. Keep related elements on consistent shapes.
3. Wrap two or more glass views in `GlassEffectContainer(spacing:)`. Spacing controls when nearby effects merge, so tune it against the actual layout.
4. Apply `.glassEffect(...)` after layout and visual modifiers (frame, padding, background) and before modifiers that should not affect the glass.
5. For morphing, give elements `.glassEffectID("id", in: namespace)` with a shared `@Namespace`, or unite them with `.glassEffectUnion(id:namespace:)` when they should behave as one shape.
6. Prefer `.buttonStyle(.glass)` and `.buttonStyle(.glassProminent)` over hand-rolled glass buttons.
7. Gate everything with `#available(iOS 26, *)` and provide a non-glass fallback: `.ultraThinMaterial` in a matching `RoundedRectangle` or `Capsule`, preserving the same layout.
8. Build and check on an iOS 26 runtime (simulator or device) in both appearance modes; verify the fallback on an earlier deployment target.

## Review checklist

- **Availability**: `#available(iOS 26, *)` present, fallback looks intentional and not broken.
- **Composition**: multiple glass views live inside one `GlassEffectContainer`.
- **Order**: glass modifiers come after layout and appearance modifiers.
- **Interactivity**: `.interactive()` only on elements that actually respond.
- **Transitions**: morphing uses `glassEffectID` with a shared namespace, not ad hoc animations.
- **Consistency**: shapes, tinting, and spacing agree across related elements.

## Proof

- A build for the current deployment target, with the iOS 26 branch exercised when available.
- A screenshot or preview of the glass state and, when the fallback changed, of the fallback state.
- State explicitly which checks were verified and which OS or device could not be tested.

## Pitfalls

- Stacking custom `.background` blurs next to native glass.
- Putting every glass element in its own container, so merging never happens.
- Applying glass before a background or clip that then hides it.
- Marking decorative surfaces interactive, which makes them react like buttons.

## References

- `references/liquid-glass.md` - API details, container composition, morphing, button styles, and checklists.
