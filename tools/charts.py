#!/usr/bin/env python3
"""Generate inline-able SVG charts into assets/charts/. Stdlib only: python3 tools/charts.py"""
from html import escape
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "assets" / "charts"
W, BAR_MAX, BH, GAP = 560, 440, 14, 2


def bar(x, y, w, h, cls):
    w = max(w, 2.0)
    r = min(4.0, w / 2, h / 2)
    d = (f"M{x},{y} h{w - r:.1f} a{r},{r} 0 0 1 {r},{r} v{h - 2 * r:.1f} "
         f"a{r},{r} 0 0 1 -{r},{r} h-{w - r:.1f} z")
    return f'<path class="{cls}" d="{d}"/>'


def hbar(name, desc, groups, series, vmax, fmt=lambda v: f"{v:,}"):
    """groups: (label, [(value, series_idx), ...], tooltip). series: legend names (>=2 shows legend)."""
    y = 0
    parts = []
    if len(series) > 1:
        x = 0
        for i, s in enumerate(series):
            parts.append(f'<rect class="s{i + 1}" x="{x}" y="2" width="12" height="12" rx="3"/>'
                         f'<text class="t" x="{x + 18}" y="13">{escape(s)}</text>')
            x += 18 + 8 * len(s) + 20
        y = 34
    for label, bars, tip in groups:
        parts.append(f'<g><title>{escape(tip)}</title>')
        parts.append(f'<text class="t" x="0" y="{y + 13}">{escape(label)}</text>')
        by = y + 20
        for v, si in bars:
            w = BAR_MAX * v / vmax
            parts.append(bar(0, by, w, BH, f"s{si + 1}"))
            parts.append(f'<text class="v" x="{w + 8:.1f}" y="{by + 11.5}">{fmt(v)}</text>')
            by += BH + GAP
        parts.append("</g>")
        y = by + 14
    h = y
    svg = (f'<svg class="viz" viewBox="0 0 {W} {h}" role="img" aria-label="{escape(desc)}" '
           f'xmlns="http://www.w3.org/2000/svg">'
           f'<line class="ax" x1="0" y1="{34 if len(series) > 1 else 0}" x2="0" y2="{h - 8}"/>'
           + "".join(parts) + "</svg>")
    (OUT / f"{name}.svg").write_text(svg)


E, R = 0, 1  # series indices: GNU Emacs, Romacs
PAIR = ["GNU Emacs", "Romacs"]


def pair(label, e, r, unit=""):
    return (label, [(e, E), (r, R)], f"{label}: GNU Emacs {e:,}{unit} vs Romacs {r:,}{unit}")


OUT.mkdir(parents=True, exist_ok=True)

hbar("scorecard", "Scores out of 10 in seven code-quality categories, GNU Emacs versus Romacs",
     [pair("Architecture & layering", 3.5, 8.5), pair("Cleanliness & low messiness", 3.0, 8.5),
      pair("Memory safety & soundness", 3.5, 8.0), pair("Bug discipline & correctness", 4.0, 8.5),
      pair("Concurrency & systems craft", 4.5, 9.0), pair("Testing & verification rigor", 6.0, 9.5),
      pair("Readability & auditability", 4.5, 7.0)],
     PAIR, 10, lambda v: f"{v:.1f}")

hbar("func-length", "Function length in lines at the median, 95th and 99th percentile",
     [pair("Median function", 16, 7, " lines"), pair("95th percentile", 136, 35, " lines"),
      pair("99th percentile", 350, 60, " lines")], PAIR, 350, lambda v: f"{v:,} lines")

hbar("long-funcs", "Count of functions at least 200 and at least 500 lines long",
     [pair("Functions ≥ 200 lines", 291, 15), pair("Functions ≥ 500 lines", 50, 3)],
     PAIR, 291, lambda v: f"{v:,}")

worst = [("handle_one_xevent", "src/xterm.c", 6746, 143), ("w32_wnd_proc", "src/w32fns.c", 1458, 34),
         ("exec_byte_code", "src/bytecode.c", 1319, 24), ("main", "src/emacs.c", 1308, 0),
         ("re_match_2_internal", "src/regex-emacs.c", 1288, 42),
         ("Finsert_file_contents", "src/fileio.c", 1239, 5),
         ("redisplay_window", "src/xdisp.c", 1188, 30), ("x_term_init", "src/xterm.c", 1174, 5),
         ("make_lispy_event", "src/keyboard.c", 1077, 0), ("display_line", "src/xdisp.c", 1070, 3)]
groups = [(f"{n}  ·  {f}  ·  {g} goto", [(l, E)], f"{n} ({f}): {l:,} lines, {g} gotos")
          for n, f, l, g in worst]
groups.append(("Romacs longest: exec.rs regex matcher  ·  a port of GNU's loop", [(1134, R)],
               "Romacs longest function: 1,134 lines"))
hbar("worst-funcs", "The ten longest functions in GNU Emacs src/ in lines, against Romacs's longest",
     groups, PAIR, 6746)

files = [("xdisp.c", 39867), ("xterm.c", 33229), ("sfnt.c", 21215), ("keyboard.c", 15268),
         ("image.c", 13844), ("w32fns.c", 12501), ("coding.c", 12349), ("nsterm.m", 11831),
         ("w32.c", 11365), ("xfns.c", 10706)]
groups = [(f"src/{n}", [(v, E)], f"src/{n}: {v:,} lines") for n, v in files]
groups.append(("Romacs largest: romacs-vm/src/threaded.rs", [(6397, R)], "threaded.rs: 6,397 lines"))
hbar("big-files", "The ten largest GNU Emacs C files in lines, against Romacs's largest file",
     groups, PAIR, 39867)

smells = [("goto statements", 1574), ("FIXME comments", 368), ("sprintf / vsprintf calls", 208),
          ("strcpy / strcat calls", 161), ("#if 0 dead-code blocks", 129),
          ("HACK / kludge / kluge", 74), ("XXX markers", 44)]
hbar("smells", "Counts of code-smell markers in GNU Emacs src/",
     [(n, [(v, E)], f"{n}: {v:,}") for n, v in smells], ["GNU Emacs"], 1574)
print("wrote", len(list(OUT.glob("*.svg"))), "charts")
