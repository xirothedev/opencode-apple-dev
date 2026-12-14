# Liquid Glass

Liquid Glass is the iOS 26 system material: it blurs and reflects what is behind it, reacts to touch, and can merge with nearby glass shapes. Use the SwiftUI APIs below instead of custom blurs.

## Availability

Gate every use and keep the layout identical in the fallback:

```swift
if #available(iOS 26, *) {
    content.glassEffect(.regular, in: .rect(cornerRadius: 16))
} else {
    content
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16))
}
```

## Core API

- `.glassEffect(_ glass: Glass = .regular, in shape: some Shape = Capsule(), isEnabled: Bool = true)` - applies the material. Defaults to a regular capsule.
- Shapes: `.capsule` (default), `.rect(cornerRadius:)`, `.circle`.
- Variants: `.regular`; `.tint(Color)` for emphasis; `.interactive()` (or `.interactive(true)`) to react to touch and pointer.
- `GlassEffectContainer(spacing:)` - wraps multiple glass views so they sample and blend together. `spacing` controls when neighboring effects merge.
- `.glassEffectUnion(id:namespace:)` - treats several glass shapes as one for blending.
- `.glassEffectID("id", in: namespace)` - gives an element an identity for morphing between layouts.
- `.buttonStyle(.glass)` and `.buttonStyle(.glassProminent)` - native glass buttons.

## Modifier order

Apply glass after layout and appearance modifiers, and before anything that should not affect it:

```swift
Text("Filter")
    .padding(.horizontal, 16)
    .padding(.vertical, 8)
    .glassEffect(.regular.interactive(), in: .capsule)
```

A background or clip added after the glass can hide it; a frame added after it changes the glass shape, not the content.

## Container composition

- Two or more glass elements on screen belong in one `GlassEffectContainer`.
- Tune `spacing` against the real layout: too large and nothing merges, too small and unrelated elements fuse.
- Avoid one container per element; that defeats blending and costs more.
- Nested containers are a smell; flatten the hierarchy.

```swift
GlassEffectContainer(spacing: 12) {
    HStack(spacing: 12) {
        chip("All").glassEffect(.regular, in: .capsule)
        chip("Recent").glassEffect(.regular, in: .capsule)
    }
}
```

## Morphing

When a glass element moves or changes shape with animation, give it a namespace identity:

```swift
@Namespace private var glass

if isExpanded {
    detailCard.glassEffectID("card", in: glass)
} else {
    thumbnail.glassEffectID("card", in: glass)
}
```

Animate the state change with `withAnimation`; SwiftUI interpolates the shape between the two identities. Use `glassEffectUnion` instead when elements should stay separate but blend as one.

## Button styles

- `.buttonStyle(.glass)` for standard toolbar and chip actions.
- `.buttonStyle(.glassProminent)` for the primary action on a surface.
- Tint the intent, not the material: `.tint(.accentColor)` together with the glass style.
- Do not mark decorative surfaces `.interactive()`; they will respond like buttons.

## Review checklist

- Availability: `#available(iOS 26, *)` present, fallback intentional.
- Composition: multiple glass views inside one container.
- Order: glass after layout and appearance modifiers.
- Interactivity: only on elements that respond.
- Transitions: morphing uses `glassEffectID` with a shared namespace.
- Consistency: shapes, tint, and spacing agree across related elements.

## Implementation checklist

1. List the elements and their prominence (regular, tinted, interactive).
2. Choose one shape family and stick to it.
3. Wrap grouped elements in a container and tune spacing.
4. Add morphing only where the hierarchy animates.
5. Provide the pre-iOS 26 fallback and build for both targets.