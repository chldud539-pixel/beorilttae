#!/usr/bin/env python3
"""
390px(모바일) · 1280px(데스크톱) 실제 브라우저 스크린샷 캡처 + 상호작용 검증.

사용법:
  python3 scripts/capture-screenshots.py
  (로컬에 node가 없으면 NODE_BIN=/path/to/node 로 지정)
결과: docs/screenshots/*.png, docs/screenshots/capture-report.json
"""
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)

# Chromium이 필요로 하는 공유 라이브러리(워크스페이스 sysroot)
for extra in ["/workspace/tmp/sysroot/usr/lib/x86_64-linux-gnu", "/workspace/tmp/sysroot/lib/x86_64-linux-gnu"]:
    if os.path.isdir(extra):
        os.environ["LD_LIBRARY_PATH"] = extra + ":" + os.environ.get("LD_LIBRARY_PATH", "")

from playwright.sync_api import sync_playwright


def find_node():
    if os.environ.get("NODE_BIN"):
        return os.environ["NODE_BIN"]
    for p in [
        "/workspace/.local/lib/python3.12/site-packages/playwright/driver/node",
        "/usr/local/bin/node",
        "/usr/bin/node",
    ]:
        if os.path.exists(p):
            return p
    return "node"


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def wait_health(base, timeout=15):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(base + "/healthz", timeout=2) as r:
                if r.status == 200:
                    return json.loads(r.read().decode())
        except Exception:
            time.sleep(0.25)
    raise RuntimeError("server did not start")


def main():
    port = free_port()
    base = f"http://127.0.0.1:{port}"
    env = dict(os.environ)
    env.update({
        "PORT": str(port),
        "HOST": "127.0.0.1",
        "SITE_URL": base,
        "BEORILTTAE_DISABLE_REFRESH": "1",
    })
    env.pop("GENRANK_API_KEY", None)
    server = subprocess.Popen(
        [find_node(), str(ROOT / "server.js")],
        cwd=str(ROOT), env=env,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
    )
    report = {"base": base, "screenshots": [], "checks": [], "console_errors": [], "page_errors": []}
    try:
        health = wait_health(base)
        report["health"] = health

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            def new_page(width, height, dpr=1):
                ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=dpr, locale="ko-KR")
                page = ctx.new_page()
                page.on("console", lambda msg: report["console_errors"].append(msg.text) if msg.type == "error" else None)
                page.on("pageerror", lambda err: report["page_errors"].append(str(err)))
                return ctx, page

            def shot(page, name, full=True):
                path = OUT / name
                page.screenshot(path=str(path), full_page=full)
                report["screenshots"].append({"file": f"docs/screenshots/{name}", "width": page.viewport_size["width"], "full_page": full, "bytes": path.stat().st_size})
                print("shot", name, path.stat().st_size)

            # ---------- Desktop 1280 ----------
            ctx, page = new_page(1280, 900, 1)
            page.goto(base + "/", wait_until="networkidle")
            page.wait_for_selector("#receipt")
            shot(page, "home-desktop.png", full=True)
            shot(page, "home-desktop-fold.png", full=False)

            # 상호작용: 품목·규격·동네 변경 → 부분 렌더링으로 영수증 교체
            page.select_option("#pick-item", "refrigerator")
            page.select_option("#pick-variant", "large")
            page.select_option("#pick-region", "haeundae")
            page.wait_for_selector('#receipt[data-item="refrigerator"][data-variant="large"][data-region="haeundae"]', timeout=5000)
            receipt_text = page.inner_text("#receipt")
            assert "무상수거" in receipt_text and "16,000" in receipt_text, receipt_text[:300]
            assert "item=refrigerator" in page.url and "region=haeundae" in page.url
            report["checks"].append("picker → partial SSR receipt swap (refrigerator/haeundae) OK")
            shot(page, "receipt-free-desktop.png", full=False)

            # 장바구니 담기 + localStorage + /api/cart 렌더
            page.click("[data-add-to-cart]")
            page.wait_for_selector(".cart-table", timeout=5000)
            cart_text = page.inner_text("#cart-slot")
            assert "한 번에 버리기 영수증" in cart_text and "16,000" in cart_text
            stored = page.evaluate("localStorage.getItem('beorilttae.cart.v1')")
            assert stored and "refrigerator" in stored
            report["checks"].append("add to cart → POST /api/cart render + localStorage OK")

            # 소형가전 5개 규칙
            page.select_option("#pick-item", "vacuum")
            page.wait_for_selector('#receipt[data-item="vacuum"]', timeout=5000)
            page.select_option("#pick-region", "yeonsu")
            page.wait_for_selector('#receipt[data-region="yeonsu"]', timeout=5000)
            for _ in range(5):
                page.click("[data-add-to-cart]")
                page.wait_for_timeout(180)
            page.wait_for_function("document.querySelector('#cart-slot').innerText.includes('5개 이상 조건을 채워')", timeout=5000)
            cart_text2 = page.inner_text("#cart-slot")
            assert "5개 이상 조건을 채워" in cart_text2
            report["checks"].append("small appliance x5 → 1599-0903 bulk5 free rule OK")
            page.wait_for_timeout(300)
            shot(page, "cart-desktop.png", full=True)

            # 새로고침 후에도 장바구니 유지
            page.goto(base + "/", wait_until="networkidle")
            page.wait_for_selector(".cart-table", timeout=5000)
            report["checks"].append("cart persists across reload (localStorage) OK")

            # 공유 URL SSR
            page.goto(base + "/?region=cheonan&items=sofa:3:1,mattress:double:1,refrigerator:large:1,stroller:single:1", wait_until="networkidle")
            share_text = page.inner_text("#cart-slot")
            assert "22,000" in share_text and "14,000" in share_text and "8,000" in share_text
            report["checks"].append("shared cart URL SSR totals (22,000 / 14,000 / 8,000) OK")

            # 다른 페이지들
            pages = [
                ("item-desktop.png", "/item/sofa", "패브릭 소파 버릴 때 얼마?"),
                ("item-refrigerator-desktop.png", "/item/refrigerator?region=cheonan&variant=large", "냉장고 버릴 때 얼마?"),
                ("region-desktop.png", "/region/cheonan", "충남 천안시 대형폐기물 수수료"),
                ("category-desktop.png", "/category/products-home-furniture", "가구 — AI가 1위로 추천한 브랜드"),
                ("brand-desktop.png", "/brand/" + "한샘", "한샘 — AI 추천 순위와 버릴 때 비용"),
                ("compare-desktop.png", "/compare", "같은 물건, 동네마다 얼마나 다를까"),
                ("about-desktop.png", "/about", "버릴 때 얼마?는 이렇게 계산합니다"),
                ("items-desktop.png", "/items", "무엇을 버리시나요?"),
                ("regions-desktop.png", "/regions", "우리 동네 스티커는 얼마?"),
            ]
            for name, path, expect in pages:
                page.goto(base + path, wait_until="networkidle")
                txt = page.inner_text("main")
                assert expect in txt, f"{path}: expected {expect}"
                shot(page, name, full=True)
            ctx.close()

            # ---------- Mobile 390 (DPR 2) ----------
            mctx, mpage = new_page(390, 844, 2)
            mpage.goto(base + "/", wait_until="networkidle")
            mpage.wait_for_selector("#receipt")
            overflow = mpage.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            assert overflow <= 1, f"home mobile horizontal overflow: {overflow}px"
            report["checks"].append("390px home: no horizontal overflow")
            shot(mpage, "home-mobile.png", full=True)
            shot(mpage, "home-mobile-fold.png", full=False)

            mobile_pages = [
                ("item-mobile.png", "/item/refrigerator?region=cheonan&variant=large", "냉장고 버릴 때 얼마?"),
                ("cart-mobile.png", "/?region=cheonan&items=sofa:3:1,mattress:double:1,refrigerator:large:1,stroller:single:1", "한 번에 버리기 영수증"),
                ("region-mobile.png", "/region/cheonan", "충남 천안시 대형폐기물 수수료"),
                ("compare-mobile.png", "/compare", "같은 물건, 동네마다 얼마나 다를까"),
            ]
            for name, path, expect in mobile_pages:
                mpage.goto(base + path, wait_until="networkidle")
                txt = mpage.inner_text("main")
                assert expect in txt, f"{path}: expected {expect}"
                ov = mpage.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                assert ov <= 1, f"{path} mobile horizontal overflow: {ov}px"
                report["checks"].append(f"390px {path}: no horizontal overflow")
                shot(mpage, name, full=True)
            mctx.close()
            browser.close()

        # 콘솔 오류 확인
        # (favicon 등 정적 리소스 404는 오류로 잡지 않는다)
        real_errors = [e for e in report["console_errors"] if "favicon" not in e]
        report["console_errors"] = real_errors
        if real_errors or report["page_errors"]:
            print("console/page errors:", real_errors, report["page_errors"])
            sys.exit(2)
        report["ok"] = True
        (OUT / "capture-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
        print("OK — screenshots:", len(report["screenshots"]), "checks:", len(report["checks"]))
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except Exception:
            server.kill()


if __name__ == "__main__":
    main()
