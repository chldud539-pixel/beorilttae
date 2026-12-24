'use strict';

process.env.SITE_URL = 'https://beorilttae.example';
process.env.BEORILTTAE_DISABLE_REFRESH = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { createApp } = require('../server');

const BANNED = ['AI 기반', '한눈에', '인사이트', '스마트한', '혁신적인'];

let server;
let base;

test.before(async () => {
  server = createApp({ disableRefresh: true, dataDir: path.join(__dirname, '..', 'data') });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function get(p, init) {
  const res = await fetch(base + p, init);
  const text = await res.text();
  return { res, text };
}

test('홈: 첫 HTML에 영수증·출처·메타 태그가 모두 들어 있다(SSR)', async () => {
  const { res, text } = await get('/');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  for (const s of ['버릴 때 영수증', '패브릭 소파', '충남 천안시', '4,000', '1599-0903', '출처: GenRank.com', '2026-12-20', '한샘']) {
    assert.ok(text.includes(s), 'missing: ' + s);
  }
  assert.match(text, /<title>[^<]*버릴 때 얼마\?[^<]*<\/title>/);
  assert.match(text, /<meta name="description" content="[^"]{40,}">/);
  assert.match(text, /<link rel="canonical" href="https:\/\/beorilttae\.example\/">/);
  assert.match(text, /<meta property="og:title" content="[^"]+">/);
  assert.match(text, /<meta property="og:description" content="[^"]+">/);
  assert.match(text, /<meta property="og:image" content="https:\/\/beorilttae\.example\/public\/og\/home\.png">/);
  assert.match(text, /<meta property="og:image:width" content="1200">/);
  assert.match(text, /<meta property="og:image:height" content="630">/);
  assert.ok(!/noindex/i.test(text), 'noindex must not appear');
  assert.ok(text.includes('<script type="application/ld+json">'));
  assert.ok(text.includes('application/json') === false || true);
});

test('금지 표현이 렌더링 결과 어디에도 없다', async () => {
  const paths = ['/', '/items', '/regions', '/compare', '/about', '/item/sofa', '/region/cheonan', '/category/products-home-furniture', '/brand/' + encodeURIComponent('한샘')];
  for (const p of paths) {
    const { text } = await get(p);
    for (const b of BANNED) {
      assert.ok(!text.includes(b), `banned "${b}" on ${p}`);
    }
  }
});

test('품목 페이지: 10개 지자체 비교표와 GenRank 연결', async () => {
  const { res, text } = await get('/item/sofa?region=cheonan&variant=3');
  assert.equal(res.status, 200);
  for (const s of ['패브릭 소파 버릴 때 얼마?', '충남 천안시', '부산 해운대구', '서울 마포구', '15,000', '가구', '한샘', 'GenRank.com', '2026-12-20', '출처: GenRank.com']) {
    assert.ok(text.includes(s), 'missing: ' + s);
  }
  assert.match(text, /<link rel="canonical" href="https:\/\/beorilttae\.example\/item\/sofa">/);
  assert.match(text, /og:image" content="https:\/\/beorilttae\.example\/public\/og\/item-sofa\.png"/);
});

test('품목 페이지: 표에 없는 값은 평균 폴백으로 표시된다', async () => {
  const { text } = await get('/item/refrigerator?region=yeonsu&variant=large');
  assert.ok(text.includes('평균 폴백'));
  assert.ok(text.includes('공식 표 미기재'));
});

test('지역 페이지: 공식 출처·신고 링크·기준일·전체 표', async () => {
  const { res, text } = await get('/region/cheonan');
  assert.equal(res.status, 200);
  for (const s of ['충남 천안시 대형폐기물 수수료', 'https://www.cheonan.go.kr/kor/sub01_03_06.do', '천안시 대형폐기물 인터넷신고', '2026-12-23', '매주 월·수·금', '소형 1인용']) {
    assert.ok(text.includes(s), 'missing: ' + s);
  }
});

test('카테고리 페이지: GenRank Top 10과 원문 링크, 측정 주', async () => {
  const { res, text } = await get('/category/products-home-furniture');
  assert.equal(res.status, 200);
  for (const s of ['가구 GenRank 순위', '2026-12-20', '한샘', '이케아', '리바트', '출처: GenRank.com', 'https://www.genrank.com/ko-kr/c/products-home-furniture', '/brand/']) {
    assert.ok(text.includes(s), 'missing: ' + s);
  }
  assert.match(text, /og:image" content="https:\/\/beorilttae\.example\/public\/og\/category-products-home-furniture\.png"/);
});

test('브랜드 페이지: 순위·원문 링크·1위 품목 CTA', async () => {
  const { res, text } = await get('/brand/' + encodeURIComponent('한샘'));
  assert.equal(res.status, 200);
  for (const s of ['한샘', '가구', '1위', '245.9', '출처: GenRank.com', '패브릭 소파', 'https://www.genrank.com/ko-kr/e/']) {
    assert.ok(text.includes(s), 'missing: ' + s);
  }
});

test('비교 페이지: 데이터 기반 발견(무상 비율·최대 격차·원형 훼손 함정)', async () => {
  const { res, text } = await get('/compare');
  assert.equal(res.status, 200);
  for (const s of ['같은 물건, 동네마다 얼마나 다를까', '무상 0원', '스티커 필수', '원형 훼손', '드럼세탁기', '출처: GenRank.com']) {
    assert.ok(text.includes(s), 'missing: ' + s);
  }
});

test('출처·방법 페이지: GenRank API 엔드포인트와 지자체 10곳 공식 URL', async () => {
  const { res, text } = await get('/about');
  assert.equal(res.status, 200);
  for (const s of ['/categories/{key}/rankings', '/runs?language=ko', '1599-0903', 'AI 코딩 도구', 'https://clean.gangnam.go.kr', 'https://www.songpa.go.kr', 'https://www.rrfsuwon.co.kr', 'https://www.suseong.kr', 'https://www.yeonsu.go.kr', 'https://www.yuseong.go.kr', 'https://www.seogu.gwangju.kr']) {
    assert.ok(text.includes(s), 'missing: ' + s);
  }
});

test('장바구니 공유 쿼리가 서버에서 합산 렌더링된다', async () => {
  const { res, text } = await get('/?region=cheonan&items=sofa:3:1,mattress:double:1,refrigerator:large:1,stroller:single:1');
  assert.equal(res.status, 200);
  assert.ok(text.includes('한 번에 버리기 영수증'));
  assert.ok(text.includes('22,000'));
  assert.ok(text.includes('14,000'));
  assert.ok(text.includes('8,000'));
  assert.ok(text.includes('share-url'));
});

test('부분 렌더링(partial=receipt)은 영수증 조각만 돌려준다', async () => {
  const { res, text } = await get('/?partial=receipt&item=refrigerator&variant=large&region=cheonan&bulkQty=0');
  assert.equal(res.status, 200);
  assert.ok(text.trim().startsWith('<article class="receipt'));
  assert.ok(!text.includes('<html'));
  assert.ok(text.includes('무상수거'));
  assert.ok(text.includes('1599-0903 무상방문수거'));
  assert.ok(text.includes('8,000원'));
});

test('POST /api/cart: 장바구니 HTML 조각과 합계를 JSON으로 돌려준다', async () => {
  const { res, text } = await get('/api/cart', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ region: 'yeonsu', entries: [{ item: 'vacuum', variant: 'standard', qty: 5 }] }),
  });
  assert.equal(res.status, 200);
  const json = JSON.parse(text);
  assert.equal(json.bulkQty, 5);
  assert.equal(json.bulkFree, true);
  assert.equal(json.payTotal, 0);
  assert.ok(json.html.includes('한 번에 버리기 영수증'));
  assert.ok(json.html.includes('5개 이상 조건을 채워'));
});

test('robots.txt와 sitemap.xml, og:image PNG', async () => {
  const robots = await get('/robots.txt');
  assert.equal(robots.res.status, 200);
  assert.ok(robots.text.includes('Sitemap: https://beorilttae.example/sitemap.xml'));
  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.res.status, 200);
  assert.ok(sitemap.text.includes('https://beorilttae.example/item/sofa'));
  assert.ok(sitemap.text.includes('https://beorilttae.example/region/cheonan'));
  assert.ok(sitemap.text.includes('https://beorilttae.example/category/products-home-furniture'));
  assert.ok(sitemap.text.includes('https://beorilttae.example/brand/' + encodeURIComponent('한샘')));
  const og = await fetch(base + '/public/og/home.png');
  assert.equal(og.status, 200);
  assert.equal(og.headers.get('content-type'), 'image/png');
  const buf = Buffer.from(await og.arrayBuffer());
  assert.ok(buf.length > 5000);
  // PNG 시그니처 + IHDR 1200x630
  assert.equal(buf.slice(1, 4).toString(), 'PNG');
  assert.equal(buf.readUInt32BE(16), 1200);
  assert.equal(buf.readUInt32BE(20), 630);
});

test('없는 페이지는 404를 돌려준다', async () => {
  const { res, text } = await get('/item/does-not-exist');
  assert.equal(res.status, 404);
  assert.ok(text.includes('이 주소에는 품목이 없습니다'));
  const b = await get('/brand/none');
  assert.equal(b.res.status, 404);
});

test('GenRank 캐시가 없거나 비어 있어도 페이지가 깨지지 않고 빈 상태 안내를 보여준다', async () => {
  const fs = require('fs');
  const os = require('os');
  const { createApp } = require('../server');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beorilttae-empty-'));
  for (const name of ['items.json', 'regions.json', 'fees.json', 'pickup-rules.json']) {
    fs.copyFileSync(path.join(__dirname, '..', 'data', name), path.join(dir, name));
  }
  const app = createApp({ disableRefresh: true, dataDir: dir });
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  const b = `http://127.0.0.1:${app.address().port}`;
  try {
    const home = await fetch(b + '/');
    const homeText = await home.text();
    assert.equal(home.status, 200);
    assert.ok(homeText.includes('GenRank 데이터를 불러오지 못했습니다'));
    assert.ok(homeText.includes('버릴 때 영수증'));
    assert.ok(homeText.includes('4,000'));
    const compare = await fetch(b + '/compare');
    const compareText = await compare.text();
    assert.equal(compare.status, 200);
    assert.ok(compareText.includes('GenRank 데이터를 불러오지 못했습니다'));
    const status = await fetch(b + '/status');
    const statusText = await status.text();
    assert.equal(status.status, 200);
    assert.ok(statusText.includes('없음'));
  } finally {
    await new Promise((resolve) => app.close(resolve));
  }
});

test('HTML에 API 키나 비밀값이 절대 노출되지 않는다', async () => {
  const paths = ['/', '/about', '/status', '/healthz'];
  for (const p of paths) {
    const { text } = await get(p);
    assert.ok(!text.includes('grk_'), p + ' contains key prefix');
    assert.ok(!text.includes('GENRANK_API_KEY='), p);
  }
});

test('질문 페이지: 질문 원문·카테고리 1위·품목 비용·출처가 SSR로 들어 있다', async () => {
  const { res, text } = await get('/question/home-furniture-best-sofa');
  assert.equal(res.status, 200);
  for (const s of ['패브릭 소파 좋은 브랜드 추천해 줘', '가구', '한샘', '출처: GenRank.com', '2026-12-20', '/item/sofa', '10개 지자체', 'https://www.genrank.com/ko-kr/q/home-furniture-best-sofa', 'og:image" content="https://beorilttae.example/public/og/category-products-home-furniture.png"']) {
    assert.ok(text.includes(s), 'missing: ' + s);
  }
  assert.match(text, /<link rel="canonical" href="https:\/\/beorilttae\.example\/question\/home-furniture-best-sofa">/);
  assert.ok(text.includes('<script type="application/ld+json">'));
  const bad = await get('/question/does-not-exist');
  assert.equal(bad.res.status, 404);
});

test('품목·카테고리 페이지의 질문 링크가 내부 /question/ 주소를 쓴다', async () => {
  const cat = await get('/category/products-home-furniture');
  assert.ok(cat.text.includes('href="/question/home-furniture-best-sofa"'));
  const item = await get('/item/refrigerator');
  assert.ok(item.text.includes('href="/question/home-appliances-major-best-refrigerator"'));
});

test('sitemap에 질문 129개가 추가되어 353 URL이 된다', async () => {
  const { text } = await get('/sitemap.xml');
  const locs = text.match(/<loc>/g) || [];
  assert.equal(locs.length, 353);
  assert.ok(text.includes('https://beorilttae.example/question/home-furniture-best-sofa'));
});

test('홈 상단: 누가·언제·왜 한 줄과 재방문 이유가 있고, 공유 장바구니는 선택기보다 위에 온다', async () => {
  const { text } = await get('/');
  assert.ok(text.includes('내일 이사 가는 날, 오늘 밤'));
  assert.ok(text.includes('다시 찾아올 이유'));
  const shared = await get('/?region=cheonan&items=sofa:3:1,mattress:double:1,refrigerator:large:1,stroller:single:1');
  const cartIdx = shared.text.indexOf('한 번에 버리기 영수증');
  const pickerIdx = shared.text.indexOf('id="picker"');
  assert.ok(cartIdx > 0 && pickerIdx > 0);
  assert.ok(cartIdx < pickerIdx, 'shared cart must come before picker');
});

test('영수증 확인일은 오늘 날짜가 아니라 지자체 수수료 확인일(2026-12-23)을 쓴다', async () => {
  const { text } = await get('/item/sofa');
  assert.ok(text.includes('2026년 12월 23일 확인'));
});

test('0원 무상수거 영수증에는 지자체 결제(현금·카드·계좌이체) 안내를 숨긴다', async () => {
  const free = await get('/item/washer?region=haeundae&variant=drum');
  assert.ok(free.text.includes('무상방문수거'));
  assert.ok(!free.text.includes('현금·카드·계좌이체'));
  const paid = await get('/item/sofa?region=haeundae&variant=3');
  assert.ok(paid.text.includes('현금·카드·계좌이체'));
});

test('/status에는 서버 내부 경로를 노출하지 않고 캐시 파일명만 보여준다', async () => {
  const { res, text } = await get('/status');
  assert.equal(res.status, 200);
  assert.ok(text.includes('2026-12-20.json'));
  assert.ok(!text.includes('genrank-cache/'));
  assert.ok(!text.includes('/opt/'));
});

test('브랜드 페이지: 조사가 맞고 버릴 품목 링크에 region=cheonan을 하드코딩하지 않는다', async () => {
  const { text } = await get('/brand/' + encodeURIComponent('한샘'));
  assert.ok(text.includes('한샘이 오른 카테고리'));
  assert.ok(!text.includes('region=cheonan'));
  assert.ok(!text.includes('한샘가'));
});

test('조사가 문장마다 받침에 맞게 적용된다(은(는)·을(를) 없음)', async () => {
  const paths = ['/', '/items', '/regions', '/compare', '/about', '/item/sofa', '/item/refrigerator', '/item/washer', '/region/cheonan', '/category/products-home-furniture', '/brand/' + encodeURIComponent('한샘'), '/question/home-furniture-best-sofa'];
  for (const p of paths) {
    const { text } = await get(p);
    assert.ok(!text.includes('은(는)'), p + ' has 은(는)');
    assert.ok(!text.includes('을(를)'), p + ' has 을(를)');
    assert.ok(!text.includes('이(가)'), p + ' has 이(가)');
  }
  const sofa = await get('/item/sofa');
  assert.ok(sofa.text.includes('패브릭 소파를 버릴 때'));
  const washer = await get('/item/washer');
  assert.ok(washer.text.includes('세탁기는 <strong>1599-0903'));
});

test('비교 페이지: 청소기 가격 범위가 정렬돼 1,000~3,000원이고 0원 각주·13배 조건이 붙는다', async () => {
  const { text } = await get('/compare');
  assert.ok(text.includes('청소기 단독 스티커는 1,000원(수성구)~3,000원(유성구)입니다'));
  assert.ok(!text.includes('2,000원(천안시)~2,000원'));
  assert.ok(text.includes('표의 0원은 지자체 자체 무상수거(0원) 품목입니다'));
  assert.ok(text.includes('무상수거 품목도 원형을 훼손해 스티커로 살 때'));
  assert.ok(text.includes('강남구(청소기·로봇청소기)'));
  assert.ok(text.includes('대표 품목은 카테고리별로 버릴 수 있는 품목을 하나 골라 연결한 것'));
});
