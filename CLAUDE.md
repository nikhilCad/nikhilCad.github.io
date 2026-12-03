# CLAUDE.md

## Git
- Do not change git state at all: no commit, amend, push, branch, checkout, merge, rebase, reset, stash or tag. Only edit files; I review and commit myself. Read-only git (status, diff, log) is fine.
- If I ever do ask for a commit: no `Co-Authored-By: Claude` or "Generated with Claude Code" lines. Commits are authored by me alone.

## Themes
- Each theme is a self-contained folder `theme/<name>/` (templates + `style.css`); `theme:` in `site.yml` picks the live one.
- A new look goes in a new `theme/<name>/` folder. Only edit the theme you were asked to work on; never modify or delete the others, they're kept for safe keeping.

## Favicon
- `files/favicon.svg` is the source, shared by every theme. After editing it, regenerate the `.ico`:
  `magick -background none -density 600 files/favicon.svg -define icon:auto-resize=48,32,16 files/favicon.ico`

## npm
- Every npm project (`demos/*/`) uses the public registry only: keep an `.npmrc` with `registry=https://registry.npmjs.org/` and `save-exact=true`. Never commit a lockfile with `resolved` URLs from a private mirror (e.g. corp JFrog); CI can't reach it.
- Pin exact versions in `package.json` (no `^`/`~`) and commit `package-lock.json` so every package is locked to its sha512 `integrity` hash; install with `npm ci`, not `npm install`, to block supply-chain swaps.
- After any dependency change: `grep -c jfrog package-lock.json` must be 0 and `npm audit` must be clean.
