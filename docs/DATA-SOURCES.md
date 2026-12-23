# 데이터 출처와 수집 기준 (2026-12-23 확인)

이 문서는 「버릴 때 얼마?」가 쓰는 모든 숫자의 출처와 기준일을 정리합니다. 코드에 반영된 값은 `data/fees.json`, `data/regions.json`, `data/pickup-rules.json`, `data/genrank-cache/2026-12-20.json`에 있습니다.

## 1. GenRank.com API (AI 추천 순위)

- API 기준 URL: `https://www.genrank.com/api/v2`
- 인증: 서버 환경변수 `GENRANK_API_KEY` → `Authorization: Bearer <key>` (키는 HTML·저장소·로그에 넣지 않음)
- 에디션: `week_start` **2026-12-20** (한국어 지수, 매주 일요일 새 에디션), 방법론 **v7.2**
- 에디션 상태: `GET /runs?language=ko` → `2026-12-20` national·ko **completed** (질문 2,938개 완료)
- 캐시: `data/genrank-cache/2026-12-20.json` (18개 카테고리의 상위 10개 브랜드 순위 + 질문 목록)
- 공개 원문 URL 패턴
  - 카테고리: `https://www.genrank.com/ko-kr/c/{category-key}`
  - 에디션: `https://www.genrank.com/ko-kr/w/{주차}/c/{category-key}` — 측정 주 `2026-12-20`은 사이트 주차 표기 `2026-52` (week_start 다음 날이 속한 ISO 주차)
  - 브랜드: `https://www.genrank.com/ko-kr/e/{brand-slug}`
  - 질문: `https://www.genrank.com/ko-kr/q/{question-slug}`

### 사용한 엔드포인트

| 엔드포인트 | 용도 |
|---|---|
| `GET /runs?language=ko&weeks=4` | 최신 완료 에디션 확인·상태 저장 |
| `GET /categories?language=ko&limit=1000` | 카테고리 이름·브랜드 수 |
| `GET /categories/{key}/rankings?language=ko&limit=10` | 카테고리 상위 10개 브랜드, 점수, 지난주 순위 |
| `GET /categories/{key}/questions?language=ko` | 활성 질문 목록, 질문 원문 링크 |

### 조회한 18개 카테고리 (2026-12-20 기준 1위)

| 카테고리 key | 이름 | 1위 브랜드 | 점수 |
|---|---|---|---|
| products-home-appliances-major | 대형 가전 | LG전자 | 112.6 |
| products-home-air | 공기청정기 및 냉난방 가전 | LG전자 | 143.8 |
| products-home-appliances-small | 소형 주방가전 | 미닉스 더 플렌더 PRO | 71.8 |
| products-home-vacuums | 청소기 및 로봇청소기 | 로보락 S10 MaxV Ultra | 66.9 |
| products-home-furniture | 가구 | 한샘 | 245.9 |
| products-home-mattresses | 매트리스 | 템퍼 | 144.4 |
| products-baby-strollers | 유모차 및 카시트 | 조이 아이스핀 360 | 85.0 |
| products-baby-nursery | 유아 가구 및 아기침대 | 도노도노 | 104.8 |
| products-health-massage | 마사지 및 리커버리 기기 | 바디프랜드 | 92.9 |
| products-sports-fitness | 홈트레이닝 및 피트니스 기구 | 이고진 | 106.8 |
| products-sports-cycling | 자전거 및 사이클링 장비 | Giant | 91.9 |
| products-music | 악기 | Yamaha (악기) | 280.8 |
| products-home-water-purifiers | 정수기 | 코웨이 | 108.2 |
| products-home-bidets | 비데 | 블루밍 안심세척 방수비데 | 85.5 |
| products-home-bedding | 침구 및 타월 | 알레르망 | 188.4 |
| products-home-lighting | 조명 | 필립스 휴 | 76.7 |
| products-home-storage | 수납 및 정리용품 | 이케아 | 129.0 |
| products-electronics-tvs | TV 및 디스플레이 | Samsung S95H OLED | 56.7 |

## 2. 지자체 대형폐기물 수수료 (10곳, 2026-12-23 확인)

| 지자체 | 공식 출처 | 근거 | 확인일 |
|---|---|---|---|
| 충남 천안시 | https://www.cheonan.go.kr/kor/sub01_03_06.do (천안시청 「대형폐기물 처리신청」) · 신고: https://cheonan.storyweb.co.kr/ | 천안시 폐기물 관리에 관한 조례 [별표 6] (2024-07-01 시행) | 2026-12-23 |
| 서울 강남구 | https://clean.gangnam.go.kr/use/biwa/USEBIWA01000000.do (강남구 자원순환 종합포털) | 강남구 폐기물 관리조례 제8조 제1항 제1호 별표1 | 2026-12-23 |
| 서울 마포구 | https://smartclean.mapo.go.kr/online/bulky/item (스마트클린 마포 「수수료 안내」, 페이지 내장 목록 314건) | 서울특별시 마포구 폐기물관리 조례 [별표 1] (2025-12-26 시행) | 2026-12-23 |
| 서울 송파구 | https://www.songpa.go.kr/www/exhaustPrdlstList.do?exhaustPrdlstSe=EXHPRL_C&key=2118&rep=1 (송파구청 「품목별수거기준 및 비용」) | 송파구 폐기물 관리 조례 시행규칙 별표 6 | 2026-12-23 |
| 경기 수원시 | https://www.rrfsuwon.co.kr/mobile/?p=17 (수원시 자원회수시설 「대형폐기물배출안내」) · 신고: https://waste.suwon.go.kr | 수원시 폐기물 관리에 관한 조례 [별표 1] (2022-11-10 시행) | 2026-12-23 |
| 부산 해운대구 | https://www.haeundae.go.kr/board/list.do?boardId=BBS_0000323&menuCd=DOM_000000102014007003 (해운대구청 「대형폐기물 배출 신청」) + 공공데이터포털 표준데이터(15114146, 데이터기준일 2026-08-21) | 부산광역시 해운대구 폐기물 관리 및 수수료 등에 관한 조례 [별표 3] (2026-07-01 시행) | 2026-12-23 |
| 대구 수성구 | https://www.suseong.kr/index.do?menu_id=00000370 (수성구청 「대형폐기물 폐가전 배출(결제)」) + 공공데이터포털 표준데이터(15114146, 데이터기준일 2026-08-24) | 대구광역시 수성구 폐기물관리에 관한 조례 [별표 1] (2025-11-10 시행) | 2026-12-23 |
| 인천 연수구 | https://www.yeonsu.go.kr/discharge/kor/sub/charge.asp (연수구청 「올바른 생활폐기물 배출방법 안내」) · 신고: https://www.yeonsu.go.kr/main/part/clean/large.asp | 인천광역시 연수구 폐기물 관리 조례 [별표 1] (2024-12-23 시행) | 2026-12-23 |
| 대전 유성구 | https://www.yuseong.go.kr/clean/html/sub02/02.html (유성구 「대형폐기물 처리비용」) · 신고: https://www.yuseong.go.kr/clean/ | 유성구 폐기물 관리 조례 별표 | 2026-12-23 |
| 전남광주 서구 | https://www.seogu.gwangju.kr/menu.es?mid=a10308010200 (서구 「대형폐기물 신고 — 수수료 부과기준」) | 전남광주통합특별시 서구 폐기물 관리 조례 [별표 1의2] (2026-07-01 시행) | 2026-12-23 |

### 수수료 데이터 처리 규칙

- 공식 표의 품목·규격·금액을 그대로 `data/fees.json`에 옮기고, 원문 표기(`label`)와 비고(`note`)를 함께 저장했습니다.
- 지자체마다 규격 경계가 달라 대표 규격으로 매핑했습니다. 예: 냉장고는 `300L 미만 / 300~500L / 500L 이상`을 기본으로 하되, 유성구는 400L·600L 기준이라 가장 가까운 구간 값과 원문 표기를 함께 적었습니다.
- 일부 품목은 해당 지자체 표에 없습니다. 이때 10개 지자체 중 같은 품목·규격을 공시한 곳의 **평균을 100원 단위로 반올림한 '평균 폴백'**으로 계산하고 화면에 `평균 폴백`·`*`를 표시합니다. (전체 410칸 중 374칸 91.2%가 공식 공시값, 36칸이 평균 폴백)
- 공식 표의 '유사품목 준용' 안내를 적용한 칸(예: 수원시 러닝머신 ← 오락기 대형 유사품목)은 `note`에 그 사실을 적었습니다.
- 지자체 표에 표기된 무상수거(0원) 품목(강남·송파·마포의 소형 폐가전 등)은 0원으로 기록했습니다.

## 3. 폐가전 무상방문수거 1599-0903 (E-순환거버넌스, 2026-12-23 확인)

- 출처: https://www.15990903.or.kr/portal/cnts/selectContents.do?cntnts_id=A1000005 (「폐가전 무상 방문수거 — 수거품목 및 수거기준」)
- 예약: https://www.15990903.or.kr/portal/reserve/insertFormReserveStep01.do
- 전화: 1599-0903 (평일 08:00~18:00, 점심 12:00~13:00, 주말·공휴일 휴무), 무상

### 단일수거 가능 품목 (1개부터 무상)

- 냉장고(가정용·업소용·냉동고·김치냉장고·쇼케이스 등)
- 세탁기(일반·드럼·탈수기 등)
- 에어컨(실내기·실외기·일체형 등)
- TV(CRT·LCD·LED·프로젝션)
- 태양광 패널(태양광패널·인버터 등, 콜센터 접수)
- 일반 전자제품: 전기오븐, 자동판매기, 러닝머신, 식기건조기, 식기세척기, 복사기, 전기정수기, 냉온수기, 공기청정기, 전자레인지, 제습기

### 세트 품목

- 오디오 세트(전축), 데스크탑 PC 세트(본체+모니터)

### 다량 배출 품목 (수량 기준 5개 이상 동시 배출 시 무상)

가습기, 비디오플레이어, 스캐너, 연수기, 음식물처리기, 전기밥솥, 전기온수기, 전기히터, 청소기, 튀김기, 감시카메라(CCTV), 빔프로젝터, 식품건조기, 영상게임기, 전기재봉틀, 전기비데, 전기주전자, 제빵기, 커피메이커, 헤어드라이어, 믹서기(주서기), 선풍기, 약탕기, 유무선공유기, 전기다리미, 전기안마기(안마의자 제외), 전기후라이팬, 족욕기, 토스트기, 모니터, 노트북, 내비게이션, 팩시밀리, 휴대폰, 오디오 본체, 오디오 스피커, 오디오 포터블, 프린터

### 수거 불가 품목

- 가전제품: 원형 훼손 제품(냉장고 냉각기·세탁기 모터 훼손, 온전한 형태가 아닌 분해 제품 등), 맞춤 제작된 대형 제품(빌트인, 냉장·냉동창고 등), 전기안마기 중 안마의자, 소형 가전제품 5개 미만 요청
- 가전제품 외: 폐가구(장롱·책상·의자 등 / 소파·매트리스·유모차·아기침대 포함), 러닝머신을 제외한 운동기구, 악기류(피아노·전자피아노 등), 의료기기(안마기·찜질기 등), 기타 전기를 사용하지 않는 제품류(가스레인지 등)

### 주요 유의사항

- 에어컨, 벽걸이 TV, 빔프로젝터, 유무선공유기, 감시카메라 등 설치(고정)된 제품은 기본 철거가 되어 있어야 수거합니다.
- 사다리차·크레인 없이 인력으로 옮길 수 있어야 합니다. (분해가 필요한 경우, 위험한 곳에 설치된 에어컨 실외기 등은 수거 불가)
- 프린터·복사기·팩시밀리는 잉크·토너가 새지 않게 고정·밀봉 후 배출합니다.
- 제품 안의 음식물·쓰레기·박스·스티로폼은 빼고 배출합니다.
- 집 안 수거 시 고객 동행이 필요하며, 빈집 수거는 되지 않습니다. 수거된 폐가전은 반환이 불가능합니다.

## 4. 확인·갱신 방법

- 지자체 수수료: `npm run verify:data`로 커버리지·누락·스키마를 검사합니다.
- GenRank: 서버 시작 시(키가 있으면) `/runs?language=ko`로 새 완료 주를 확인하고, 새 주가 있으면 `data/genrank-cache/{week}.json`을 자동 생성합니다. 실패하면 기존 캐시를 유지하고 `/status`·푸터에 `새 에디션 확인 실패 — 마지막 정상 캐시` 문구를 표시합니다.
- 수동 동기화: `GENRANK_API_KEY=... npm run sync` (또는 `node scripts/sync-genrank.js --force`)
