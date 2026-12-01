#!/usr/bin/env python3
"""Static site generator for nikhilcad.github.io.

    python build.py            # build the site into dist/
    python build.py --serve    # build, serve on http://localhost:1313, rebuild on save

Inputs (all hand-edited or written by Notes' resume build):
    site.yml     site settings: name, profile, social links, menu, redirects
    content/     one folder per section; each .md file becomes /<section>/<file-name>/
    files/       copied into the site as-is (images, resume PDF, ...)
    theme/<name>/  one folder per theme (Jinja2 templates + style.css);
                   `theme:` in site.yml picks the live one

Output (generated, gitignored, deleted and recreated on every build):
    dist/
"""

import argparse
import datetime
import functools
import hashlib
import html
import http.server
import re
import shutil
import sys
import threading
import time
from pathlib import Path

import jinja2
import yaml
from markdown_it import MarkdownIt
from mdit_py_plugins.deflist import deflist_plugin
from mdit_py_plugins.footnote import footnote_plugin
from mdit_py_plugins.tasklists import tasklists_plugin
from pygments import highlight as pygments_highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import get_lexer_by_name
from pygments.util import ClassNotFound

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "content"
FILES = ROOT / "files"
THEMES = ROOT / "theme"
DIST = ROOT / "dist"

SUMMARY_WORDS = 70  # auto-summary length when a page has no `summary:`
TOC_MAX_LEVEL = 3  # headings h1..h3 go in the table of contents


# --------------------------------------------------------------------------
# Markdown
# --------------------------------------------------------------------------

def highlight_code(code, lang, _attrs):
    """Syntax-highlight fenced code blocks with Pygments. Its CSS class names
    are the same ones Hugo's Chroma uses, so a theme's style.css styles both."""
    if not lang:
        return ""  # markdown-it's default <pre><code>
    try:
        lexer = get_lexer_by_name(lang)
    except ClassNotFound:
        return ""
    body = pygments_highlight(code, lexer, HtmlFormatter(nowrap=True))
    lang = html.escape(lang)
    return (
        f'<div class="highlight"><pre tabindex="0" class="chroma">'
        f'<code class="language-{lang}" data-lang="{lang}">{body}</code></pre></div>\n'
    )


md = (
    MarkdownIt("commonmark", {"html": True, "linkify": True, "typographer": True, "highlight": highlight_code})
    .enable(["table", "strikethrough", "linkify", "replacements", "smartquotes"])
    .use(footnote_plugin)
    .use(tasklists_plugin)
    .use(deflist_plugin)
)


def heading_id(text, used):
    """GitHub/Hugo-style heading anchor: lowercase, spaces -> '-', drop punctuation."""
    slug = re.sub(r"[^\w\- ]", "", text.lower()).strip().replace(" ", "-") or "section"
    candidate, n = slug, 0
    while candidate in used:
        n += 1
        candidate = f"{slug}-{n}"
    used.add(candidate)
    return candidate


def render_markdown(text):
    """Returns (html, toc_html). Headings get ids plus a hover '#' anchor link."""
    tokens = md.parse(text)
    used, headings = set(), []
    for i, tok in enumerate(tokens):
        if tok.type == "heading_open":
            inline = tokens[i + 1]
            title = "".join(c.content for c in inline.children if c.type in ("text", "code_inline"))
            hid = heading_id(title, used)
            tok.attrSet("id", hid)
            headings.append((int(tok.tag[1]), hid, title))
    body = md.renderer.render(tokens, md.options, {})
    body = re.sub(
        r'(<h[1-6] id="([^"]+)">.*?)(</h[1-6]>)',
        r'\1<a hidden class="anchor" aria-hidden="true" href="#\2">#</a>\3',
        body,
    )
    return body, build_toc([h for h in headings if h[0] <= TOC_MAX_LEVEL])


def build_toc(headings):
    if not headings:
        return ""
    out, stack = [], []
    for level, hid, title in headings:
        while stack and stack[-1] > level:
            out.append("</li></ul>")
            stack.pop()
        if stack and stack[-1] == level:
            out.append("</li>")
        else:
            out.append("<ul>")
            stack.append(level)
        out.append(f'<li><a href="#{hid}" aria-label="{html.escape(title)}">{html.escape(title)}</a>')
    out.append("</li></ul>" * len(stack))
    return "".join(out)


def plain_text(rendered_html):
    text = re.sub(r"<!--.*?-->", " ", rendered_html, flags=re.S)
    text = re.sub(r"</?(?:p|li|ul|ol|h[1-6]|div|br|pre|blockquote|tr|td|th)\b[^>]*>", " ", text)
    text = re.sub(r"<[^>]+>", "", text)
    return " ".join(html.unescape(text).split())


# --------------------------------------------------------------------------
# Content
# --------------------------------------------------------------------------

FRONTMATTER_RE = re.compile(r"\A---\s*\n(.*?)\n---\s*\n?(.*)\Z", re.S)


def read_page(path, section, site):
    raw = path.read_text(encoding="utf-8")
    m = FRONTMATTER_RE.match(raw)
    if not m:
        sys.exit(f"error: {path.relative_to(ROOT)} has no '---' frontmatter block")
    fm = yaml.safe_load(m.group(1)) or {}
    fm = {k.lower(): v for k, v in fm.items()}  # showToc == showtoc
    if fm.get("draft"):
        return None

    body_html, toc = render_markdown(m.group(2))
    slug = fm.get("slug") or path.stem

    date = fm.get("date")
    if isinstance(date, datetime.datetime):
        date = date.date()
    elif isinstance(date, str):
        date = datetime.date.fromisoformat(date[:10])

    summary = ""
    if not fm.get("hidesummary"):
        summary = fm.get("summary") or ""
        if not summary:
            words = plain_text(body_html).split()
            summary = " ".join(words[:SUMMARY_WORDS]) + ("..." if len(words) > SUMMARY_WORDS else "")

    # Footer line on cards and under titles: "August 2025 - Present" and/or the date.
    meta = " · ".join(
        str(x) for x in (fm.get("datestring"), date and date.strftime(site["date_format"])) if x
    )

    cover = fm.get("cover") or {}
    cover_src = cover.get("image") or ""
    if cover_src.startswith("/") and not (FILES / cover_src.lstrip("/")).is_file():
        print(f"warning: {path.relative_to(ROOT)}: cover image files{cover_src} not found, skipping it")
        cover_src = ""
    return {
        "title": fm.get("title") or path.stem,
        "description": fm.get("description") or "",
        "subtitle": fm.get("description") if fm.get("showcompany") else "",
        "summary": summary,
        "meta": meta,
        "date": date,
        "weight": fm.get("weight") or 0,
        "tags": fm.get("tags") or [],
        "cover": cover_src,
        "cover_alt": cover.get("alt") or cover.get("caption") or "",
        "cover_caption": cover.get("caption") or "",
        "toc": toc if fm.get("showtoc") else "",
        "html": body_html,
        "url": f"/{section}/{slug}/",
        "source": path,
    }


def sort_key(page):
    """Same order Hugo used: pages with a weight first (lowest first), then
    newest date first, then title."""
    weight = page["weight"]
    date = page["date"] or datetime.date.min
    return (weight <= 0, weight, -date.toordinal(), page["title"].lower())


def load_sections(site):
    sections = []
    for item in site["menu"]:
        slug = item.get("section")
        if not slug:
            continue  # plain link, e.g. Home
        folder = CONTENT / slug
        pages = [p for f in sorted(folder.glob("*.md")) if (p := read_page(f, slug, site))]
        pages.sort(key=sort_key)
        for i, page in enumerate(pages):
            page["prev"] = pages[i - 1] if i > 0 else None
            page["next"] = pages[i + 1] if i + 1 < len(pages) else None
        sections.append({"slug": slug, "name": item["name"], "pages": pages})
    return sections


# --------------------------------------------------------------------------
# Build
# --------------------------------------------------------------------------

def write(rel_path, text):
    out = DIST / rel_path
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")


def build():
    started = time.time()
    site = yaml.safe_load((ROOT / "site.yml").read_text(encoding="utf-8"))
    theme = THEMES / site["theme"]
    if not (theme / "base.html").is_file():
        available = ", ".join(sorted(d.name for d in THEMES.iterdir() if d.is_dir()))
        sys.exit(f"error: theme {site['theme']!r} not found in theme/ (available: {available})")
    sections = load_sections(site)

    env = jinja2.Environment(
        loader=jinja2.FileSystemLoader(theme),
        autoescape=True,
        undefined=jinja2.StrictUndefined,  # typo in a template -> build error, not a blank
        trim_blocks=True,
        lstrip_blocks=True,
    )
    css = (theme / "style.css").read_text(encoding="utf-8")
    common = {
        "site": site,
        "year": datetime.date.today().year,
        "css_version": hashlib.md5(css.encode()).hexdigest()[:8],  # busts browser cache when CSS changes
        "active_url": None,  # menu link to underline
        "canonical": None,
    }

    def render(template, **ctx):
        return env.get_template(template).render(**{**common, **ctx})

    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(FILES, DIST)  # files/ first, so generated pages win on any clash
    write("style.css", css)

    urls = ["/"]
    write("index.html", render("home.html", canonical="/", active_url="/"))
    for section in sections:
        url = f"/{section['slug']}/"
        urls.append(url)
        write(f"{section['slug']}/index.html",
              render("section.html", section=section, active_url=f"/{section['slug']}/", canonical=url))
        for page in section["pages"]:
            urls.append(page["url"])
            write(f"{page['url'].strip('/')}/index.html",
                  render("page.html", page=page, section=section,
                         active_url=f"/{section['slug']}/", canonical=page["url"]))
    write("404.html", render("404.html"))

    for src, dest in (site.get("redirects") or {}).items():
        to_abs = dest if "://" in dest else site["url"] + dest
        write(f"{src.strip('/')}/index.html", render("redirect.html", to=dest, to_abs=to_abs))

    write("sitemap.xml",
          '<?xml version="1.0" encoding="utf-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "".join(f"  <url><loc>{site['url']}{u}</loc></url>\n" for u in urls)
          + "</urlset>\n")
    write("robots.txt", f"User-agent: *\nAllow: /\nSitemap: {site['url']}/sitemap.xml\n")
    write(".nojekyll", "")  # tell GitHub Pages not to run Jekyll on the output

    n_pages = sum(len(s["pages"]) for s in sections)
    print(f"built {n_pages} pages ({site['theme']} theme) -> {DIST.relative_to(ROOT)}/ in {time.time() - started:.2f}s")


# --------------------------------------------------------------------------
# Local preview
# --------------------------------------------------------------------------

def snapshot():
    watched = [ROOT / "site.yml", *(p for d in (CONTENT, FILES, THEMES) for p in d.rglob("*") if p.is_file())]
    return {p: p.stat().st_mtime for p in watched}


def serve(port):
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    handler = functools.partial(QuietHandler, directory=str(DIST))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f"serving http://localhost:{port}/  (rebuilds when content/, files/, theme/ or site.yml change;"
          " restart after editing build.py. Ctrl-C to stop)")
    last = snapshot()
    try:
        while True:
            time.sleep(0.5)
            now = snapshot()
            if now != last:
                last = now
                try:
                    build()
                except (Exception, SystemExit) as e:  # keep serving; show the error
                    print(f"build failed: {e}", file=sys.stderr)
    except KeyboardInterrupt:
        server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--serve", action="store_true", help="serve dist/ locally and rebuild on changes")
    parser.add_argument("--port", type=int, default=1313)
    args = parser.parse_args()
    build()
    if args.serve:
        serve(args.port)
