"""Render this resume's .docx to print-ready HTML (then Edge prints it to PDF).

Handles exactly the features the resume uses: paragraph spacing and indents,
a right-aligned tab, run fonts/sizes/colours/bold/letter-spacing/shading,
hyperlinks, keep-with-next, and one bordered two-column table.
Usage: python -I docx_to_html.py <in.docx> <out.html> <fonts_dir> [line_height]
"""
import html
import sys
import zipfile

from lxml import etree

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS = {"w": W}
q = lambda t: f"{{{W}}}{t}"

src, out, fonts = sys.argv[1], sys.argv[2], sys.argv[3]
LH = float(sys.argv[4]) if len(sys.argv) > 4 else 1.7

z = zipfile.ZipFile(src)
doc = etree.fromstring(z.read("word/document.xml"))
rels = {e.get("Id"): e.get("Target") for e in etree.fromstring(z.read("word/_rels/document.xml.rels"))}
body = doc.find("w:body", NS)

FONT_MAP = {"Arial": "Inter", "Calibri": "Inter"}  # the original used these only for dashes; Inter has them


def tw(v):  # twentieths of a point -> pt
    return int(v) / 20


def run_css(rpr):
    css = []
    if rpr is None:
        return ""
    f = rpr.find("w:rFonts", NS)
    if f is not None:
        fam = FONT_MAP.get(f.get(q("ascii")), f.get(q("ascii")))
        css.append(f"font-family:'{fam}','Inter','Segoe UI Symbol','Segoe UI',sans-serif")
    if rpr.find("w:b", NS) is not None:
        css.append("font-weight:700")
    c = rpr.find("w:color", NS)
    if c is not None:
        css.append(f"color:#{c.get(q('val'))}")
    sz = rpr.find("w:sz", NS)
    if sz is not None:
        css.append(f"font-size:{int(sz.get(q('val'))) / 2}pt")
    sp = rpr.find("w:spacing", NS)
    if sp is not None and sp.get(q("val")) not in (None, "0"):
        css.append(f"letter-spacing:{tw(sp.get(q('val')))}pt")
    shd = rpr.find("w:shd", NS)
    if shd is not None and shd.get(q("fill")) not in (None, "auto"):
        css.append(f"background:#{shd.get(q('fill'))}")
    if rpr.find("w:u", NS) is not None:
        css.append("text-decoration:underline")
    return ";".join(css)


def render_run(r):
    css = run_css(r.find("w:rPr", NS))
    parts = []
    for child in r:
        if child.tag == q("t"):
            parts.append(html.escape(child.text or ""))
        elif child.tag == q("tab"):
            parts.append("\x00TAB\x00")
    pieces = "".join(parts).split("\x00TAB\x00")
    if css:
        pieces = [f'<span style="{css}">{seg}</span>' if seg else "" for seg in pieces]
    return "\x00TAB\x00".join(pieces)


def render_inline(p):
    out = []
    for el in p:
        if el.tag == q("r"):
            out.append(render_run(el))
        elif el.tag == q("hyperlink"):
            href = html.escape(rels.get(el.get(f"{{{R}}}id"), "#"))
            inner = "".join(render_run(r) for r in el.findall("w:r", NS))
            out.append(f'<a href="{href}">{inner}</a>')
    return "".join(out)


def para_css(p):
    ppr = p.find("w:pPr", NS)
    css, cls = [], []
    if ppr is None:
        return "", ""
    sp = ppr.find("w:spacing", NS)
    if sp is not None:
        css.append(f"margin-top:{tw(sp.get(q('before'), '0'))}pt;margin-bottom:{tw(sp.get(q('after'), '0'))}pt")
    ind = ppr.find("w:ind", NS)
    if ind is not None:
        left = tw(ind.get(q("left"), "0"))
        hang = tw(ind.get(q("hanging"), "0"))
        if left:
            css.append(f"padding-left:{left}pt")
        if hang:
            css.append(f"text-indent:-{hang}pt")
    jc = ppr.find("w:jc", NS)
    if jc is not None and jc.get(q("val")) in ("center", "right"):
        css.append(f"text-align:{jc.get(q('val'))}")
    if ppr.find("w:keepNext", NS) is not None:
        cls.append("kn")
    # the paragraph mark's size sets the line box even when runs are smaller
    mark = ppr.find("w:rPr/w:sz", NS)
    if mark is not None:
        css.append(f"font-size:{int(mark.get(q('val'))) / 2}pt")
    return ";".join(css), " ".join(cls)


def render_p(p):
    css, cls = para_css(p)
    inner = render_inline(p)
    if "\x00TAB\x00" in inner:  # right tab at the text edge: left part + right-aligned part
        left, right = inner.split("\x00TAB\x00", 1)
        inner = f'<span class="l">{left}</span><span class="r">{right}</span>'
        cls = (cls + " tab").strip()
    if not inner:
        inner = "&nbsp;"
    return f'<p class="{cls}" style="{css}">{inner}</p>'


def render_tbl(t):
    cols = [tw(g.get(q("w"))) for g in t.findall("w:tblGrid/w:gridCol", NS)]
    rows = []
    for tr in t.findall("w:tr", NS):
        cells = []
        for i, tc in enumerate(tr.findall("w:tc", NS)):
            cells.append(f'<td style="width:{cols[i]}pt">' + "".join(render_p(p) for p in tc.findall("w:p", NS)) + "</td>")
        rows.append("<tr>" + "".join(cells) + "</tr>")
    return "<table>" + "".join(rows) + "</table>"


blocks = []
for el in body:
    if el.tag == q("p"):
        blocks.append(render_p(el))
    elif el.tag == q("tbl"):
        blocks.append(render_tbl(el))

sect = body.find("w:sectPr", NS)
pg = sect.find("w:pgMar", NS)
margin = f"{tw(pg.get(q('top')))}pt {tw(pg.get(q('right')))}pt {tw(pg.get(q('bottom')))}pt {tw(pg.get(q('left')))}pt"
fonts_url = __import__("pathlib").Path(fonts).resolve().as_uri()  # file:///D:/… or file:///home/…

page = f"""<!doctype html><html><head><meta charset="utf-8"><title>Sarthak Parulekar — Resume</title><style>
@font-face{{font-family:'Inter';font-weight:100 900;src:url('{fonts_url}/inter-latin.woff2') format('woff2');
  unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}}
@font-face{{font-family:'Inter';font-weight:100 900;src:url('{fonts_url}/inter-latin-ext.woff2') format('woff2');
  unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF;}}
@page{{size:A4;margin:{margin};}}
html,body{{margin:0;padding:0;background:#fff;}}
body{{font-family:'Inter','Segoe UI',sans-serif;color:#374151;font-size:7pt;line-height:{LH};
  -webkit-print-color-adjust:exact;print-color-adjust:exact;font-feature-settings:'calt' 1;}}
p{{margin:0;break-inside:avoid;white-space:pre-wrap;line-height:calc(1.21em + 3.5pt);}}
span{{line-height:calc(1.21em + 3.5pt);}}
p.kn{{break-after:avoid;}}
p.tab{{display:flex;justify-content:space-between;align-items:baseline;gap:8pt;text-indent:0;}}
p.tab .r{{white-space:nowrap;text-align:right;}}
a{{color:inherit;text-decoration:none;}}
table{{border-collapse:collapse;width:100%;table-layout:fixed;break-inside:avoid;}}
td{{border:0.6pt solid #000;padding:0 5.4pt;vertical-align:top;}}
</style></head><body>
{''.join(blocks)}
</body></html>"""
open(out, "w", encoding="utf-8").write(page)
print("wrote", out)
