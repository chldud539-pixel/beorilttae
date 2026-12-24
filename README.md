# 버릴 때 얼마?

> **AI가 1위로 추천한 그 가구·가전, 버릴 때 우리 동네 스티커 얼마고 1599-0903 공짜 수거는 될까?**

GenRank.com 온라인 해커톤 2027 **개발 트랙 출품작** (참가번호 `0549`)
결제 전에는 잘 보이지 않는 **처분 비용**을 먼저 계산하는 Node.js 무의존성 SSR 웹 서비스입니다.

- 품목(24종·41규격)과 지자체(10곳)를 고르면 **지자체 대형폐기물 스티커 수수료**, **1599-0903 폐가전 무상방문수거 가능 여부**, **GenRank.com 카테고리 1위 브랜드**를 한 장의 「버릴 때 영수증」으로 보여줍니다.
- 이사·교체 때 여러 품목을 **장바구니**(localStorage + URL 쿼리 공유)에 담아 한 번에 버리는 총액과 무상수거로 아끼는 돈을 합산합니다.
- 18개 카테고리 1위 추천 브랜드와 10개 지자체 공시 수수료를 맞대어 **무상수거 비율·지자체 간 최대 격차·원형 훼손 함정** 같은 발견을 `/compare`에 정리했습니다.

---

## 1. 실행 방법

```bash
# 요구: Node.js 18 이상 (외부 패키지 0개 — npm install 불필요)
cd projects/beorilttae

# (선택) 새 GenRank 에디션 자동 확인을 켜려면 서버 환경변수로 키를 넣습니다.
# 키는 HTML·저장소·로그에 출력되지 않습니다.
export GENRANK_API_KEY=...        # 없어도 캐시(2026-12-20)로 모든 페이지가 동작합니다.

PORT=3000 SITE_URL=http://localhost:3000 node server.js
# → http://localhost:3000
```

- `.env.example`에 필요한 환경변수 예시가 있습니다. `.env`는 `.gitignore`에 포함되어 있습니다.
- 테스트 / 데이터 검증 / OG 이미지 재생성:

```bash
node --test                   # 단위·SSR·GenRank 동기화 테스트 53개
node scripts/verify-data.js   # 데이터 커버리지·매핑 검증
python3 scripts/build-og.py   # 1200×630 og:image PNG 224장 재생성 (Pillow + Noto 폰트)
python3 scripts/capture-screenshots.py  # 390/1280 실제 브라우저 스크린샷 + 상호작용 검증
```

### 환경변수

| 변수 | 필수 | 설명 |
|---|---|---|
| `GENRANK_API_KEY` | 아니오 | GenRank.com API 키. 서버에서만 읽음. 없으면 캐시만 사용 |
| `PORT` | 아니오 | 기본 3000 |
| `HOST` | 아니오 | 기본 0.0.0.0 |
| `SITE_URL` | 배포 시 권장 | canonical·og:image·sitemap에 쓰는 공개 주소 (예: `https://beorilttae.onrender.com`) |
| `BEORILTTAE_REFRESH_MS` | 아니오 | 새 에디션 확인 주기(ms), 기본 6시간 |
| `BEORILTTAE_DATA_DIR` | 아니오 | 데이터 디렉터리 override(테스트용) |

---

## 2. 주요 화면

### 라이브 실캡처 — 모바일 390×844 (DPR 2) · 데스크톱 1280×900

2026-12-24 22:12 KST에 **배포 중인 라이브 사이트**(`https://beorilttae.onrender.com`)를 Chromium(Playwright)으로 직접 열어 캡처한 화면입니다. 스크립트는 [`scripts/capture-live-evidence.py`](scripts/capture-live-evidence.py), 실측치는 [`docs/screenshots/design-evidence-2026-12-24.json`](docs/screenshots/design-evidence-2026-12-24.json)에 그대로 기록했습니다.

**① 모바일 홈 — 첫 화면(마스트헤드·히어로) + 계산기** `docs/screenshots/mobile-home.png` (390×1035 CSS px @2x)

![모바일 홈 — 상단과 계산기](docs/screenshots/mobile-home.png)

- 390px 폭에서 좌우 14px 거터 · 콘텐츠 362px. 히어로(138–526px) 아래 계산기 선택기가 544px부터 첫 화면 안에 들어오고, 품목·규격·동네 선택기 3개는 각 362×49px, 「영수증 뽑기」 버튼은 높이 50px입니다.

**② 모바일 0원 무상수거 영수증 — `/item/washer?region=haeundae&variant=drum`** `docs/screenshots/mobile-receipt-free.png` (390×2029)

![모바일 0원 무상수거 영수증](docs/screenshots/mobile-receipt-free.png)

- 부산 해운대구 드럼세탁기: 지자체 스티커 26,000원 대신 1599-0903 무상방문수거로 **0원**. 0원 영수증에서는 지자체 결제 안내(현금·카드·계좌이체)를 숨기고(`hasPaymentNotice: false`), 「무상수거 0원」 녹색 도장 · 「무상수거로 아끼는 돈 26,000원」 · GenRank 대형 가전 1위 LG전자(112.6점)를 함께 보여 줍니다.

**③ 모바일 공유 장바구니 — `/?region=cheonan&items=sofa:3:1,mattress:double:1,refrigerator:large:1,stroller:single:1`** `docs/screenshots/mobile-cart.png` (390×2016)

![모바일 공유 장바구니](docs/screenshots/mobile-cart.png)

- 공유 링크로 들어오면 장바구니가 히어로 바로 아래 **y=526px**에 나타나고(선택기 y=2057px보다 위), 4개 품목이 **가로 스크롤 없이 세로 카드**로 쌓입니다. 스티커 22,000원 → 무상 8,000원 절약 → 실제 낼 돈 14,000원.

**④ 모바일 `/compare` — 13배 차이 · 자체 무상 각주 · 청소기 1,000원~3,000원** `docs/screenshots/mobile-compare.png`

![모바일 비교 데이터](docs/screenshots/mobile-compare.png)

- 같은 390px 실캡처 4구간을 세로로 이어 붙인 이미지입니다: ① 「표의 0원은 지자체 자체 무상수거(0원) 품목입니다 — 강남구·마포구·송파구…」 각주 ② 「같은 규격인데 최대 13배 차이」 제목·설명 ③ 13배 표 첫 행(드럼세탁기 천안시 2,000원 → 해운대구 26,000원, 차액 24,000원, **13배**, 10곳 평균 7,600원) ④ 「청소기 단독 스티커는 **1,000원(수성구)~3,000원(유성구)**」. 표는 `.table-wrap` 컨테이너 안에서만 좌우 스와이프되므로(표 폭 662px vs 화면 362px) 페이지 자체 가로 넘침은 0px이고, ③은 표를 오른쪽 끝까지 민 상태입니다.

**⑤ 데스크톱 홈 1280×900 전체** `docs/screenshots/desktop-home.png` (전체 높이 3895px)

![데스크톱 홈](docs/screenshots/desktop-home.png)

### 데스크톱 (1280px)

| 홈 — 품목·동네 선택 → 즉시 영수증 | 장바구니 합산 — 이사 한 번에 버리기 |
|---|---|
| ![홈 데스크톱](docs/screenshots/home-desktop-fold.png) | ![장바구니](docs/screenshots/cart-desktop.png) |

| 품목 페이지 — 10개 지자체 비교·GenRank 연결 | 지역 페이지 — 공식 표·신고 링크 |
|---|---|
| ![품목](docs/screenshots/item-desktop.png) | ![지역](docs/screenshots/region-desktop.png) |

| 비교 데이터 — 데이터 기반 발견 | 카테고리 페이지 — GenRank Top 10 |
|---|---|
| ![비교](docs/screenshots/compare-desktop.png) | ![카테고리](docs/screenshots/category-desktop.png) |

| 브랜드 페이지 | 출처·방법 |
|---|---|
| ![브랜드](docs/screenshots/brand-desktop.png) | ![출처](docs/screenshots/about-desktop.png) |

### 모바일 (390px, DPR 2)

| 홈 (첫 화면) | 홈 전체 | 품목 |
|---|---|---|
| ![홈 모바일](docs/screenshots/home-mobile-fold.png) | ![홈 모바일 전체](docs/screenshots/home-mobile.png) | ![품목 모바일](docs/screenshots/item-mobile.png) |

| 장바구니 | 지역 | 비교 |
|---|---|---|
| ![장바구니 모바일](docs/screenshots/cart-mobile.png) | ![지역 모바일](docs/screenshots/region-mobile.png) | ![비교 모바일](docs/screenshots/compare-mobile.png) |

전체 스크린샷 목록과 브라우저 검증 결과: [`docs/screenshots/`](docs/screenshots/) · [`docs/screenshots/capture-report.json`](docs/screenshots/capture-report.json) · [`docs/screenshots/design-evidence-2026-12-24.json`](docs/screenshots/design-evidence-2026-12-24.json)

### og:image (1200×630 PNG, 224장)

`/public/og/`에 홈·품목 24·지역 10·카테고리 18·브랜드 167·비교·출처·목록 페이지용 PNG를 생성했습니다. 페이지별 `<meta property="og:image">`가 해당 PNG를 가리킵니다.

---

## 3. 페이지 · URL 구조 (SSR)

모든 페이지는 서버에서 완전한 HTML로 렌더링되며(JavaScript 없이도 영수증·표·링크가 모두 보임), 페이지별 `<title>`, `<meta name="description">`, `og:title/description/image`, `canonical`, JSON-LD를 가집니다.

| 경로 | 내용 |
|---|---|
| `/` | 품목·규격·지역 선택 → 「버릴 때 영수증」 즉시 표시. `?item=&variant=&region=` 지원, 장바구니는 `?region=&items=sofa:3:1,mattress:double:1` 쿼리로 공유 |
| `/items` | 24개 품목 목록 |
| `/item/{slug}` | 품목별 10개 지자체 수수료 비교표, GenRank 연결, 배출 주의사항 (예: `/item/sofa`) |
| `/regions` | 10개 지자체 비교 |
| `/region/{slug}` | 지자체 공식 수수료 전체 표, 신고 링크, 문의·수거 안내 (예: `/region/cheonan`) |
| `/category/{key}` | GenRank 카테고리 Top 10 + 이 카테고리 품목의 버릴 때 비용 (예: `/category/products-home-furniture`) |
| `/brand/{slug}` | GenRank 브랜드 순위 + 1위 품목 CTA (예: `/brand/한샘`) |
| `/question/{slug}` | GenRank 활성 질문 129개 페이지: 질문 원문, 속한 카테고리 1위·상위 5개, 이 질문이 걸린 품목의 버릴 때 비용, 질문 원문 링크 (예: `/question/home-furniture-best-sofa`) |
| `/compare` | 데이터 기반 발견: 무상수거 비율, 지자체 격차, 원형 훼손 함정, 소형가전 5개 규칙 |
| `/about` | 출처·방법, API 엔드포인트, AI 코딩 도구 사용 명시 |
| `/status` | GenRank 캐시·자동 갱신 상태 (키 값은 표시하지 않음) |
| `/robots.txt`, `/sitemap.xml`, `/healthz` | 검색엔진·모니터링 |
| `/?partial=receipt&...` | 영수증 HTML 조각(클라이언트 즉시 갱신용) |
| `POST /api/cart` | 장바구니 HTML 조각·합계 JSON (서버 렌더링 재사용) |

### 검색 노출

- `robots.txt`: 전체 허용(`/status` 제외), sitemap 지정. `noindex` 없음.
- `sitemap.xml`: 홈·목록·품목 24·지역 10·카테고리 18·브랜드 167·질문 129·비교·출처 (353 URL).
- canonical은 `SITE_URL` 기준 절대 URL, OG 이미지는 1200×630 PNG.
- 첫 HTML에 제목·본문·수수료·출처 링크가 전부 포함(클라이언트 렌더링 의존 없음).

---

## 4. GenRank.com API 사용 내역

- API base: `https://www.genrank.com/api/v2` · 한국어 인덱스(`language=ko`)
- 측정 주: **`2026-12-20`** (에디션 2026-52, 방법론 v7.2). `GET /runs?language=ko`에서 해당 주가 `completed`임을 확인했습니다.
- 캐시 파일: `data/genrank-cache/2026-12-20.json`

| 엔드포인트 | 쓰는 곳 |
|---|---|
| `GET /runs?language=ko` | 새 주간 에디션 완료 여부 확인(자동 갱신) |
| `GET /categories?language=ko&limit=1000` | 카테고리 이름·브랜드 수 |
| `GET /categories/{key}/rankings?language=ko&limit=10` | 카테고리 상위 10개 브랜드·점수·지난주 순위 |
| `GET /categories/{key}/questions?language=ko` | 활성 질문 목록과 질문 원문 링크 |

- 사용 카테고리 **18개** (`products-home-appliances-major`, `products-home-air`, `products-home-appliances-small`, `products-home-vacuums`, `products-home-furniture`, `products-home-mattresses`, `products-baby-strollers`, `products-baby-nursery`, `products-health-massage`, `products-sports-fitness`, `products-sports-cycling`, `products-music`, `products-home-water-purifiers`, `products-home-bidets`, `products-home-bedding`, `products-home-lighting`, `products-home-storage`, `products-electronics-tvs`)
- 캐시에 담긴 상위 브랜드 **167개**(중복 제거), 활성 질문 **129개**
- **출처 표기**: 수수료·브랜드가 나오는 모든 화면에 `출처: GenRank.com`, 측정 주(`2026-12-20`), 해당 카테고리·브랜드·질문의 GenRank 원문 딥링크를 붙입니다.
  - 카테고리: `https://www.genrank.com/ko-kr/c/{key}`
  - 에디션: `https://www.genrank.com/ko-kr/w/2026-52/c/{key}` (측정 주 `2026-12-20` = 사이트 주차 표기 `2026-52`)
  - 브랜드: `https://www.genrank.com/ko-kr/e/{slug}` (UTF-8 인코딩)
  - 질문: `https://www.genrank.com/ko-kr/q/{slug}`

### 주간 에디션 자동 갱신

- `lib/genrank.js`의 `checkAndSync()`가 `/runs?language=ko`로 새 `completed` 주를 확인하고, 새 주가 있으면 18개 카테고리의 rankings·questions를 다시 받아 `data/genrank-cache/{week}.json`을 씁니다.
- **API 한도(분당 30건) 대응**: 요청 사이 2.5초 간격(분당 24건 이하)으로 호출하고, 429/503이면 `Retry-After` 또는 60초를 기다려 1회 재시도합니다. 카테고리 하나가 끝날 때마다 `{week}.partial.json`에 부분 저장하고, 38건이 끝나면 임시 파일에 쓴 뒤 `rename`으로 원자적 교체하며 기존 캐시는 그대로 둡니다. 중간에 끊기면 다음 실행에서 부분 저장부터 이어 받습니다.
- 서버는 시작 직후 + 6시간마다 확인합니다(`server.startRefresh()`). 성공 시 메모리 모델을 다시 로드합니다.
- **오류·빈 결과 UI**: API 오류·429·키 없음·캐시 없음 모두 기존 캐시를 유지한 채 화면 상단·푸터·`/status`에 상태를 표시합니다. 캐시 자체가 없으면 GenRank 블록은 "순위를 표시할 수 없습니다" 안내만 렌더링하고 숫자를 지어내지 않습니다.
- 테스트: `tests/genrank.test.js`에서 가짜 API로 새 주 갱신·최신 주 스킵·503 stale 유지·키 미기록, 요청 간격 2.5초, 429 Retry-After 재시도, 부분 저장 후 이어 받기를 검증합니다.

### API 키 보안

- 키는 `process.env.GENRANK_API_KEY`로만 읽고 `Authorization: Bearer` 헤더에만 사용합니다.
- `.gitignore`에 `.env*`, `GENRANK_API_KEY*`를 등록했습니다. 저장소·HTML·로그·테스트 출력에 키를 쓰지 않으며, `tests/ssr.test.js`가 HTML에 `grk_` 문자열이 없는지 검사합니다.

---

## 5. 공공데이터 출처 (2026-12-23 확인)

### 지자체 대형폐기물 수수료 10곳

| 지자체 | 공식 출처 | 근거 |
|---|---|---|
| 충남 천안시 | https://www.cheonan.go.kr/kor/sub01_03_06.do | 조례 [별표 6] (2024-07-01 시행) |
| 서울 강남구 | https://clean.gangnam.go.kr/use/biwa/USEBIWA01000000.do | 조례 제8조 제1항 제1호 별표1 |
| 서울 마포구 | https://smartclean.mapo.go.kr/online/bulky/item | 조례 [별표 1] (2025-12-26 시행) |
| 서울 송파구 | https://www.songpa.go.kr/www/exhaustPrdlstList.do?exhaustPrdlstSe=EXHPRL_C&key=2118&rep=1 | 시행규칙 별표 6 |
| 경기 수원시 | https://www.rrfsuwon.co.kr/mobile/?p=17 | 조례 [별표 1] (2022-11-10 시행) |
| 부산 해운대구 | https://www.haeundae.go.kr/board/list.do?boardId=BBS_0000323&menuCd=DOM_000000102014007003 + 표준데이터(15114146, 2026-08-21) | 조례 [별표 3] (2026-07-01 시행) |
| 대구 수성구 | https://www.suseong.kr/index.do?menu_id=00000370 + 표준데이터(15114146, 2026-08-24) | 조례 [별표 1] (2025-11-10 시행) |
| 인천 연수구 | https://www.yeonsu.go.kr/discharge/kor/sub/charge.asp | 조례 [별표 1] (2024-12-23 시행) |
| 대전 유성구 | https://www.yuseong.go.kr/clean/html/sub02/02.html | 조례 별표 |
| 전남광주 서구 | https://www.seogu.gwangju.kr/menu.es?mid=a10308010200 | 조례 [별표 1의2] (2026-07-01 시행) |

- 전체 410개(지역 10 × 품목 24 × 규격 41) 칸 중 **374칸(91.2%)을 공식 표 값**으로 채웠고, 표에 없는 36칸은 같은 품목·규격을 공시한 지자체 평균을 **'평균 폴백'**으로 계산해 화면에 그 사실을 표시합니다.
- 지자체 표의 원문 표기·비고·유사품목 적용 여부는 `data/fees.json`의 `label`·`note`에 남겼습니다. 상세 표는 [`docs/DATA-SOURCES.md`](docs/DATA-SOURCES.md).

### E-순환거버넌스 1599-0903

- 수거기준: https://www.15990903.or.kr/portal/cnts/selectContents.do?cntnts_id=A1000005 (2026-12-23 확인)
- 예약: https://www.15990903.or.kr/portal/reserve/insertFormReserveStep01.do · 전화 1599-0903 (평일 08~18시, 주말·공휴일 휴무)
- 판별 로직 (`data/pickup-rules.json`, `lib/pickup.js`)
  - **단일 무상**: 냉장고·세탁기·에어컨·TV·태양광 패널 + 전기오븐, 러닝머신, 식기세척기, 공기청정기, 전기정수기, 냉온수기, 전자레인지, 제습기 등
  - **다량 5개 이상 무상**: 청소기·전기비데·전기밥솥·선풍기·프린터·모니터 등 소형 폐가전
  - **수거 불가**: 폐가구(소파·매트리스·장롱·아기침대·유모차 등), 러닝머신 제외 운동기구(자전거·실내자전거), 악기류(피아노), 의료기기(안마의자), 원형 훼손 제품, 안마의자, 소형 5개 미만

---

## 6. 데이터 기반 발견 (`/compare`)

1. **18개 추천 카테고리 중 무상수거 6개(33.3%), 조건부 2개, 스티커 필수 10개**
   - 무상: 대형 가전, 공기청정기·냉난방, 소형 주방가전(전자레인지), 청소기(5개↑ 조건부), 정수기, TV
   - 스티커: 가구, 매트리스, 유모차·카시트, 유아 가구, 마사지·안마의자, 홈트레이닝(러닝머신 제외), 자전거, 악기, 침구, 조명, 수납
2. **같은 규격 최대 13배 차이**: 드럼세탁기 천안시 2,000원 vs 해운대구 26,000원. 안마의자 5,000원(유성)~29,000원(해운대), 피아노 업라이트 10,000원~30,000원, 러닝머신 8,000원~20,000원.
3. **원형 훼손 함정**: 냉장고는 원형 보존 시 1599-0903으로 0원이지만, 냉각기 탈거·분해 순간 지자체 스티커(4,000~16,000원)로 전환됩니다.
4. **소형가전 5개 규칙**: 청소기 단독 스티커 1,000~3,000원 → 5개 이상 모으면 1599-0903 다량배출로 0원. 장바구니에서 5개를 채우면 자동으로 0원으로 계산합니다.

---

## 7. 테스트 · 검증

```text
node --test  →  tests 53 · pass 53 · fail 0
```

- `tests/data.test.js`: 품목 24·지자체 10·카테고리 18 매핑, 공식 수수료 표본 일치(천안·강남·마포·송파·수원·해운대·수성·연수·유성·서구), 커버리지 90% 이상, 평균 폴백, 격차 계산, 청소기 범위 정렬, 질문 인덱스 129개
- `tests/receipt.test.js`: 1599-0903 규칙, 영수증 계산(냉장고 0원/8,000원 절약, 소파 4,000원, 청소기 조건부), 이사 세트 합산(22,000 / 14,000 / 8,000), 소형가전 5개 규칙, 한국어 조사(받침) 판별
- `tests/genrank.test.js`: 2026-12-20 캐시 로드, 가짜 API로 새 주(2026-12-27) 자동 갱신·최신 주 스킵·503 stale 유지·키 미기록 확인, 2.5초 간격·429 재시도·부분 저장 이어 받기
- `tests/ssr.test.js`: 핵심 경로 SSR 상태·첫 HTML 콘텐츠·`title`/`description`/`canonical`/`og:*`/JSON-LD, 금지 표현(`AI 기반`, `한눈에`, `인사이트`, `스마트한`, `혁신적인`) 0건, partial 렌더, `POST /api/cart`, robots·sitemap(353 URL)·og PNG(1200×630), 404, 키 비노출, 질문 페이지·조사·확인일·0원 결제 안내·`/status` 경로 등

### 실제 브라우저 검증 (`scripts/capture-screenshots.py`)

- Chromium(Playwright)으로 1280×900 / 390×844(DPR 2)에서 19장 스크린샷 캡처(로컬 서버) + 라이브 실캡처 5장(아래 항목)
- 품목·규격·동네 변경 → `/?partial=receipt` 교체 및 URL 갱신
- 장바구니 담기 → `POST /api/cart` → localStorage 저장 → 새로고침 후 유지
- 소형가전 5개 담기 → 1599-0903 다량배출 0원 규칙 반영
- 공유 URL SSR 합계(22,000 / 14,000 / 8,000)
- 390px 전 페이지 가로 스크롤 없음(`scrollWidth <= innerWidth`), 콘솔·페이지 오류 0건
- 결과: `docs/screenshots/capture-report.json`

### 라이브 실캡처 검증 (`scripts/capture-live-evidence.py`)

- 배포 주소(`https://beorilttae.onrender.com`)를 Chromium(Playwright)으로 열어 390×844(DPR 2) 모바일 4화면과 1280×900 데스크톱 홈을 캡처 — `docs/screenshots/mobile-home.png` · `mobile-receipt-free.png` · `mobile-cart.png` · `mobile-compare.png` · `desktop-home.png`
- 가로 넘침 실측: 홈 `scrollWidth 390 = innerWidth 390`(0px), 0원 영수증 390, 공유 장바구니 390, `/compare` 390, 데스크톱 1280=1280
- 0원 영수증(`/item/washer?region=haeundae&variant=drum`): `무상수거`·`0원` 있고 결제 안내(현금·카드·계좌이체) 없음 확인(`receiptChecks`)
- 공유 장바구니: `#cart-slot` y=526px(선택기 y=2057px보다 위), 4품목 세로 카드, 실제 낼 돈 14,000원·절약 8,000원
- 외부 요청 0건(리소스는 CSS 1 + JS 1 = 2건), 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0
- 결과: `docs/screenshots/design-evidence-2026-12-24.json`

---

## 8. 디자인 원칙

- **컨셉**: 종이 스티커·동네 폐기물 신고필증·재활용 안내판. 오프화이트 신문지(`#F4F1EA`), 먹색 잉크(`#1C1F21`), 스티커 적갈(`#C84B31`), 무상수거 0원 녹색 도장(`#1F6E4A`)
- **피한 것**: 보라·파랑 그라데이션, 유리모피즘, 이모지 아이콘 남발, 동일한 카드 격자, AI 상투 문구
- **쓰는 것**: 실선·점선 절취선, 영수증 톱니, 회전 도장(stamp), `tabular-nums` 숫자, 신문형 괘선 표, 번호 매긴 발견 항목
- **반응형**: 1280px+ 데스크톱 / 390px 모바일 모두 가로 스크롤 없이 동작. 700px 이하에서 첫 화면에 선택기가 바로 보이도록 히어로를 압축
- **접근성**: 본문 건너뛰기 링크, `aria-current`, `aria-live`(영수증·장바구니 안내), 라벨 연결, 포커스 링

### 디자인 실측 근거 (라이브 2026-12-24 22:12 KST — `docs/screenshots/design-evidence-2026-12-24.json`)

| 항목 | 실측값 |
|---|---|
| 종이·잉크 | `--paper #F4F1EA` 바탕(5px 점 격자 종이 질감), `--ink #1C1F21` 본문, `--paper-light #FBF9F3` 영수증 카드, `--rust #C84B31` 스티커 적갈, `--green #1F6E4A` / `--green-deep #155237` 무상수거 0원 |
| 명도 대비(WCAG 2.1) | 본문 `#1C1F21` on `#F4F1EA` **14.69:1**, 보조 `#3B3F41` 9.43:1, 캡션 `#6B6A62` 4.82:1, 무상 녹색 `#1F6E4A` 5.5:1 · `#155237` 8.12:1, 도장 흰 글씨 on `#C84B31` 4.66:1 — 모두 AA(4.5:1) 이상 |
| 글꼴 | 본문 `Pretendard → Noto Sans KR → Apple SD Gothic Neo → Malgun Gothic → sans-serif`, 제목 `Noto Serif KR → Nanum Myeongjo → Batang → AppleMyungjo → serif`, 숫자 `IBM Plex Mono → DM Mono → ui-monospace → SFMono-Regular → Consolas` 고정폭. **외부 폰트·CDN 요청 0건**(페이지당 리소스 CSS 1 + JS 1 = 2건). 캡처한 헤드리스 리눅스에는 웹폰트가 없어 한글 글자가 시스템 Noto Sans CJK KR로 그려졌고(CDP `CSS.getPlatformFontsForNode`로 확인), 안드로이드·iOS·윈도우에서는 선언된 순서대로 기기 기본 글꼴이 쓰입니다 |
| 타이포 스케일 | 모바일 본문 15.5px / 행간 25.11px(1.62), h1 36.66px(홈)·33.54px(내부). 데스크톱 본문 16px / 25.92px, h1 71.68px (`clamp()`) |
| 여백·그리드 | 모바일 390px: 좌우 14px 거터 → 콘텐츠 362px, 선택기 margin 18px/22px · padding 14px/20px. 데스크톱 1280px: main 좌우 30px margin + 28px padding → 콘텐츠 1164px |
| 390px 세로 카드 배열 | 공유 장바구니 `#cart-slot` 상단 y=526px(선택기 y=2057px보다 위), 장바구니 표가 품목별 세로 카드로 바뀜, 홈·0원 영수증·장바구니·비교 4화면 모두 `scrollWidth 390 = innerWidth 390`(가로 넘침 0px) |
| 0원/유료 컬러 코딩 | 0원 무상수거 = 녹색(`verdict--free` `#1F6E4A` · `stamp--green` · `badge--free`), 스티커 유료 = 적갈(`verdict--paid` · `stamp--rust` `#9A3520` · `badge--sticker`), 5개 이상 조건부 = 호박색(`verdict--conditional` · `badge--conditional`). 0원 영수증에는 지자체 결제 안내 문단을 렌더하지 않음 |
| 터치 타깃 | 품목·규격·동네 선택 362×49px, 「영수증 뽑기」·「장바구니에 담기」 높이 50px(44px 이상), 상단 내비 텍스트 링크 33px |
| 접근성 | 본문 건너뛰기 링크, `aria-current`, `aria-live="polite"`(영수증·장바구니), 폼 라벨 연결, `:focus-visible` 3px 적갈 아웃라인, `font-variant-numeric: tabular-nums` |
| 콘솔·오류 | 모바일 4화면 + 데스크톱 홈: 콘솔 오류 0 · `pageerror` 0 · 실패 요청 0 (Playwright) |

---

## 9. 프로젝트 구조

```text
projects/beorilttae/
├── server.js                 # Node.js 무의존성 HTTP 서버 + SSR 라우터
├── package.json              # 의존성 없음. start/test/sync/verify/build:og 스크립트
├── .gitignore                # .env*, 키 파일, node_modules 등
├── .env.example
├── LICENSE                   # MIT
├── render.yaml               # Render 배포용 예시 (선택)
├── Dockerfile                # Fly/Render 등 컨테이너 배포용 (선택)
├── lib/
│   ├── data.js               # 데이터 모델·수수료 조회·평균 폴백·영수증·장바구니·인사이트
│   ├── pickup.js             # 1599-0903 자격 판별
│   ├── genrank.js            # 주간 캐시 로더·/runs 확인·자동 갱신
│   ├── components.js         # 선택기·영수증 카드·장바구니·배지 HTML
│   ├── pages.js              # 홈/품목/지역/카테고리/브랜드/비교/출처/상태/404 페이지
│   ├── seo.js                # 메타태그·OG·JSON-LD·robots·sitemap
│   └── util.js               # escape·금액·slug·쿼리 파서
├── data/
│   ├── items.json            # 24품목·41규격, GenRank 카테고리/질문 매핑, 1599-0903 규칙
│   ├── regions.json          # 10개 지자체 공식 출처·신고 링크·근거·확인일
│   ├── fees.json             # 10개 지자체 공식 수수료 374값 + 원문 표기
│   ├── pickup-rules.json     # E-순환거버넌스 1599-0903 수거기준
│   ├── genrank-cache/2026-12-20.json  # 주간 에디션 캐시(18 카테고리·상위 10·질문)
│   └── genrank-meta.json     # 마지막 확인 시각(키 없음)
├── public/
│   ├── styles.css            # 종이·영수증 미학 CSS (반응형)
│   ├── app.js                # 선택기 즉시 갱신·장바구니(localStorage)·공유 링크
│   ├── favicon.svg
│   └── og/*.png              # 1200×630 OG 이미지 224장
├── scripts/
│   ├── sync-genrank.js       # 수동 동기화
│   ├── verify-data.js        # 데이터 검증
│   ├── build-og.py           # OG 이미지 생성
│   ├── capture-screenshots.py# 390/1280 스크린샷 + 상호작용 검증
│   └── capture-live-evidence.py # 라이브 390/1280 실캡처 + 디자인 실측치 JSON
├── tests/                    # node:test 테스트 53개
├── docs/
│   ├── DATA-SOURCES.md       # 출처·기준일·수거기준 상세
│   └── screenshots/          # PNG 24장 + capture-report.json + design-evidence-2026-12-24.json
└── README.md
```

---

## 10. AI 코딩 도구 사용 명시 (공모전 규정 준수)

- 이 서비스는 **AI 코딩 도구(Claude)** 를 활용해 제작했습니다.
- GenRank.com API 연동·자동 갱신 구조, SSR 서버, 데이터 모델·테스트, 디자인·OG 이미지 생성에 AI 도구를 사용했으며, 공모전 출품·제출 책임은 출품자(참가번호 0549)에게 있습니다.
- 지자체 수수료·1599-0903 수거 기준은 공식 페이지를 직접 조회·확인해 공개 데이터만 사용했습니다.

## 11. 한계와 주의

- 지자체 수수료는 조례·고시 개정으로 달라질 수 있습니다. 신고·결제 전 각 지자체 공식 안내와 신고 화면 금액이 최종 기준입니다.
- 표에 없는 품목·규격의 '평균 폴백'은 참고값입니다. 실제로는 유사 품목으로 신고해야 합니다.
- 수수료에는 건물 밖 운반·상차·철거·사다리차·해체 비용이 포함되지 않습니다. 렌탈 제품은 렌탈사 회수가 우선입니다.
- GenRank 캐시는 18개 카테고리의 **상위 10개 브랜드**만 보관하므로 그 밖의 브랜드 페이지는 404입니다.

---

## 12. 공개 저장소 · Render 무료 배포

- **공개 저장소**: <https://github.com/chldud539-pixel/beorilttae> (`main` 브랜치)
- **배포**: Render **Web Service · Free 플랜** — Region `Singapore`, Runtime `Node` (NODE_VERSION=22), Build Command 비움(외부 패키지 0개), Start Command `node server.js`, Health Check Path `/healthz`. 저장소의 `render.yaml`로 Blueprint 배포도 가능합니다.
- **환경변수** (Render 대시보드에서 입력, `sync: false` 시크릿):
  - `GENRANK_API_KEY` — GenRank API 키. 서버에서만 읽고 HTML·저장소·로그에 출력하지 않습니다.
  - `SITE_URL` — 배포된 실제 주소(`https://<서비스명>.onrender.com`). 확정 후 갱신하면 canonical·og:image·sitemap·장바구니 공유 링크가 자동으로 그 주소를 씁니다.
- **배포 후 확인**: `/healthz`, `/`, `/compare`, `/robots.txt`, `/sitemap.xml`, `/status` — 응답 HTML에 API 키 문자열이 0건인지 확인.
- `SITE_URL` 확정 뒤 Google Search Console·Bing Webmaster에 `sitemap.xml`을 제출합니다.
- Render 외 컨테이너 배포용 `Dockerfile`도 저장소에 포함되어 있습니다(Fly.io 등).

---

*버릴 때 얼마? — GenRank.com 온라인 해커톤 2027 개발 트랙 출품작 · 참가번호 0549 · 공개이름 환영*
