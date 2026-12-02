"""Regenerate localized SVG dependency graphs with Graphviz's dot command."""

import html
import json
from pathlib import Path
import re
import subprocess
import textwrap
import unicodedata

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
PAPER = "#f2ecdf"
INK = "#191817"
RED = "#cf2e1d"
STAGES = {"projection", "lifting", "invariance"}
SVG_PALETTE = """<style>
svg[data-cad-graph]{--graph-paper:#f2ecdf;--graph-ink:#191817;--graph-red:#cf2e1d}
svg[data-cad-graph][data-theme="dark"]{--graph-paper:#111212;--graph-ink:#f2ecdf;--graph-red:#f04c36}
svg[data-cad-graph] .node{cursor:pointer;outline:none}
svg[data-cad-graph][data-search-active="true"] .edge{opacity:.3}
svg[data-cad-graph][data-search-active="true"] .node[data-search-match="false"]:not([data-selected="true"]){opacity:.25}
svg[data-cad-graph][data-search-active="true"] .node[data-search-match="true"]:not([data-selected="true"])>polygon{stroke:var(--graph-red);stroke-width:3}
svg[data-cad-graph] .node:hover>polygon{stroke:var(--graph-red);stroke-width:3}
svg[data-cad-graph] .node[data-selected="true"]>polygon{fill:var(--graph-red);stroke:var(--graph-ink);stroke-width:4}
svg[data-cad-graph] .node[data-selected="true"] text{fill:var(--graph-paper);font-weight:bold}
svg[data-cad-graph] .node:focus-visible>polygon{stroke:var(--graph-ink);stroke-width:4;stroke-dasharray:6 3}
</style>"""


def wrap_label(label, locale):
    if locale not in {"zh-CN", "ja-JP"}:
        return "\n".join(textwrap.wrap(label, 32, break_long_words=False, break_on_hyphens=False))
    lines, line, width = [], "", 0
    for token in re.findall(r"[A-Za-z0-9]+|.", label):
        size = sum(2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in token)
        if line and width + size > 30:
            lines.append(line.strip())
            line, width = "", 0
        line += token
        width += size
    if line:
        lines.append(line.strip())
    return "\n".join(lines)


def straight_path(match):
    # dot serializes straight polyline segments as collinear cubic Beziers.
    # Store explicit line commands so the SVG retains angular routing.
    coordinates = re.findall(r"-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?", match[1])
    if not coordinates or (len(coordinates) - 1) % 3:
        raise ValueError("Unexpected Graphviz polyline path")
    return 'd="M' + coordinates[0] + "".join("L" + point for point in coordinates[3::3]) + '"'


def graph_source(topics, translations, locale):
    lines = [
        "digraph CAD {",
        f'graph [rankdir=TB, bgcolor="{PAPER}", pad=0.45, nodesep=0.4, ranksep=0.8, '
        'splines=polyline, outputorder=edgesfirst];',
        f'node [shape=box, style=filled, fillcolor="{PAPER}", color="{INK}", '
        f'penwidth=1.5, fontname="Arial", fontsize=14, fontcolor="{INK}", margin="0.2,0.16"];',
        f'edge [color="{INK}", penwidth=1.4, arrowsize=0.85, arrowhead=normal];',
    ]
    for topic in topics:
        label = wrap_label(translations.get(topic["title"], topic["title"]), locale)
        attributes = "label=" + json.dumps(label, ensure_ascii=False)
        if topic["id"] in STAGES:
            attributes += f', fillcolor="{INK}", fontcolor="{PAPER}", fontname="Arial Bold", penwidth=2'
        elif topic["id"] == "cad":
            attributes += f', shape=parallelogram, fillcolor="{RED}", color="{RED}", fontcolor="{PAPER}", fontname="Arial Bold", fontsize=17, penwidth=2.5, margin="0.3,0.2"'
        lines.append(f'{topic["id"]} [{attributes}];')
    for topic in topics:
        for prerequisite in topic["prerequisites"]:
            accent = topic["id"] == "cad" or (prerequisite, topic["id"]) in {
                ("projection", "delineability"), ("delineability", "lifting"), ("lifting", "invariance"),
            }
            attributes = f' [color="{RED}", penwidth=2.2]' if accent else ""
            lines.append(f'{prerequisite} -> {topic["id"]}{attributes};')
    return "\n".join([*lines, "}"])


def build():
    source = (WEB / "ui/wiki.js").read_text()
    topics, _ = json.JSONDecoder().raw_decode(source.split("window.SemiZeroWikiTopics = ", 1)[1])
    resources = (WEB / "ui/i18n.js").read_text()
    locales = {"en-US": None, "zh-CN": "chinese", "de-DE": "german", "ru-RU": "russian", "ja-JP": "japanese"}
    for locale, name in locales.items():
        translations = json.loads(re.search(r"const " + name + r" = (\{.*?\n\});", resources, re.S)[1]) if name else {}
        result = subprocess.run(["dot", "-Tsvg"], input=graph_source(topics, translations, locale), text=True, capture_output=True, check=True)
        svg = re.sub(r'd="(M[^"\n]+)"', straight_path, result.stdout)
        # The client sets an explicit SVG theme; image color-scheme inheritance
        # differs between browser engines and is not used for the palette.
        for color, variable in [(PAPER, "paper"), (INK, "ink"), (RED, "red")]:
            svg = svg.replace(f'="{color}"', f'="var(--graph-{variable})"')
        svg = re.sub(r"(<svg\b)([^>]*>)", lambda m: m[1] + ' data-cad-graph=""' + m[2] + "\n" + SVG_PALETTE, svg, count=1)
        if name:
            # Keep localized resources escaped, as in the JavaScript dictionaries.
            svg = re.sub(r"(<text\b[^>]*>)(.*?)(</text>)", lambda m: m[1] + "".join(f"&#{ord(c)};" for c in html.unescape(m[2])) + m[3], svg)
        suffix = "" if locale == "en-US" else "." + locale
        target = WEB / f"wiki/cad-dependencies{suffix}.svg"
        target.write_text(svg)
        print(f"Built {target.relative_to(ROOT)}")


if __name__ == "__main__":
    build()
