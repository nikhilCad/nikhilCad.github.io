# nikhilcad.github.io

A static site. `build.py` turns markdown into HTML in `dist/`, and GitHub Actions
publishes `dist/` on every push to `master`.

## What's what

| Path | Edited by | What it is |
|---|---|---|
| `site.yml` | you | Name, profile blurb, social links, menu, redirects |
| `content/<section>/*.md` | you **and** Notes' `DB/Resume/build.py` | One page each, served at `/<section>/<file-name>/` |
| `files/` | you **and** Notes (resume PDF) | Copied into the site as-is: `files/images/x.png` is served at `/images/x.png` |
| `theme/<name>/` | you | One folder per look: HTML templates (`*.html`) and `style.css`. `theme:` in `site.yml` picks the default, served at `/`; every other theme is also built, at `/themes/<name>/`, with a "Theme" picker in the bottom-left corner of every page |
| `build.py` | you | The generator, about 400 lines |
| `dist/` | **generated** | Build output. Gitignored, wiped on every build. Never edit it |

Notes' resume build writes to `files/Nikhil_Kadiyan_Resume.pdf`, to
`content/experience/` (the body below the frontmatter), and to `content/projects/`
(between the `<!-- SYNCED:BODY:START/END -->` markers).

## Commands

```
python3 -m venv .venv && ./.venv/bin/pip install -r requirements.txt   # once

make run                               # preview at http://localhost:1313, rebuilds on save
make run THEME=classic                 # same, with another theme as the default at /
./.venv/bin/python build.py            # just build into dist/
```

## New page

Add `content/blog/my-post.md`:

```markdown
---
title: My post
date: 2026-12-02
tags: ["Go"]
cover:
  image: /images/blog/my-post.png   # put the image in files/images/blog/
showToc: true
draft: false                        # true = not published
---

Text...
```

Other frontmatter keys: `description` (shown under the title), `summary` (card
text; by default the first 70 words), `hideSummary`, `weight` (lower comes first;
otherwise pages are sorted newest first), `dateString` (free-text dates such as
"Aug 2025 - Present"), `showCompany` (show `description` on the card). Unknown
keys are ignored.

## Resume link

Share **https://nikhilcad.github.io/resume/**. It redirects to the PDF
(`/Nikhil_Kadiyan_Resume.pdf`, from `files/Nikhil_Kadiyan_Resume.pdf`). To change
where it points, edit `redirects:` in `site.yml`; the shared link stays the same.
