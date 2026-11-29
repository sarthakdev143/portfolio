"""Build the public résumé PDF (public/Sarthak_Parulekar_Resume.pdf) from
resume/Sarthak_Parulekar_Resume.docx and the site's data.

The OSS-Scout bullet's closing sentence, what's merged upstream, is written from
data/merged-prs.json (the same list the site shows, kept current by
.github/workflows/update-merged.yml), so the résumé never drifts from the site. The .docx
is then turned into print HTML (docx_to_html.py, the résumé's own renderer) and printed to
PDF by headless Chrome.

Everything else in the résumé is edited in the .docx (it has no phone number: this is the
copy the website serves).

Usage: python resume/build.py [--chrome PATH]
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from lxml import etree

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # the ★ in the sentence, on a Windows console

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "resume" / "Sarthak_Parulekar_Resume.docx"
OUT = ROOT / "public" / "Sarthak_Parulekar_Resume.pdf"
W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS = {"w": W}

# ── The sentence, from the data ──────────────────────────────────────────────
prs = json.loads((ROOT / "data" / "merged-prs.json").read_text(encoding="utf-8"))
orgs = json.loads((ROOT / "data" / "orgs.json").read_text(encoding="utf-8"))
PINNED = ["apache", "OWASP"]  # as the site's Proof rock (lib/merged.ts)

first = {}
for p in prs:  # biggest first already
    first.setdefault(p["owner"], p)
order = [first[o] for o in PINNED if o in first] + [p for o, p in first.items() if o not in PINNED]


def name(p):
    if p["owner"] == "apache":
        return "Apache " + p["repo"].split("/")[1].capitalize()
    return orgs.get(p["owner"], p["owner"])


names = [name(p) for p in order]
listed = names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]
stars = sum({p["repo"]: p["stars"] for p in prs}.values())
sentence = f"{len(prs)} PRs merged upstream: {listed} ({round(stars / 1000)}k★ across the merged repos)."
print(sentence)

# ── The .docx, with it ───────────────────────────────────────────────────────
zin = zipfile.ZipFile(SRC)
doc = etree.fromstring(zin.read("word/document.xml"))
target = None
for p in doc.iter(f"{{{W}}}p"):
    if "".join(p.itertext()).startswith("‣  Screens repos"):
        target = p
        break
if target is None:
    sys.exit("OSS-Scout's bullet wasn't found in the résumé")
runs = target.findall("w:r", NS)
t = runs[3].findall("w:t", NS)
t[0].text = sentence
for extra in t[1:]:
    runs[3].remove(extra)

tmp = Path(tempfile.mkdtemp())
docx = tmp / "resume.docx"
with zipfile.ZipFile(docx, "w", zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename == "word/document.xml":
            data = etree.tostring(doc, xml_declaration=True, encoding="UTF-8", standalone=True)
        zout.writestr(item, data)

# ── HTML, then PDF ───────────────────────────────────────────────────────────
html = tmp / "resume.html"
subprocess.run([sys.executable, str(ROOT / "resume" / "docx_to_html.py"), str(docx), str(html), str(ROOT / "resume" / "fonts")], check=True)


def chrome():
    if "--chrome" in sys.argv:
        return sys.argv[sys.argv.index("--chrome") + 1]
    for c in [os.environ.get("CHROME"), "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]:
        if c and shutil.which(c):
            return shutil.which(c)
    for c in [r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"]:
        if Path(c).exists():
            return c
    sys.exit("no Chrome found (pass --chrome PATH)")


pdf = tmp / "resume.pdf"
subprocess.run(
    [chrome(), "--headless=new", "--disable-gpu", "--no-sandbox", "--no-pdf-header-footer", "--virtual-time-budget=5000",
     f"--print-to-pdf={pdf}", html.as_uri()],
    check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)
if not pdf.exists() or pdf.stat().st_size < 20000:
    sys.exit("Chrome didn't print the résumé")
shutil.copyfile(pdf, OUT)
shutil.rmtree(tmp, ignore_errors=True)
print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")
