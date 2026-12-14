# Documentation site

The user documentation for opencode-apple-dev, built with
[Fumadocs](https://fumadocs.dev) on [Next.js](https://nextjs.org/docs). Content lives in `content/docs`.

## Commands

```sh
bun install
bun run dev          # http://localhost:3000
bun run build        # production build
bun run types:check  # typecheck the app
bun run check:docs   # links, reference coverage and cross-links
```

## Deployment

[GitHub Pages](https://docs.github.com/en/pages) serves the site at <https://xirothedev.github.io/opencode-apple-dev/>. The
`Deploy docs` workflow (`.github/workflows/pages.yml`) builds a static export on
every push that touches `website/` and deploys `out/` as the Pages artifact.

The site is a project page, so it lives under a path prefix. The workflow reads
`base_path` from `actions/configure-pages` and passes it as
`NEXT_PUBLIC_BASE_PATH`; local builds leave it empty and serve from `/`.
Because the export is static, `proxy.ts` is gone and search uses the
pre-rendered `/api/search` index (`staticGET`) filtered in the browser.

## Content layout

- `content/docs/quickstart.mdx` - shortest path to a working install.
- `content/docs/learn/` - concepts in learning order.
- `content/docs/guides/` - one task per page.
- `content/docs/reference/` - one entry per public tool, skill, agent, command and environment variable.

`scripts/check-docs.ts` enforces the structural rules; see
[CONTRIBUTING.md](../CONTRIBUTING.md) for the review checklist.
