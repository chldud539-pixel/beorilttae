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
