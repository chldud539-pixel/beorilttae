'use strict';

const { esc, hashString } = require('./util');

function siteUrl() {
  return (process.env.SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
}
function absUrl(pathname) {
  if (/^https?:\/\//.test(pathname)) return pathname;
  return siteUrl() + (pathname.startsWith('/') ? pathname : '/' + pathname);
}

function ogImageFor(type, id) {
  if (type === 'home') return '/public/og/home.png';
  if (type === 'item') return '/public/og/item-' + id + '.png';
  if (type === 'region') return '/public/og/region-' + id + '.png';
  if (type === 'category') return '/public/og/category-' + id + '.png';
  if (type === 'question') return '/public/og/category-' + id + '.png';
  if (type === 'brand') return '/public/og/brand-' + hashString(id) + '.png';
  if (type === 'compare') return '/public/og/compare.png';
  if (type === 'about') return '/public/og/about.png';
  if (type === 'items') return '/public/og/items.png';
  if (type === 'regions') return '/public/og/regions.png';
  if (type === 'status') return '/public/og/home.png';
  return '/public/og/home.png';
}

function layout(model, page) {
  const title = page.title;
  const description = page.description;
  const canonical = absUrl(page.canonicalPath || page.path || '/');
  const ogImage = absUrl(page.ogImage || ogImageFor('home'));
  const jsonLd = page.jsonLd ? JSON.stringify(page.jsonLd) : null;
  const week = model.week || '에디션 미확인';
  const grState = model.genrank && model.genrank.state ? model.genrank.state : {};
  const stale = !!(model.genrank && model.genrank.error) || !!grState.lastCheckError;
  const refreshNote = grState.lastCheckError
    ? `<span class="status-warn">새 에디션 확인 실패 — 마지막 정상 캐시(${esc(week)})를 표시 중입니다.</span>`
    : (model.genrank && model.genrank.error
      ? `<span class="status-warn">GenRank 캐시를 읽지 못했습니다.</span>`
      : `<span class="status-ok">GenRank ${esc(week)} 에디션 · ${esc((model.cache && model.cache.categories && Object.values(model.cache.categories)[0] && Object.values(model.cache.categories)[0].rankings && Object.values(model.cache.categories)[0].rankings.methodology_version) || 'v7.2')}</span>`);
  const nav = page.nav || '';
  const canonicalPath = page.path || '/';

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(canonical)}">
  <meta name="theme-color" content="#F4F1EA">
  <meta property="og:type" content="${esc(page.ogType || 'website')}">
  <meta property="og:site_name" content="버릴 때 얼마?">
  <meta property="og:locale" content="ko_KR">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:image" content="${esc(ogImage)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(title)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(ogImage)}">
  <link rel="icon" href="/public/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/public/styles.css?v=4">
  ${jsonLd ? `<script type="application/ld+json">${jsonLd.replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="${esc(page.bodyClass || '')}">
  <a class="skip-link" href="#main">본문으로 건너뛰기</a>
  <header class="masthead">
    <div class="masthead-inner">
      <a class="brand-mark" href="/" aria-label="버릴 때 얼마? 홈">
        <span class="brand-sticker" aria-hidden="true">버릴 때</span>
        <span class="brand-word">얼마<em>?</em></span>
      </a>
      <p class="masthead-tag">AI가 1위로 추천한 그 물건, 버릴 때 우리 동네 스티커는 얼마고 1599-0903은 될까.</p>
      <nav class="top-nav" aria-label="주요 메뉴">
        <a href="/items"${nav === 'items' ? ' aria-current="page"' : ''}>품목 24</a>
        <a href="/regions"${nav === 'regions' ? ' aria-current="page"' : ''}>지역 10</a>
        <a href="/compare"${nav === 'compare' ? ' aria-current="page"' : ''}>비교 데이터</a>
        <a href="/about"${nav === 'about' ? ' aria-current="page"' : ''}>출처·방법</a>
      </nav>
      <div class="issue-line">
        <span>제2026-52호</span><span class="dot">·</span><span>${esc(week)} 측정</span><span class="dot">·</span><span>수수료 2026-12-23 확인</span>
      </div>
    </div>
  </header>
  <main id="main" class="page ${esc(page.mainClass || '')}">
    ${page.body}
  </main>
  <footer class="site-footer">
    <div class="footer-grid">
      <div class="footer-brand">
        <p class="footer-word">버릴 때 얼마<span>?</span></p>
        <p>결제 전 AI 추천만 보고 고른 가구·가전, 버릴 때 다가오는 스티커 비용과 무상수거 자격을 먼저 계산합니다.</p>
        <p class="footer-status">${refreshNote}</p>
      </div>
      <div class="footer-col">
        <h2>버릴 품목</h2>
        <ul>
          <li><a href="/item/sofa">패브릭 소파</a></li>
          <li><a href="/item/mattress">매트리스</a></li>
          <li><a href="/item/refrigerator">냉장고</a></li>
          <li><a href="/item/massagechair">안마의자</a></li>
          <li><a href="/items">전체 24품목 →</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h2>동네별 수수료</h2>
        <ul>
          <li><a href="/region/cheonan">충남 천안시</a></li>
          <li><a href="/region/gangnam">서울 강남구</a></li>
          <li><a href="/region/mapo">서울 마포구</a></li>
          <li><a href="/region/haeundae">부산 해운대구</a></li>
          <li><a href="/regions">10개 지자체 전체 →</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h2>데이터</h2>
        <ul>
          <li><a href="/compare">지자체 간 차이·발견</a></li>
          <li><a href="/about">출처·수집 기준일</a></li>
          <li><a href="/status">데이터 상태</a></li>
          <li><a href="https://www.genrank.com/ko-kr" rel="noopener" target="_blank">GenRank.com ↗</a></li>
          <li><a href="https://www.15990903.or.kr/portal/cnts/selectContents.do?cntnts_id=A1000005" rel="noopener" target="_blank">1599-0903 수거기준 ↗</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-fine">
      <p>출처 — AI 추천 순위: <strong>GenRank.com</strong> ${esc(week)} 한국어 에디션(방법론 v7.2). 지자체 수수료: 10개 지자체 공식 공개표(2026-12-23 확인). 폐가전 무상방문수거: E-순환거버넌스 1599-0903(2026-12-23 확인). 지자체 표 기준일은 각 지역 페이지에 적었습니다.</p>
      <p>이 사이트의 금액은 공개 자료로 계산한 참고값입니다. 실제 청구는 신고 화면·현장 확인 금액이 기준이며, 표에 없는 품목은 유사 품목으로 처리될 수 있습니다. 개인정보를 수집하지 않으며 장바구니는 브라우저에만 저장됩니다.</p>
      <p class="footer-copy">버릴 때 얼마? — GenRank.com 온라인 해커톤 2027 개발 트랙 출품작 (참가번호 0549)</p>
    </div>
  </footer>
  <script id="beorilttae-data" type="application/json">${JSON.stringify({
    items: model.items.map((i) => ({ slug: i.slug, name: i.name, variants: i.variants })),
    regions: model.regions.map((r) => ({ slug: r.slug, name: r.name })),
    week: model.week,
  }).replace(/</g, '\\u003c')}</script>
  <script src="/public/app.js?v=4" defer></script>
</body>
</html>`;
}

function robotsTxt() {
  return `User-agent: *\nAllow: /\nDisallow: /status\n\nSitemap: ${siteUrl()}/sitemap.xml\n`;
}

function sitemapXml(model) {
  const urls = [];
  const add = (p, priority, changefreq) => urls.push({ loc: absUrl(p), lastmod: '2026-12-24', changefreq: changefreq || 'weekly', priority: priority || '0.7' });
  add('/', '1.0', 'daily');
  add('/items', '0.8');
  add('/regions', '0.8');
  add('/compare', '0.8');
  add('/about', '0.4');
  for (const it of model.items) add('/item/' + it.slug, '0.9');
  for (const r of model.regions) add('/region/' + r.slug, '0.8');
  for (const key of model.categoryKeys) add('/category/' + key, '0.7');
  for (const [slug] of model.brandIndex) add('/brand/' + encodeURIComponent(slug), '0.5');
  for (const q of (model.questionIndex ? model.questionIndex.values() : [])) add('/question/' + encodeURIComponent(q.slug), '0.6');
  const body = urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${u.lastmod}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

module.exports = { layout, robotsTxt, sitemapXml, ogImageFor, absUrl, siteUrl };
