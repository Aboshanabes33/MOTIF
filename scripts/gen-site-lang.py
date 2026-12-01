#!/usr/bin/env python3
"""Generate site/ar/index.html and site/en/index.html from site/index.html, and set the
default (root) share tags. Run from the repo root after editing site/index.html:  python3 scripts/gen-site-lang.py"""
import re, os
BASE = "https://getmotif.pages.dev"
SRC = "site/index.html"
T = {
 "ar": dict(dir="rtl", locale="ar_SA", alt="en_US", image="og-ar.png",
   title="MOTIF | تطبيق مجاني لتنظيم هوية علامتك ومشاريعك",
   desc="MOTIF تطبيق مجاني لـ Mac وWindows يجمع هوية علامتك ومشاريع الفيديو واللقطات والملاحظات الصوتية في مكان واحد. بدون خبرة تقنية."),
 "en": dict(dir="ltr", locale="en_US", alt="ar_SA", image="og-en.png",
   title="MOTIF | Organize your brand and projects",
   desc="MOTIF is a free app for Mac and Windows that keeps your brand, video projects, footage and voice notes in one place. No technical skills needed."),
}
def head_block(lang, url):
    t = T[lang]
    other = "en" if lang == "ar" else "ar"
    img = f"{BASE}/{t['image']}"
    return f'''  <title>{t['title']}</title>
  <meta name="description" content="{t['desc']}" />
  <link rel="canonical" href="{url}" />
  <link rel="alternate" hreflang="ar" href="{BASE}/ar/" />
  <link rel="alternate" hreflang="en" href="{BASE}/en/" />
  <link rel="alternate" hreflang="x-default" href="{BASE}/" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="MOTIF" />
  <meta property="og:title" content="{t['title']}" />
  <meta property="og:description" content="{t['desc']}" />
  <meta property="og:url" content="{url}" />
  <meta property="og:image" content="{img}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="{t['locale']}" />
  <meta property="og:locale:alternate" content="{t['alt']}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{t['title']}" />
  <meta name="twitter:description" content="{t['desc']}" />
  <meta name="twitter:image" content="{img}" />
'''
src = open(SRC, encoding="utf8").read()
# strip the original share/SEO block: from <title> up to (not including) the JSON-LD script
m = re.search(r'  <title>.*?(?=  <script type="application/ld\+json">)', src, re.S)
assert m, "title..json-ld block not found"
pre, post = src[:m.start()], src[m.end():]
pre = re.sub(r'  <meta name="description"[^\n]*\n', '', pre)
def build(lang, url, keep_title=None):
    html = pre + head_block(lang, url) + post
    return html
# root: Arabic share tags, bilingual <title> kept
root = build("ar", BASE + "/")
root = root.replace(f"<title>{T['ar']['title']}</title>", "<title>MOTIF | تطبيق مجاني لتنظيم هوية علامتك ومشاريعك | Organize your brand and projects</title>")
open(SRC, "w", encoding="utf8").write(root)
for lang in ("ar", "en"):
    h = build(lang, f"{BASE}/{lang}/")
    h = re.sub(r'<html lang="[a-z]+" dir="[a-z]+">', f'<html lang="{lang}" dir="{T[lang]["dir"]}">', h, 1)
    os.makedirs(f"site/{lang}", exist_ok=True)
    open(f"site/{lang}/index.html", "w", encoding="utf8").write(h)
print("ok")
