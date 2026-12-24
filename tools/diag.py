#!/usr/bin/env python3
import time, os
from playwright.sync_api import sync_playwright

URL = "http://localhost:8731/"
OUT = os.path.join(os.path.dirname(__file__), "..", "tmp-shots")
os.makedirs(OUT, exist_ok=True)
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist", "--enable-webgl"]

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=ARGS)
    ctx = b.new_context(viewport={"width": 1600, "height": 900})
    ctx.add_init_script("try{localStorage.clear()}catch(e){}")
    page = ctx.new_page()
    logs = []
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
    page.on("pageerror", lambda e: logs.append(f"[PAGEERROR] {e}"))
    page.goto(URL, wait_until="load")
    time.sleep(6)
    has = page.evaluate("() => !!window.__xmas")
    loader = page.evaluate("() => { const l=document.getElementById('loader'); return l ? getComputedStyle(l).display : 'none-el'; }")
    fb = page.evaluate("() => { const f=document.getElementById('fallback'); return f ? f.hidden : 'none-el'; }")
    # luminosité moyenne du canvas (非noir ?)
    bright = page.evaluate("""() => {
      const c = document.getElementById('scene');
      if(!c) return -1;
      // lecture d'un pixel central via un canvas 2d temporaire
      const t = document.createElement('canvas'); t.width=50; t.height=50;
      const x = t.getContext('2d'); x.drawImage(c, 0,0,50,50);
      const d = x.getImageData(0,0,50,50).data; let s=0;
      for(let i=0;i<d.length;i+=4) s += d[i]+d[i+1]+d[i+2];
      return s/(50*50*3);
    }""")
    page.screenshot(path=f"{OUT}/diag.png")
    print("has __xmas:", has, "| loader display:", loader, "| fallback.hidden:", fb, "| canvas avg brightness:", bright)
    print("--- console (first 40) ---")
    print("\n".join([l for l in logs if "willReadFrequently" not in l][:40]))
    b.close()
