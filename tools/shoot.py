#!/usr/bin/env python3
"""Captures visuelles multi-étapes / multi-résolutions via Playwright.

Rendu logiciel (swiftshader) => faible FPS. On désactive le lagSmoothing GSAP
après chargement pour que les timelines avancent au temps réel malgré le faible
nombre de frames. Usage: python3 shoot.py [intro|open|finale|hero]
"""
import sys, time, os
from playwright.sync_api import sync_playwright

URL = "http://localhost:8731/"
OUT = os.path.join(os.path.dirname(__file__), "..", "tmp-shots")
os.makedirs(OUT, exist_ok=True)

RESOS = {
    "mobile-390": (390, 844),
    "mobile-430": (430, 932),
    "desktop-1920": (1920, 1080),
    "desktop-2560": (2560, 1600),
}
WORK = (1280, 720)  # résolution de travail pour les phases d'animation

ARGS = [
    "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist", "--enable-webgl",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
]

mode = sys.argv[1] if len(sys.argv) > 1 else "hero"

NO_LAG = """() => { const x=window.__xmas; if(x && x.gsap){
  x.gsap.globalTimeline.getChildren(false,true,true).forEach(t=>t.kill());
  x.gsap.ticker.lagSmoothing(0);
} }"""

def new_page(ctx):
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
    return pg, errs

def wait_ready(pg):
    for _ in range(80):
        if pg.evaluate("() => !!window.__xmas"):
            break
        time.sleep(0.25)
    # attendre la fin du préchauffage des shaders (loader masqué)
    for _ in range(140):
        hidden = pg.evaluate(
            "() => { const l=document.getElementById('loader');"
            " return !l || getComputedStyle(l).display==='none' || parseFloat(getComputedStyle(l).opacity) < 0.05; }"
        )
        if hidden:
            break
        time.sleep(0.25)
    pg.evaluate(NO_LAG)

def run():
    all_err = []
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=ARGS)
        if mode == "hero":
            for name, (w, h) in RESOS.items():
                ctx = b.new_context(viewport={"width": w, "height": h})
                ctx.add_init_script("try{localStorage.clear()}catch(e){}")
                pg, errs = new_page(ctx)
                pg.goto(URL, wait_until="load")
                wait_ready(pg)
                # sauter l'intro pour l'état d'ensemble stable
                pg.evaluate("() => { const x=window.__xmas; x.cine.playIntro(true); }")
                time.sleep(2.5)
                pg.screenshot(path=f"{OUT}/hero_{name}.png", timeout=150000, animations="disabled")
                all_err += [f"{name}: {e}" for e in errs]
                ctx.close()
        else:
            ctx = b.new_context(viewport={"width": WORK[0], "height": WORK[1]})
            ctx.add_init_script("try{localStorage.clear()}catch(e){}")
            pg, errs = new_page(ctx)
            pg.goto(URL, wait_until="load")
            wait_ready(pg)
            if mode == "intro":
                for t in (0.0, 1.5, 3.0, 5.0, 7.0):
                    time.sleep(1.5)
                    pg.screenshot(path=f"{OUT}/intro_{t:.1f}.png")
            elif mode == "open":
                pg.evaluate("() => window.__xmas.cine.playIntro(true)")
                time.sleep(2.0)
                idx = int(sys.argv[2]) if len(sys.argv) > 2 else 0
                pg.evaluate(f"() => window.__xmas.cine.openGift(window.__xmas.gifts[{idx}])")
                for label in ("push", "anticip", "lid", "burst", "treasure", "message"):
                    time.sleep(0.9)
                    pg.screenshot(path=f"{OUT}/open_{label}.png")
            elif mode == "finale":
                pg.evaluate("""() => { const x=window.__xmas;
                    x.gifts.forEach(g=>x.cine.openGift(g,{instant:true}));
                    x.cine.playFinale(); }""")
                for label in ("a", "b", "c", "d"):
                    time.sleep(1.2)
                    pg.screenshot(path=f"{OUT}/finale_{label}.png")
            all_err += errs
            ctx.close()
        b.close()
    print("\n".join(all_err) if all_err else "no errors")

run()
