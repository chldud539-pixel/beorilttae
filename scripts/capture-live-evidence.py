#!/usr/bin/env python3
"""
라이브 배포(기본 https://beorilttae.onrender.com)에서 모바일(390×844, DPR 2)·데스크톱(1280×900)
실제 화면을 캡처하고 디자인 실측치(가로 넘침·폰트·대비·여백·터치 타깃·콘솔 오류)를 기록한다.

사용법:
  python3 scripts/capture-live-evidence.py [--base https://beorilttae.onrender.com]

결과:
  docs/screenshots/mobile-home.png
  docs/screenshots/mobile-receipt-free.png
  docs/screenshots/mobile-cart.png
  docs/screenshots/mobile-compare.png   (라이브 /compare 390px 실캡처 3구간을 세로로 이어 붙임)
  docs/screenshots/desktop-home.png
  docs/screenshots/design-evidence-2026-12-24.json
"""
import argparse
import json
import os
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)

for extra in ["/workspace/tmp/sysroot/usr/lib/x86_64-linux-gnu", "/workspace/tmp/sysroot/lib/x86_64-linux-gnu"]:
    if os.path.isdir(extra):
        os.environ["LD_LIBRARY_PATH"] = extra + ":" + os.environ.get("LD_LIBRARY_PATH", "")

from playwright.sync_api import sync_playwright

KST = timezone(timedelta(hours=9))

CAPTURE_JS = r"""
() => {
  const cs = (el) => el ? getComputedStyle(el) : null;
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {x: Math.round(r.left), y: Math.round(r.top + window.scrollY), w: Math.round(r.width), h: Math.round(r.height)};
  };
  const style = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const s = getComputedStyle(el);
    return {
      fontFamily: s.fontFamily, fontSize: s.fontSize, lineHeight: s.lineHeight, fontWeight: s.fontWeight,
      color: s.color, backgroundColor: s.backgroundColor,
      padding: s.padding, margin: s.margin, borderRadius: s.borderRadius
    };
  };
  const targets = [];
  for (const sel of ["#pick-item", "#pick-variant", "#pick-region", "[data-add-to-cart]", ".top-nav a", ".preset-btn", "footer a"]) {
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        targets.push({sel, text: (el.innerText || el.tagName).trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height)});
      }
    }
  }
  return {
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    overflowPx: document.documentElement.scrollWidth - window.innerWidth,
    dpr: window.devicePixelRatio,
    fonts: {
      bodyComputed: cs(document.body).fontFamily,
      h1Computed: cs(document.querySelector("h1")).fontFamily,
      bodySize: cs(document.body).fontSize,
      bodyLineHeight: cs(document.body).lineHeight,
      h1Size: cs(document.querySelector("h1")).fontSize,
      checks: {
        Pretendard: document.fonts.check('16px "Pretendard"'),
        NotoSansKR: document.fonts.check('16px "Noto Sans KR"'),
        NotoSerifKR: document.fonts.check('16px "Noto Serif KR"')
      }
    },
    colors: {
      bodyBackground: cs(document.body).backgroundColor,
      bodyColor: cs(document.body).color,
      muted: cs(document.querySelector(".hero-lead, .page-lead, p")) ? cs(document.querySelector(".hero-lead, .page-lead, p")).color : null,
      rustLink: cs(document.querySelector("a.btn, .btn--rust, .receipt-actions a")) ? cs(document.querySelector("a.btn, .btn--rust, .receipt-actions a")).color : null
    },
    padding: {
      main: style("main"),
      hero: style(".hero"),
      picker: style("#picker"),
      receipt: style("#receipt"),
      receiptPerf: style(".receipt-perf"),
      cartSlot: style("#cart-slot")
    },
    layout: {
      masthead: rect("header.masthead"), hero: rect(".hero"), picker: rect("#picker"),
      receipt: rect("#receipt"), workbench: rect(".workbench"), cartSlot: rect("#cart-slot"),
      findings: rect(".findings"), leaderboard: rect(".leaderboard"), main: rect("main")
    },
    touchTargets: targets,
    externalRequests: performance.getEntriesByType("resource").map(r => r.name).filter(u => !u.startsWith(location.origin)).length,
    resourceCount: performance.getEntriesByType("resource").length
  };
}
"""


def platform_fonts(cdp, page, selector):
    """Chrome DevTools Protocol로 실제 렌더링에 쓰인 폰트 목록을 읽는다."""
    try:
        doc = cdp.send("DOM.getDocument", {"depth": 1})
        node = cdp.send("DOM.querySelector", {"nodeId": doc["root"]["nodeId"], "selector": selector})
        if not node or not node.get("nodeId"):
            return None
        fonts = cdp.send("CSS.getPlatformFontsForNode", {"nodeId": node["nodeId"]})
        return [{"familyName": f["familyName"], "glyphCount": f["glyphCount"]} for f in fonts.get("fonts", [])]
    except Exception as exc:  # 기록 실패는 캡처를 막지 않는다
        return {"error": str(exc)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="https://beorilttae.onrender.com")
    args = ap.parse_args()
    base = args.base.rstrip("/")

    report = {
        "capturedAt": datetime.now(KST).isoformat(timespec="seconds"),
        "base": base,
        "browser": "Chromium headless (Playwright)",
        "screenshots": [],
        "mobile": {},
        "desktop": {},
        "consoleErrors": [],
        "pageErrors": [],
        "failedRequests": [],
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # ---------------- Mobile 390×844 DPR 2 ----------------
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR")
        mpage = mctx.new_page()
        mpage.on("console", lambda m: report["consoleErrors"].append(m.text) if m.type == "error" else None)
        mpage.on("pageerror", lambda e: report["pageErrors"].append(str(e)))
        mpage.on("requestfailed", lambda r: report["failedRequests"].append(r.url))
        cdp = mctx.new_cdp_session(mpage)
        cdp.send("DOM.enable")
        cdp.send("CSS.enable")

        def shot(page, name, clip=None, full=False):
            path = OUT / name
            page.screenshot(path=str(path), clip=clip, full_page=(full or clip is not None))
            report["screenshots"].append({"file": f"docs/screenshots/{name}", "clip": clip, "fullPage": full, "bytes": path.stat().st_size})
            print("shot", name, path.stat().st_size, "clip", clip)

        # 1) 홈 상단 + 계산기 (masthead + hero + picker)
        mpage.goto(base + "/", wait_until="networkidle", timeout=90000)
        m = mpage.evaluate(CAPTURE_JS)
        m["platformFonts"] = {"h1": platform_fonts(cdp, mpage, "h1"), "body": platform_fonts(cdp, mpage, ".hero-lead"), "button": platform_fonts(cdp, mpage, "[data-add-to-cart]")}
        report["mobile"]["home"] = m
        picker = m["layout"]["picker"]
        shot(mpage, "mobile-home.png", clip={"x": 0, "y": 0, "width": 390, "height": picker["y"] + picker["h"] + 16})

        # 2) 0원 무상수거 영수증 (/item/washer?region=haeundae&variant=drum — 결제 안내 숨김)
        mpage.goto(base + "/item/washer?region=haeundae&variant=drum", wait_until="networkidle", timeout=90000)
        w = mpage.evaluate(CAPTURE_JS)
        receipt_text = mpage.inner_text("#receipt")
        w["receiptChecks"] = {
            "hasZeroWon": "0\n원" in receipt_text or "0원" in receipt_text,
            "hasFreePickup": "1599-0903 무상방문수거" in receipt_text,
            "hasPaymentNotice": ("현금" in receipt_text or "계좌이체" in receipt_text or "카드" in receipt_text),
            "headline": mpage.inner_text(".verdict").replace("\n", " ")[:120],
        }
        report["mobile"]["receiptFree"] = w
        head = w["layout"]["hero"] or w["layout"]["main"]
        page_head = mpage.query_selector("header.page-head")
        top = 160
        rc = w["layout"]["receipt"]
        shot(mpage, "mobile-receipt-free.png", clip={"x": 0, "y": top, "width": 390, "height": rc["y"] + rc["h"] + 16 - top})

        # 3) 공유 장바구니 (region=cheonan&items=...)
        cart_url = base + "/?region=cheonan&items=sofa:3:1,mattress:double:1,refrigerator:large:1,stroller:single:1"
        mpage.goto(cart_url, wait_until="networkidle", timeout=90000)
        c = mpage.evaluate(CAPTURE_JS)
        c["cartChecks"] = {
            "cartSlotTop": c["layout"]["cartSlot"]["y"],
            "pickerTopAfterCart": c["layout"]["picker"]["y"],
            "cartText": mpage.inner_text("#cart-slot").replace("\n", " ")[:240],
        }
        report["mobile"]["cart"] = c
        cs = c["layout"]["cartSlot"]
        shot(mpage, "mobile-cart.png", clip={"x": 0, "y": 0, "width": 390, "height": cs["y"] + cs["h"] + 16})

        # 4) /compare — 13배 차이 + 0원 자체 무상 각주 + 청소기 1,000원~3,000원 (실캡처 3구간을 세로로 이어 붙임)
        mpage.goto(base + "/compare", wait_until="networkidle", timeout=90000)
        cp = mpage.evaluate(CAPTURE_JS)
        cp["sections"] = mpage.evaluate("""() => [...document.querySelectorAll('main > *')].map(e => { const r = e.getBoundingClientRect(); return {tag: e.tagName, cls: e.className.toString(), y: Math.round(r.top + window.scrollY), h: Math.round(r.height), head: e.innerText.slice(0, 48).replace(/\\n/g, ' ')}; })""")
        c0 = mpage.evaluate("""() => { const a = [...document.querySelectorAll('td')].find(t => t.innerText.trim() === '13배'); if (!a) return null; const r = a.closest('tr').getBoundingClientRect(); return {y: Math.round(r.top + scrollY), h: Math.round(r.height)}; }""")
        cp["spread13row"] = c0
        cp["zeroNote"] = mpage.evaluate("""() => { const p = [...document.querySelectorAll('p.table-note')].find(x => x.innerText.includes('자체 무상수거')); if (!p) return null; const r = p.getBoundingClientRect(); return {y: Math.round(r.top + scrollY), h: Math.round(r.height), text: p.innerText.slice(0, 130)}; }""")
        cp["vacuumLine"] = mpage.evaluate("""() => { const p = [...document.querySelectorAll('p')].find(x => x.innerText.includes('청소기 단독 스티커는')); if (!p) return null; const r = p.getBoundingClientRect(); return {y: Math.round(r.top + scrollY), h: Math.round(r.height), text: p.innerText.slice(0, 160)}; }""")
        report["mobile"]["compare"] = cp
        # 실캡처 4구간 (모두 390px 폭, DPR 2) — 13배 표는 .table-wrap 컨테이너만 가로 스와이프해서 배수 열을 보여 준다
        wraps = mpage.evaluate("""() => [...document.querySelectorAll('.table-wrap')].map(w => ({clientWidth: w.clientWidth, scrollWidth: w.scrollWidth}))""")
        cp["tableWraps"] = wraps
        z = cp["zeroNote"]
        v = cp["vacuumLine"]
        spread_y = cp["sections"][2]["y"]  # 발견 02 section
        table_y = None
        for sec_i, s in enumerate(cp["sections"]):
            if s["cls"] == "compare-block" and s["head"].startswith("발견 02"):
                spread_y = s["y"]
                break
        tbl = mpage.query_selector_all(".table-wrap")[1]
        tbb = tbl.bounding_box()
        table_y = round(tbb["y"])
        crops = [
            {"x": 0, "y": max(0, z["y"] - 24), "width": 390, "height": z["h"] + 48},              # 0원 자체 무상 각주
            {"x": 0, "y": spread_y, "width": 390, "height": table_y - spread_y},                       # 발견 02 제목·설명
            {"x": 0, "y": table_y, "width": 390, "height": 470},                                       # 표 (가로 스와이프 후)
            {"x": 0, "y": v["y"] - 110, "width": 390, "height": v["h"] + 150},                          # 발견 04 청소기 1,000원~3,000원
        ]
        try:
            from PIL import Image
            parts = []
            for i, clip in enumerate(crops):
                tmp = OUT / f".compare-crop-{i}.png"
                if i == 2:
                    mpage.evaluate("() => { const w = document.querySelectorAll('.table-wrap')[1]; w.scrollLeft = w.scrollWidth; }")
                    mpage.wait_for_timeout(150)
                mpage.screenshot(path=str(tmp), clip=clip, full_page=True)
                if i == 2:
                    mpage.evaluate("() => { const w = document.querySelectorAll('.table-wrap')[1]; w.scrollLeft = 0; }")
                parts.append(Image.open(tmp).convert("RGB"))
                tmp.unlink()
            gap = 10
            width = max(im.width for im in parts)
            height = sum(im.height for im in parts) + gap * (len(parts) - 1)
            canvas = Image.new("RGB", (width, height), (244, 241, 234))  # --paper #F4F1EA
            y = 0
            for im in parts:
                canvas.paste(im, (0, y))
                y += im.height + gap
            canvas.save(OUT / "mobile-compare.png", optimize=True)
            report["screenshots"].append({"file": "docs/screenshots/mobile-compare.png", "clip": crops, "composite": True, "note": "real live captures at 390px; crop 3 = table container scrolled to its right edge to show the 13x column", "bytes": (OUT / "mobile-compare.png").stat().st_size})
            print("shot mobile-compare.png (composite of", len(parts), "crops)", (OUT / "mobile-compare.png").stat().st_size)
        except Exception as exc:
            # Pillow가 없으면 13배 구간 캡처만 남긴다
            print("PIL composite failed:", exc, file=sys.stderr)
            shot(mpage, "mobile-compare.png", clip=crops[2])

        mctx.close()

        # ---------------- Desktop 1280×900 ----------------
        dctx = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1, locale="ko-KR")
        dpage = dctx.new_page()
        dpage.on("console", lambda m: report["consoleErrors"].append(m.text) if m.type == "error" else None)
        dpage.on("pageerror", lambda e: report["pageErrors"].append(str(e)))
        dpage.on("requestfailed", lambda r: report["failedRequests"].append(r.url))
        dpage.goto(base + "/", wait_until="networkidle", timeout=90000)
        d = dpage.evaluate(CAPTURE_JS)
        report["desktop"]["home"] = d
        shot(dpage, "desktop-home.png", full=True)
        dctx.close()
        browser.close()

    # 대비비 계산 (WCAG 2.1)
    def lum(rgb):
        def ch(v):
            v = v / 255.0
            return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2])

    def parse(css):
        nums = css[css.index("(") + 1: css.index(")")].split(",")
        return [int(float(x)) for x in nums[:3]]

    def ratio(a, b):
        la, lb = lum(parse(a)), lum(parse(b))
        hi, lo = max(la, lb), min(la, lb)
        return round((hi + 0.05) / (lo + 0.05), 2)

    bg = report["mobile"]["home"]["colors"]["bodyBackground"]
    fg = report["mobile"]["home"]["colors"]["bodyColor"]
    report["contrast"] = {
        "bodyInkOnPaper": {"fg": fg, "bg": bg, "ratio": ratio(fg, bg)},
        "heroLeadOnPaper": {"fg": report["mobile"]["home"]["colors"]["muted"], "bg": bg, "ratio": ratio(report["mobile"]["home"]["colors"]["muted"], bg)},
        "cssVariables": {"--paper": "#F4F1EA", "--paper-light": "#FBF9F3", "--ink": "#1C1F21", "--ink-2": "#3B3F41", "--muted": "#6B6A62", "--rust": "#C84B31", "--green": "#1F6E4A", "--green-deep": "#155237"},
        "namedPairs": {
            "ink #1C1F21 on paper #F4F1EA": ratio("rgb(28,31,33)", "rgb(244,241,234)"),
            "ink-2 #3B3F41 on paper #F4F1EA": ratio("rgb(59,63,65)", "rgb(244,241,234)"),
            "muted #6B6A62 on paper #F4F1EA": ratio("rgb(107,106,98)", "rgb(244,241,234)"),
            "white on rust #C84B31": ratio("rgb(255,255,255)", "rgb(200,75,49)"),
            "green-deep #155237 on paper #F4F1EA": ratio("rgb(21,82,55)", "rgb(244,241,234)"),
            "green #1F6E4A on paper #F4F1EA": ratio("rgb(31,110,74)", "rgb(244,241,234)"),
        },
    }

    report["consoleErrors"] = [e for e in report["consoleErrors"] if "favicon" not in e]
    report["ok"] = not report["consoleErrors"] and not report["pageErrors"]
    path = OUT / "design-evidence-2026-12-24.json"
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print("wrote", path, "ok =", report["ok"])
    if not report["ok"]:
        print("consoleErrors", report["consoleErrors"])
        print("pageErrors", report["pageErrors"])
        sys.exit(2)


if __name__ == "__main__":
    main()
