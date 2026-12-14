# Documentation site

The user documentation for opencode-apple-dev, built with
[Fumadocs](https://fumadocs.dev) on Next.js. Content lives in `content/docs`.

## Commands

```sh
bun install
bun run dev          # http://localhost:3000
bun run build        # production build
bun run types:check  # typecheck the app
bun run check:docs   # links, reference coverage and cross-links
```

## Content layout

- `content/docs/quickstart.mdx` - shortest path to a working install.
- `content/docs/learn/` - concepts in learning order.
- `content/docs/guides/` - one task per page.
- `content/docs/reference/` - one entry per public tool, skill, agent, command and environment variable.

`scripts/check-docs.ts` enforces the structural rules; see
[CONTRIBUTING.md](../CONTRIBUTING.md) for the review checklist.
