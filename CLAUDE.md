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
