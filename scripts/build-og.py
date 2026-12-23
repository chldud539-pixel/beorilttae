#!/usr/bin/env python3
"""
버릴 때 얼마? 1200×630 og:image PNG 생성기.

사용법: python3 scripts/build-og.py
필요: Pillow, Noto Sans/Serif KR 폰트(리눅스 경로 또는 FONT_DIR 환경변수)
결과: public/og/*.png
"""
import json
import os
import unicodedata
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "public" / "og"
OUT.mkdir(parents=True, exist_ok=True)

FONT_DIRS = [os.environ.get("FONT_DIR", ""), "/workspace/.fonts", "/usr/share/fonts/pickle-hwp", "/usr/share/fonts/truetype/noto"]
def find_font(candidates):
    for d in FONT_DIRS:
        if not d:
            continue
        p = Path(d) / candidates[0]
        if p.exists():
            return str(p)
        for alt in candidates[1:]:
            p2 = Path(d) / alt
            if p2.exists():
                return str(p2)
    raise FileNotFoundError("Korean font not found: %s" % candidates)

SANS_BOLD = find_font(["NotoSansKR-Bold.ttf", "NotoSansCJKkr-Regular.ttf"])
SANS_XBOLD = find_font(["NotoSansKR-ExtraBold.ttf", "NotoSansKR-Bold.ttf", "NotoSansCJKkr-Regular.ttf"])
SERIF = find_font(["NotoSerifCJKkr-Regular.ttf", "NotoSerifCJK-Regular.ttc", "NotoSansKR-Bold.ttf"])
MONO = find_font(["NotoSansMonoCJKkr-Regular.ttf", "NotoSansKR-Regular.ttf"])

PAPER = "#F4F1EA"
PAPER_LIGHT = "#FBF9F3"
INK = "#1C1F21"
INK2 = "#3B3F41"
MUTED = "#6B6A62"
HAIR = "#C7BFAD"
RUST = "#C84B31"
RUST_DEEP = "#9A3520"
GREEN = "#1F6E4A"

W, H = 1200, 630


def font(path, size):
    return ImageFont.truetype(path, size)


def text_w(draw, text, f):
    return draw.textlength(text, font=f)


def wrap(draw, text, f, max_w, max_lines=3):
    """공백 단위로 먼저 나누고, 한 단어가 너무 길면 글자 단위로 쪼갠다."""
    lines = []
    for paragraph in text.split("\n"):
        tokens = paragraph.split(" ")
        cur = ""
        for tok in tokens:
            cand = (cur + " " + tok) if cur else tok
            if text_w(draw, cand, f) <= max_w:
                cur = cand
                continue
            if cur:
                lines.append(cur)
                cur = ""
            if text_w(draw, tok, f) <= max_w:
                cur = tok
            else:
                piece = ""
                for ch in tok:
                    if text_w(draw, piece + ch, f) > max_w and piece:
                        lines.append(piece)
                        piece = ch
                    else:
                        piece += ch
                cur = piece
        lines.append(cur)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        lines[-1] = lines[-1][:-1] + "…"
    return lines


def fnv1a_b36(text):
    h = 2166136261
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 16777619) & 0xFFFFFFFF
    chars = "0123456789abcdefghijklmnopqrstuvwxyz"
    s = ""
    while h:
        s = chars[h % 36] + s
        h //= 36
    return s.upper().rjust(7, "0")[:7]


def won(n):
    if n is None:
        return "—"
    return f"{int(n):,}원"


def base_canvas():
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    # 종이 점 격자
    for y in range(0, H, 12):
        for x in range(0, W, 12):
            d.point((x + (y // 12 % 2) * 6, y), fill="#E5DFD1")
    # 좌측 여백 스티커
    d.rectangle([64, 54, 320, 112], fill=RUST)
    d.text((84, 63), "버릴 때 얼마?", font=font(SANS_XBOLD, 34), fill="#FFFFFF")
    d.text((W - 64, 70), "GENRANK.COM · 2026-12-20", font=font(MONO, 22), fill=MUTED, anchor="ra")
    # 하단 괘선과 출처
    d.line([(64, H - 96), (W - 64, H - 96)], fill=INK, width=2)
    d.text((64, H - 70), "출처: GenRank.com 2026-12-20 한국어 에디션 · 지자체 공식 수수료 10곳 (2026-12-23 확인) · 1599-0903", font=font(SANS_BOLD, 19), fill=MUTED)
    return img, d


def stamp(d, cx, cy, r, line1, line2, color, dashed=False):
    for i in range(3 if not dashed else 1):
        rr = r - i * 5
        if dashed:
            # 점선 원
            import math
            seg = 48
            for k in range(seg):
                if k % 2 == 0:
                    a1 = 2 * math.pi * k / seg
                    a2 = 2 * math.pi * (k + 0.75) / seg
                    d.arc([cx - rr, cy - rr, cx + rr, cy + rr], start=math.degrees(a1), end=math.degrees(a2), fill=color, width=4)
            break
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=color, width=4)
    f1 = font(SANS_BOLD, 20 if len(line1) <= 5 else 16)
    f2 = font(SANS_XBOLD, 48 if len(line2) <= 4 else 34)
    d.text((cx, cy - 16), line1, font=f1, fill=color, anchor="mm")
    d.text((cx, cy + 24), line2, font=f2, fill=color, anchor="mm")


def save(img, name):
    img.save(OUT / name, "PNG", optimize=True)


def make(title, subtitle, stamp_lines=None, stamp_color=GREEN, stamp_dashed=False, title_size=82, tag=None):
    img, d = base_canvas()
    max_w = 760 if stamp_lines else 1060
    # 제목: 세리프 + 살짝 굵게
    f_title = font(SERIF, title_size)
    lines = wrap(d, title, f_title, max_w, max_lines=2)
    y = 170
    for ln in lines:
        d.text((64, y), ln, font=f_title, fill=INK, stroke_width=1, stroke_fill=INK)
        y += int(title_size * 1.22)
    d.rectangle([64, y + 6, 188, y + 16], fill=RUST)
    y += 44
    f_sub = font(SANS_BOLD, 30)
    for ln in wrap(d, subtitle, f_sub, 1060 if not stamp_lines else 760, max_lines=2):
        d.text((64, y), ln, font=f_sub, fill=INK2)
        y += 44
    if tag:
        f_tag = font(SANS_BOLD, 22)
        tw = text_w(d, tag, f_tag)
        d.rectangle([64, y + 14, 64 + tw + 34, y + 62], outline=INK, width=2, fill=PAPER_LIGHT)
        d.text((64 + 17, y + 24), tag, font=f_tag, fill=INK)
    if stamp_lines:
        stamp(d, 1012, 344, 126, stamp_lines[0], stamp_lines[1], stamp_color, dashed=stamp_dashed)
    return img


def main():
    items_doc = json.loads((DATA / "items.json").read_text())
    regions_doc = json.loads((DATA / "regions.json").read_text())
    fees = json.loads((DATA / "fees.json").read_text())["regions"]
    cache = json.loads((DATA / "genrank-cache" / "2026-12-20.json").read_text())
    cats = cache["categories"]
    items = items_doc["items"]
    regions = regions_doc["regions"]

    # home
    save(make(
        "AI가 1위로 추천한 그 물건,\n버릴 때 얼마?",
        "품목과 동네를 고르면 지자체 스티커와 1599-0903 무상수거 자격을 영수증으로.",
        None, title_size=76, tag="지자체 10곳 · 품목 24 · GenRank 18개 카테고리",
    ), "home.png")

    # items
    save(make("무엇을 버리시나요?", "24개 품목 · 41개 규격 · 지자체 10곳 수수료 비교와 1599-0903 판별", None, tag="품목별 안내"), "items.png")
    save(make("우리 동네 스티커는 얼마?", "충남 천안 · 서울 강남·마포·송파 · 경기 수원 · 부산 해운대 · 대구 수성 · 인천 연수 · 대전 유성 · 광주 서구", None, tag="지자체 10곳"), "regions.png")
    save(make("같은 물건,\n동네마다 얼마나 다를까", "GenRank 18개 카테고리 × 지자체 10곳 × 1599-0903 판별", ("최대", "13배"), RUST, title_size=78), "compare.png")
    save(make("버릴 때 얼마?는\n이렇게 계산합니다", "GenRank.com API · 지자체 공식 수수료 10곳 · E-순환거버넌스 1599-0903", None, tag="출처·방법"), "about.png")

    # items OG
    def fee_at(region, item, variant):
        e = fees.get(region, {}).get(item, {}).get(variant)
        return e["fee"] if e else None

    for it in items:
        def fees_for(slug):
            vals = [e["fee"] for r in fees.values() for e in (r.get(slug) or {}).values() if e and e["fee"] is not None]
            return (min(vals), max(vals)) if vals else (None, None)
        lo, hi = fees_for(it["slug"])
        rule = it["pickup"]["rule"]
        if rule == "single":
            st = ("무상수거", "0원"); col = GREEN
            sub = f"{it['name']} · 1599-0903 단일 무상방문수거 대상 · 스티커 참고 {won(lo)}~{won(hi)}"
        elif rule == "bulk5":
            st = ("5개 이상", "0원"); col = RUST
            sub = f"{it['name']} · 단독은 지자체 스티커 {won(lo)}~{won(hi)} · 5개 이상 모으면 0원"
            col_dash = False
        else:
            st = ("스티커", "필수"); col = RUST
            sub = f"{it['name']} · 1599-0903 불가 · 지자체 스티커 {won(lo)}~{won(hi)} ({it['variants'][0]['label']})"
        save(make(f"{it['name']}\n버릴 때 얼마?", sub, st, col, title_size=76, tag=f"품목 · {it['group']}"), f"item-{it['slug']}.png")

    # regions OG
    for r in regions:
        slug = r["slug"]
        sofa = fee_at(slug, "sofa", "3")
        mat = fee_at(slug, "mattress", "double")
        fridge = fee_at(slug, "refrigerator", "large")
        sub = f"소파 3인용 {won(sofa)} · 매트리스 2인용 {won(mat)} · 냉장고 500L↑ 참고 {won(fridge)}"
        save(make(f"{r['name']}\n대형폐기물 수수료", sub, ("공식 표", "확인"), INK, title_size=74, tag=f"{r['checkedAt']} 확인 · 인터넷 신고 링크"), f"region-{slug}.png")

    # category OG
    for key, cat in cats.items():
        rankings = cat["rankings"]["rankings"]
        leader = rankings[0]
        top3 = ", ".join(f"{x['rank']}. {x['name']}" for x in rankings[:3])
        save(make(
            f"{cat.get('name_ko') or cat.get('name') or key}\nGenRank 순위",
            f"1위 {leader['name']} {leader['score']:.1f}점 — {top3}",
            ("1위", f"{leader['score']:.0f}점"), RUST, title_size=74,
            tag=f"GenRank.com 2026-12-20 · 브랜드 {cat['rankings']['total']}개",
        ), f"category-{key}.png")

    # brand OG
    seen = set()
    for key, cat in cats.items():
        for row in cat["rankings"]["rankings"]:
            slug = row["slug"]
            if slug in seen:
                continue
            seen.add(slug)
            save(make(
                f"{row['name']}",
                f"GenRank {cat.get('name_ko') or cat.get('name') or key} {row['rank']}위 · {row['score']:.1f}점 ({cache['week_start']})",
                ("순위", f"{row['rank']}위"), RUST, title_size=76,
                tag="AI 추천 브랜드 · 버릴 때 얼마?",
            ), f"brand-{fnv1a_b36(slug)}.png")

    print("generated", len(list(OUT.glob('*.png'))), "PNG files in", OUT)


if __name__ == "__main__":
    main()
