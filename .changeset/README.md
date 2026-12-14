# Changesets

Every user-facing change comes with a changeset: a small Markdown file that records the bump
(`patch`, `minor`, `major`) and the changelog entry.

```sh
bun run changeset          # answer the prompts, commit the generated .changeset/*.md
```

The release workflow opens a **Version Packages** PR that applies every pending changeset
(`changeset version`: bumps package.json and CHANGELOG.md). Merging that PR lets the same
workflow publish to npm (`changeset publish`).

Do not edit CHANGELOG.md by hand and do not bump versions in feature PRs; both are done by
`changeset version`.
