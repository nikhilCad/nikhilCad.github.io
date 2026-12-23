#!/usr/bin/env python3
"""Static site generator for nikhilcad.github.io.

    python build.py            # build the site into dist/
    python build.py --serve    # build, serve on http://localhost:1313, rebuild on save
    python build.py --theme classic   # use another theme without editing site.yml

Inputs (all hand-edited or written by Notes' resume build):
    site.yml     site settings: name, profile, social links, menu, redirects
    content/     one folder per section; each .md file becomes /<section>/<file-name>/
    files/       copied into the site as-is (images, resume PDF, ...)
    demos/<name>/  source of a runnable project demo. A page whose frontmatter has a
                   `demo:` block gets it built (cached in .demo-cache/), served at
                   /demos/<name>/, and embedded with its source code above the page body.
                   `play: <label>` in the block shows a button with that label and
                   loads the demo only when it is clicked (for large downloads)
    theme/<name>/  one folder per theme (Jinja2 templates + style.css). Every theme is
                   built: the one named by `theme:` in site.yml at /, the rest at
                   /themes/<name>/, with a picker on each page to switch between them

Output (generated, gitignored, deleted and recreated on every build):
    dist/
"""

import argparse
import datetime
import functools
import hashlib
import html
import http.server
import os
import re
import shutil
import subprocess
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
from pygments.lexers import get_lexer_by_name, get_lexer_for_filename
from pygments.util import ClassNotFound

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "content"
FILES = ROOT / "files"
THEMES = ROOT / "theme"
DIST = ROOT / "dist"
DEMOS = ROOT / "demos"
DEMO_CACHE = ROOT / ".demo-cache"
DEMO_URL = "/demos/"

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
        "demo": fm.get("demo"),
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
# Demos
# --------------------------------------------------------------------------

DEMO_CSS = """<style>
.demo{margin:0 0 2em}
.demo iframe{display:block;width:100%;aspect-ratio:16/9;border:1px solid rgba(128,128,128,.35);border-radius:6px;background:#000}
.demo .demo-play{all:unset;box-sizing:border-box;display:grid;place-items:center;width:100%;aspect-ratio:16/9;border:1px solid rgba(128,128,128,.35);border-radius:6px;background:#0b0f14;color:#dfe7ea;font-size:1.25em;cursor:pointer}
.demo .demo-play:hover{background:#18212a}
.demo .demo-play:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.demo .demo-open{display:inline-block;margin:.4em 0 1em;font-size:.9em}
.demo .demo-src{display:grid;grid-template-columns:minmax(140px,190px) 1fr;border:1px solid rgba(128,128,128,.35);border-radius:6px;overflow:hidden}
.demo .demo-files{margin:0;padding:.4em 0;list-style:none;border-right:1px solid rgba(128,128,128,.35);overflow:auto;max-height:520px}
.demo .demo-files li{margin:0}
.demo .demo-files button{all:unset;box-sizing:border-box;display:block;width:100%;padding:.25em .8em;cursor:pointer;font:.85em/1.5 ui-monospace,Menlo,Consolas,monospace;opacity:.75;overflow-wrap:anywhere}
.demo .demo-files button:hover,.demo .demo-files button[aria-selected=true]{opacity:1;background:rgba(128,128,128,.18)}
.demo .demo-code{min-width:0}
.demo .demo-code .highlight{margin:0}
.demo .demo-code pre{margin:0;max-height:520px;overflow:auto;border-radius:0}
@media (max-width:700px){.demo .demo-src{grid-template-columns:1fr}.demo .demo-files{border-right:0;max-height:160px}}
</style>"""

DEMO_JS = """<script>
document.querySelectorAll('.demo-play').forEach(function (button) {
  button.addEventListener('click', function () {
    var frame = button.nextElementSibling.content.firstElementChild.cloneNode(true);
    button.replaceWith(frame);
    frame.focus();
  });
});
document.querySelectorAll('.demo-src').forEach(function (box) {
  var tabs = box.querySelectorAll('.demo-files button');
  var files = box.querySelectorAll('.demo-code > div');
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t, j) { t.setAttribute('aria-selected', String(i === j)); files[j].hidden = i !== j; });
    });
  });
});
</script>"""


def demo_inputs(folder):
    """Every file the demo build reads; node_modules is install output, not input."""
    found = []
    for dirpath, dirnames, filenames in os.walk(folder):
        dirnames[:] = [d for d in dirnames if d != "node_modules"]
        found += [Path(dirpath) / f for f in filenames if f != ".DS_Store"]
    return sorted(found)


def build_demo(name, command):
    """Run the demo's build command into .demo-cache/<name>/out/ and return that folder.
    Skipped when the sources and command are unchanged since the last good build.
    On CI a failed build stops the site build; locally it warns and keeps the
    last good build (or none), so a missing emcc/npm doesn't block writing posts."""
    folder = DEMOS / name
    cache = DEMO_CACHE / name
    out = cache / "out"
    digest = hashlib.sha256(command.encode())
    for f in demo_inputs(folder):
        digest.update(str(f.relative_to(folder)).encode() + b"\0" + f.read_bytes())
    digest = digest.hexdigest()
    stamp = cache / "hash"
    if out.is_dir() and stamp.is_file() and stamp.read_text() == digest:
        return out

    tmp = cache / "tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    print(f"building demo {name}...")
    cmd = command.format(out=str(tmp), base=f"{DEMO_URL}{name}/")
    result = subprocess.run(cmd, shell=True, cwd=folder, capture_output=True, text=True)
    if result.returncode != 0 or not (tmp / "index.html").is_file():
        log = (result.stdout + result.stderr).strip()[-3000:]
        msg = f"demo {name}: build failed ({cmd})\n{log or 'no index.html produced'}"
        if os.environ.get("CI"):
            sys.exit(f"error: {msg}")
        print(f"warning: {msg}", file=sys.stderr)
        return out if out.is_dir() else None
    shutil.rmtree(out, ignore_errors=True)
    tmp.rename(out)
    stamp.write_text(digest)
    return out


def demo_source_html(folder, patterns):
    files = []
    for pattern in patterns:
        files += [p for p in sorted(folder.glob(pattern)) if p.is_file() and p not in files]
    if not files:
        return ""
    tabs, panes = [], []
    for i, f in enumerate(files):
        rel = html.escape(str(f.relative_to(folder)))
        code = f.read_text(encoding="utf-8")
        try:
            lexer = get_lexer_for_filename(f.name, code)
            body = pygments_highlight(code, lexer, HtmlFormatter(nowrap=True))
        except ClassNotFound:
            body = html.escape(code)
        tabs.append(f'<li><button type="button" aria-selected="{str(i == 0).lower()}">{rel}</button></li>')
        panes.append(f'<div{"" if i == 0 else " hidden"}><div class="highlight"><pre tabindex="0" class="chroma">'
                     f'<code>{body}</code></pre></div></div>')
    return (f'<div class="demo-src"><ul class="demo-files">{"".join(tabs)}</ul>'
            f'<div class="demo-code">{"".join(panes)}</div></div>')


def build_demos(sections):
    """Build each page's demo into dist/demos/<name>/ and put the demo plus its
    source viewer above the page body. Lives here, not in a theme, so every theme shows it."""
    for section in sections:
        for page in section["pages"]:
            demo = page["demo"]
            if not demo:
                continue
            name = demo["dir"]
            folder = DEMOS / name
            if not folder.is_dir():
                sys.exit(f"error: {page['source'].relative_to(ROOT)}: demo folder demos/{name} not found")
            out = build_demo(name, demo["build"])
            url = f"{DEMO_URL}{name}/"
            if out:
                shutil.copytree(out, DIST / url.strip("/"))
                frame = (f'<iframe src="{url}" title="{html.escape(page["title"])}" loading="lazy" '
                         f'allow="fullscreen; gamepad; autoplay" allowfullscreen></iframe>')
                if demo.get("play"):
                    frame = (f'<button type="button" class="demo-play">▶ {html.escape(demo["play"])}</button>'
                             f'<template>{frame}</template>')
                player = (f'{frame}<a class="demo-open" href="{url}" target="_blank" rel="noopener">Open full screen ↗</a>')
            else:
                player = "<p><em>Demo not built on this machine. See the build warning.</em></p>"
            source = demo_source_html(folder, demo.get("source") or [])
            page["html"] = f'{DEMO_CSS}<div class="demo">{player}{source}</div>{DEMO_JS}\n' + page["html"]


# --------------------------------------------------------------------------
# Build
# --------------------------------------------------------------------------

def write(rel_path, text):
    out = DIST / rel_path
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")


THEME_OVERRIDE = None  # set by --theme

# Every theme is built. The one picked in site.yml lives at /, each other one at
# /themes/<name>/.
#
# Theme picker: every template gets `themes`, a list of {name, url, current, default}
# where `url` is the current page in that theme. A theme draws its own picker from it
# and marks that element with a `data-theme-picker` attribute. A theme that doesn't
# gets the generic picker below injected at the end of <body>, so adding a theme never
# requires touching the others.
THEME_LINK_MARK = "@theme-link@"  # keeps picker links out of the per-theme link rewriting
LINK_ATTR_RE = re.compile(r'\b(href|src|data-back)="(/[^"]*)"')

SWITCHER_CSS = """<style>
._ts{position:fixed;left:12px;bottom:12px;z-index:9999;font:13px/1.4 system-ui,sans-serif}
._ts summary{cursor:pointer;list-style:none;padding:5px 11px;border-radius:6px;color:#fff;
  background:rgba(0,0,0,.65);border:1px solid rgba(255,255,255,.25);user-select:none}
._ts summary::-webkit-details-marker{display:none}
._ts div{position:absolute;bottom:calc(100% + 6px);left:0;min-width:150px;white-space:nowrap;padding:6px;
  border-radius:6px;background:rgba(10,12,20,.95);border:1px solid rgba(255,255,255,.2)}
._ts a{display:block;padding:4px 8px;border-radius:4px;color:#dbe3f3;text-decoration:none}
._ts a:hover{background:rgba(255,255,255,.12);color:#fff}
._ts a[aria-current]{color:#fff;font-weight:700}
</style>"""


def theme_prefix(name, default):
    return "" if name == default else f"/themes/{name}"


def theme_links(current, themes, default, path):
    """The `themes` list templates get: `path` in every theme."""
    return [
        {"name": t, "url": f"{THEME_LINK_MARK}{theme_prefix(t, default)}{path}",
         "current": t == current, "default": t == default}
        for t in themes
    ]


def generic_switcher_html(links):
    """Fallback bottom-left picker for themes that don't draw their own."""
    items = "".join(
        f'<a href="{t["url"]}"{" aria-current=page" if t["current"] else ""}>'
        f'{t["name"]}{" (default)" if t["default"] else ""}</a>'
        for t in links
    )
    current = next(t["name"] for t in links if t["current"])
    return f'{SWITCHER_CSS}<details class="_ts" data-theme-picker><summary>Theme: {current}</summary><div>{items}</div></details>'


def build_theme(site, sections, name, themes, default):
    """Render every page with one theme into dist/ (default) or dist/themes/<name>/."""
    theme = THEMES / name
    prefix = theme_prefix(name, default)
    out_root = prefix.lstrip("/")
    redirect_paths = {"/" + k.strip("/") + "/" for k in (site.get("redirects") or {})}

    def localize(html_text):
        # Point page links at this theme's copy; leave shared files and redirects alone.
        def fix(m):
            attr, url = m.groups()
            path = url.split("?")[0].split("#")[0]
            if (url.startswith("//") or (FILES / path.lstrip("/")).is_file() or path in redirect_paths
                    or path.startswith(DEMO_URL)):
                return m.group(0)
            return f'{attr}="{prefix}{url}"'
        return LINK_ATTR_RE.sub(fix, html_text) if prefix else html_text

    env = jinja2.Environment(
        loader=jinja2.FileSystemLoader(theme),
        autoescape=True,
        undefined=jinja2.StrictUndefined,  # typo in a template -> build error, not a blank
        trim_blocks=True,
        lstrip_blocks=True,
    )
    css = (theme / "style.css").read_text(encoding="utf-8")
    common = {
        "site": {**site, "theme": name},
        "sections": sections,  # every section + its pages, for templates that list everything
        "year": datetime.date.today().year,
        "css_version": hashlib.md5(css.encode()).hexdigest()[:8],  # busts browser cache when CSS changes
        "active_url": None,  # menu link to underline
        "canonical": None,
        "themes": [],  # filled per page, see theme_links(); empty when there's only one theme
    }

    def page(path, template, **ctx):
        """Render `template` as the page at site path `path` (e.g. "/blog/x/")."""
        links = theme_links(name, themes, default, path) if len(themes) > 1 else []
        html_text = localize(env.get_template(template).render(**{**common, **ctx, "themes": links}))
        if links and "data-theme-picker" not in html_text:
            html_text = html_text.replace("</body>", generic_switcher_html(links) + "\n</body>", 1)
        html_text = html_text.replace(THEME_LINK_MARK, "")
        rel = "404.html" if path == "/404.html" else f"{path.strip('/')}/index.html".lstrip("/")
        write(f"{out_root}/{rel}".lstrip("/"), html_text)

    write(f"{out_root}/style.css".lstrip("/"), css)
    page("/", "home.html", canonical="/", active_url="/")
    for section in sections:
        url = f"/{section['slug']}/"
        page(url, "section.html", section=section, active_url=url, canonical=url)
        for p in section["pages"]:
            page(p["url"], "page.html", page=p, section=section, active_url=url, canonical=p["url"])
    if not prefix:
        page("/404.html", "404.html")  # GitHub Pages only uses the root 404.html
    return env, common


def build():
    started = time.time()
    site = yaml.safe_load((ROOT / "site.yml").read_text(encoding="utf-8"))
    if THEME_OVERRIDE:
        site["theme"] = THEME_OVERRIDE
    themes = sorted(d.name for d in THEMES.iterdir() if (d / "base.html").is_file())
    default = site["theme"]
    if default not in themes:
        sys.exit(f"error: theme {default!r} not found in theme/ (available: {', '.join(themes)})")
    themes = [default] + [t for t in themes if t != default]
    sections = load_sections(site)

    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(FILES, DIST)  # files/ first, so generated pages win on any clash
    build_demos(sections)

    for name in themes:
        env, common = build_theme(site, sections, name, themes, default)
        if name == default:
            for src, dest in (site.get("redirects") or {}).items():
                to_abs = dest if "://" in dest else site["url"] + dest
                write(f"{src.strip('/')}/index.html",
                      env.get_template("redirect.html").render(**common, to=dest, to_abs=to_abs))

    urls = ["/"] + [u for s in sections for u in [f"/{s['slug']}/"] + [p["url"] for p in s["pages"]]]
    write("sitemap.xml",
          '<?xml version="1.0" encoding="utf-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "".join(f"  <url><loc>{site['url']}{u}</loc></url>\n" for u in urls)
          + "</urlset>\n")
    write("robots.txt", f"User-agent: *\nAllow: /\nSitemap: {site['url']}/sitemap.xml\n")
    write(".nojekyll", "")  # tell GitHub Pages not to run Jekyll on the output

    n_pages = sum(len(s["pages"]) for s in sections)
    others = ", ".join(themes[1:]) or "none"
    print(f"built {n_pages} pages x {len(themes)} themes (default {default}; also {others}) "
          f"-> {DIST.relative_to(ROOT)}/ in {time.time() - started:.2f}s")


# --------------------------------------------------------------------------
# Local preview
# --------------------------------------------------------------------------

def snapshot():
    watched = [ROOT / "site.yml", *(p for d in (CONTENT, FILES, THEMES) for p in d.rglob("*") if p.is_file()),
               *demo_inputs(DEMOS)]
    return {p: p.stat().st_mtime for p in watched}


def serve(port):
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    handler = functools.partial(QuietHandler, directory=str(DIST))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f"serving http://localhost:{port}/  (rebuilds when content/, files/, theme/, demos/ or site.yml change;"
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
    parser.add_argument("--theme", help="theme folder to use instead of the one in site.yml")
    args = parser.parse_args()
    THEME_OVERRIDE = args.theme
    build()
    if args.serve:
        serve(args.port)
