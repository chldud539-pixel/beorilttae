'use strict';

const { esc, won, num, pct, brandPath, formatDateKo, editionWeek, josa } = require('./util');
const data = require('./data');
const comp = require('./components');
const { ogImageFor } = require('./seo');

function breadcrumb(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: it.name,
      item: it.url,
    })),
  };
}

function genrankWeek(model) {
  return model.week || '측정 주 미확인';
}

function methodologyOf(model) {
  if (!model.cache || !model.cache.categories) return '7.2';
  for (const k of Object.keys(model.cache.categories)) {
    const c = model.cache.categories[k];
    if (c && c.rankings && c.rankings.methodology_version) return c.rankings.methodology_version;
  }
  return '7.2';
}

// ------------------------- HOME -------------------------

function homePage(model, query, ctx) {
  const item = model.itemsBySlug.get(query.item) || model.itemsBySlug.get('sofa') || model.items[0];
  const defaultVariant = item.slug === 'sofa' ? '3' : item.variants[0].key;
  const variant = item.variants.find((v) => v.key === query.variant) || item.variants.find((v) => v.key === defaultVariant) || item.variants[0];
  const region = model.regionsBySlug.get(query.region) || model.regions[0];
  const entries = query.items ? require('./util').parseCartParam(query.items, model) : [];
  const bulkQtyParam = entries.filter((e) => (model.itemsBySlug.get(e.item) || {}).pickup && model.itemsBySlug.get(e.item).pickup.rule === 'bulk5').reduce((a, e) => a + e.qty, 0);
  const bulkQty = bulkQtyParam || Math.max(0, parseInt(query.bulkQty || '0', 10) || 0);
  const bulkNeed = Math.max(0, 5 - bulkQty);

  const r = data.receipt(model, { regionSlug: region.slug, itemSlug: item.slug, variantKey: variant.key });
  const ins = data.insights(model);
  const pickupReserveUrl = model.pickupRules.meta.reserveUrl;

  if (query.partial === 'receipt') {
    return { partial: comp.receiptCard(r, { bulkQty, bulkNeed, pickupReserveUrl }) };
  }
  const c = data.cart(model, region.slug, entries);
  const cartHtml = entries.length
    ? comp.cartView(c, { baseUrl: ctx.baseUrl })
    : comp.cartView(data.cart(model, region.slug, []), { baseUrl: ctx.baseUrl });

  const top3 = ins.topSpreads.slice(0, 3);
  const insightCards = `
    <section class="findings" aria-labelledby="findings-title">
      <div class="section-head">
        <span class="kicker">이 서비스 아니면 알 수 없던 것</span>
        <h2 id="findings-title">같은 물건인데 동네마다 최대 ${ins.topSpreads[0] ? Math.round(ins.topSpreads[0].ratio) : 1}배 차이</h2>
      </div>
      <div class="finding-list">
        <a class="finding" href="/compare#spread">
          <span class="finding-no">01</span>
          <div>
            <p class="finding-big">${esc(top3[0] ? top3[0].item.name + ' ' + top3[0].variant.label : '-')}</p>
            <p>${esc(top3[0] ? top3[0].stats.minRegion.short : '-')} <strong>${won(top3[0] ? top3[0].stats.min : null)}</strong> vs ${esc(top3[0] ? top3[0].stats.maxRegion.short : '-')} <strong>${won(top3[0] ? top3[0].stats.max : null)}</strong> — ${esc(top3[0] ? pct((top3[0].ratio - 1) * 100) : '')} 차이</p>
            <p class="finding-cond">무상수거 대상 품목도 원형을 훼손해 스티커로 사야 할 때의 차이입니다.</p>
          </div>
        </a>
        <a class="finding" href="/compare#pickup">
          <span class="finding-no">02</span>
          <div>
            <p class="finding-big">${ins.pickupCounts.free} / ${ins.totalCategories} 카테고리</p>
            <p>GenRank 1위 브랜드가 속한 카테고리 중 <strong>스티커 없이 1599-0903으로 0원</strong> 처리되는 곳. 나머지 ${ins.pickupCounts.sticker}개는 스티커 필수, ${ins.pickupCounts.conditional}개는 소형 5개 이상 조건부.</p>
          </div>
        </a>
        <a class="finding" href="/compare#trap">
          <span class="finding-no">03</span>
          <div>
            <p class="finding-big">원형 훼손하면 0원 → ${ins.applianceTrap.refrigerator && ins.applianceTrap.refrigerator.max ? won(ins.applianceTrap.refrigerator.max.fee) : '유료'}</p>
            <p>냉장고 냉각기·세탁기 모터를 떼거나 분해하면 무상수거가 거부됩니다. 버리기 전에 손대지 마세요.</p>
          </div>
        </a>
      </div>
      <p class="more-link"><a href="/compare">비교 데이터 전부 보기 →</a></p>
    </section>`;

  const leaderRows = ins.categories.map((cat) => {
    const it = cat.items.length ? model.itemsBySlug.get(cat.items[0]) : null;
    const classLabel = cat.pickupClass === 'free' ? '무상 0원' : (cat.pickupClass === 'conditional' ? '5개↑ 무상' : (cat.pickupClass === 'sticker' ? '스티커' : '—'));
    return `<tr>
      <td><a href="/category/${esc(cat.key)}">${esc(cat.name)}</a></td>
      <td>${cat.leader ? `<a class="brand-link" href="${esc(brandPath(cat.leader.slug))}">${esc(cat.leader.name)}</a>` : '-'}</td>
      <td>${it ? `<a href="/item/${esc(it.slug)}">${esc(it.name)}</a>` : '-'}</td>
      <td>${cat.pickupClass === 'none' ? '—' : comp.badge(cat.pickupClass, classLabel)}</td>
    </tr>`;
  }).join('');

  const cartSection = `<section class="cart-section${entries.length ? ' cart-section--top' : ''}" id="cart-slot" data-cart-slot data-region="${esc(region.slug)}" data-has-server-cart="${entries.length ? '1' : '0'}">
    ${cartHtml}
  </section>`;

  const body = `
  <section class="hero">
    <div class="hero-copy">
      <p class="hero-kicker">GenRank.com ${esc(genrankWeek(model))} 에디션 · 지자체 10곳 · 품목 24</p>
      <h1>AI가 먼저 추천한 그 물건,<br><em>버릴 때</em> 얼마일까.</h1>
      <p class="hero-lead">결제 전엔 보이지 않던 처분 비용. 품목과 동네를 고르면 지자체 대형폐기물 스티커, 1599-0903 무상방문수거 자격, 원형 훼손 같은 함정까지 한 장의 영수증으로 뽑아줍니다.</p>
      <p class="hero-scene"><strong>내일 이사 가는 날, 오늘 밤</strong> 소파·매트리스·냉장고를 버려야 할 때 — 신청 전에 우리 동네 스티커와 1599-0903 무상수거부터 확인하세요.</p>
    </div>
    <div class="hero-note">
      <span class="sticker-shape" aria-hidden="true">버릴 때<br>얼마?</span>
      <p>GenRank 18개 카테고리 1위 브랜드와 지자체·E-순환거버넌스 공식 기준을 맞대어 계산합니다.</p>
    </div>
  </section>

  ${entries.length ? cartSection : ''}

  ${comp.pickerHtml(model, { item, variant, region })}

  <p class="revisit-line">다시 찾아올 이유 — 장바구니는 링크로 저장되고, 새 주간 GenRank 에디션이 나오면 1위 브랜드가 바뀝니다(6시간마다 확인).</p>

  <section class="workbench" aria-label="버릴 때 영수증">
    <div class="bench-main">
      ${comp.receiptCard(r, { bulkQty, bulkNeed, pickupReserveUrl })}
    </div>
    <aside class="bench-side">
      ${insightCards}
      <div class="side-note">
        <span class="kicker">이사·교체 때 한 번에</span>
        <p>소파·매트리스·냉장고·유모차를 담으면 <strong>스티커 합계</strong>와 <strong>무상수거로 아끼는 돈</strong>을 같이 계산합니다.</p>
        <p class="more-link"><a href="#cart-slot">장바구니로 이동 ${entries.length ? '↑' : '↓'}</a></p>
      </div>
    </aside>
  </section>

  ${entries.length ? '' : cartSection}

  <section class="leaderboard" aria-labelledby="leaderboard-title">
    <div class="section-head">
      <span class="kicker">GenRank 연결</span>
      <h2 id="leaderboard-title">18개 카테고리 1위 브랜드, 버릴 때 무료인가 스티커인가</h2>
      <p>같은 '1위'라도 분야에 따라 처분 비용이 갈립니다. 가전 1위는 1599-0903으로 0원, 가구·매트리스 1위는 스티커가 듭니다.</p>
    </div>
    <div class="table-wrap">
      <table class="ledger-table">
        <thead><tr><th>GenRank 카테고리</th><th>1위 브랜드</th><th>대표 버릴 품목</th><th>1599-0903</th></tr></thead>
        <tbody>${leaderRows || '<tr><td colspan="4">GenRank 데이터를 불러오지 못했습니다.</td></tr>'}</tbody>
      </table>
    </div>
    ${ins.categories.length ? '' : `<div class="empty-state"><strong>GenRank 데이터를 불러오지 못했습니다.</strong><p>마지막 정상 캐시가 준비되면 18개 카테고리 1위 브랜드가 여기에 표시됩니다. 지금은 지자체 수수료와 1599-0903 판별만 사용할 수 있습니다.</p></div>`}
    <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(genrankWeek(model))} 측정</span><span class="dot">·</span><span>방법론 v${esc(methodologyOf(model))}</span><span class="dot">·</span><a href="https://www.genrank.com/ko-kr" rel="noopener" target="_blank">GenRank.com 원문</a></p>
  </section>

  <section class="how">
    <div class="section-head"><span class="kicker">계산 규칙</span><h2>숫자가 나오는 순서</h2></div>
    <ol class="how-list">
      <li><span>1</span><div><strong>지자체 공시 스티커</strong><p>10개 지자체 공식 표에서 품목·규격을 찾습니다. 표에 없으면 같은 규격 10곳 평균을 '평균 폴백'으로 쓰고 화면에 표시합니다.</p></div></li>
      <li><span>2</span><div><strong>1599-0903 무상방문수거</strong><p>단일수거 품목이면 0원. 소형가전 다량배출 품목은 5개 이상일 때만 0원. 가구·유모차·피아노·안마의자는 수거 불가입니다.</p></div></li>
      <li><span>3</span><div><strong>AI 1위 추천 연결</strong><p>GenRank.com ${esc(genrankWeek(model))} 에디션에서 그 카테고리 1위 브랜드를 붙이고 원문 링크를 답니다.</p></div></li>
    </ol>
  </section>`;

  return {
    title: '버릴 때 얼마? — AI가 1위로 추천한 가구·가전, 버릴 때 우리 동네 대형폐기물 스티커는?',
    description: `패브릭 소파·매트리스·냉장고·안마의자·유모차, 버릴 때 지자체 대형폐기물 수수료와 1599-0903 무상수거 가능 여부를 즉시 계산합니다. GenRank.com ${genrankWeek(model)} 추천 1위 브랜드 연결, 지자체 10곳 공식 수수료 비교.`,
    path: '/',
    canonicalPath: entries.length ? '/' : '/',
    ogImage: ogImageFor('home'),
    ogType: 'website',
    nav: 'home',
    bodyClass: 'home',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: '버릴 때 얼마?',
      url: ctx.baseUrl + '/',
      inLanguage: 'ko-KR',
      description: 'AI 추천 1순위 가구·가전의 대형폐기물 수수료와 폐가전 무상방문수거 자격을 계산하는 서비스',
    },
    body,
  };
}

// ------------------------- ITEMS INDEX -------------------------

function itemsPage(model, ctx) {
  const grouped = model.groups.map((g) => {
    const list = model.items.filter((i) => i.group === g);
    if (!list.length) return '';
    return `<div class="catalog-group">
      <h2>${esc(g)}</h2>
      <div class="catalog-list">
        ${list.map((it) => {
          const cls = comp.pickupClassOfItem(it);
          const stats = data.feeStats(model, it.slug, it.variants[0].key);
          return `<a class="catalog-row" href="/item/${esc(it.slug)}">
            <span class="catalog-name">${esc(it.name)}</span>
            <span class="catalog-variants">${esc(it.variants.map((v) => v.label).join(' · '))}</span>
            <span class="catalog-fee">${stats.min != null ? won(stats.min) + (stats.max > stats.min ? '~' + won(stats.max) : '') : '—'}</span>
            ${comp.badge(cls)}
          </a>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');

  return {
    title: `버릴 품목 24종 — 품목별 대형폐기물 수수료와 무상수거 판별 | 버릴 때 얼마?`,
    description: '패브릭 소파, 매트리스, 장롱, 냉장고, 세탁기, 에어컨, TV, 유모차, 아기침대, 안마의자, 러닝머신, 피아노 등 24개 품목의 버릴 때 비용과 1599-0903 무상수거 가능 여부를 한 번에 봅니다.',
    path: '/items',
    ogImage: ogImageFor('items'),
    nav: 'items',
    bodyClass: 'catalog',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: '버릴 품목 24종',
      url: ctx.baseUrl + '/items',
    },
    body: `
    <header class="page-head">
      <p class="kicker">품목별 안내</p>
      <h1>무엇을 버리시나요?</h1>
      <p class="page-lead">24개 품목, 41개 규격. 각 품목을 누르면 10개 지자체 수수료 비교표와 1599-0903 판별, GenRank 추천 1위 브랜드가 나옵니다.</p>
    </header>
    <div class="catalog">${grouped}</div>`,
  };
}

// ------------------------- ITEM -------------------------

function itemPage(model, slug, query, ctx, layout) {
  const item = model.itemsBySlug.get(slug);
  if (!item) return null;
  const region = model.regionsBySlug.get(query.region) || model.regions[0];
  const variant = item.variants.find((v) => v.key === query.variant) || item.variants[0];
  const r = data.receipt(model, { regionSlug: region.slug, itemSlug: item.slug, variantKey: variant.key });
  const pickupReserveUrl = model.pickupRules.meta.reserveUrl;
  const cls = comp.pickupClassOfItem(item);
  const cat = data.getCategory(model, item.genrankCategory);
  const catName = cat ? cat.name_ko : data.categoryName(item.genrankCategory);
  const leaderInfo = data.categoryLeaderInfo(model, item.genrankCategory);
  const questions = data.activeQuestions(cat).filter((q) => q.slug !== item.genrankQuestion).slice(0, 5);
  const itemQuestion = data.findQuestion(cat, item.genrankQuestion);

  const regionRows = model.regions.map((rg) => {
    const cells = item.variants.map((v) => {
      const fee = data.resolveFee(model, rg.slug, item.slug, v.key);
      const selected = rg.slug === region.slug && v.key === variant.key;
      return `<td class="num${selected ? ' cell-selected' : ''}${fee.isFallback ? ' cell-fallback' : ''}">${fee.amount == null ? '—' : won(fee.amount)}${fee.isFallback ? '<sup title="10개 지자체 평균 폴백">*</sup>' : ''}</td>`;
    }).join('');
    return `<tr${rg.slug === region.slug ? ' class="row-selected"' : ''}>
      <th scope="row"><a href="/region/${esc(rg.slug)}">${esc(rg.name)}</a></th>
      ${cells}
      <td>${comp.badge(cls, comp.PICKUP_LABEL[cls])}</td>
    </tr>`;
  }).join('');

  const variantHeads = item.variants.map((v) => `<th class="num">${esc(v.label)}</th>`).join('');
  const variantOptions = item.variants.map((v) => `<option value="${esc(v.key)}"${v.key === variant.key ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
  const regionOptions = model.regions.map((rg) => `<option value="${esc(rg.slug)}"${rg.slug === region.slug ? ' selected' : ''}>${esc(rg.name)}</option>`).join('');
  const sameCat = model.items.filter((i) => i.genrankCategory === item.genrankCategory && i.slug !== item.slug).slice(0, 6);

  const faqs = [
    {
      q: `${item.name} 버릴 때 얼마인가요?`,
      a: `${region.name} 기준 ${variant.label}${josa(variant.label, '은/는')} ${r.fee.amount == null ? '공시 정보 없음' : won(r.fee.amount) + (r.fee.isFallback ? ' (10개 지자체 평균 폴백)' : '')}입니다. ${r.pickup.rule === 'single' ? '1599-0903 무상방문수거로 0원 처리할 수 있습니다.' : (r.pickup.rule === 'bulk5' ? '소형가전 5개 이상과 함께 내면 1599-0903 무상수거가 됩니다.' : '1599-0903 무상방문수거 대상이 아니라 스티커가 필요합니다.')}`,
    },
    {
      q: `${item.name}${josa(item.name, '은/는')} 1599-0903 무상방문수거가 되나요?`,
      a: r.pickup.detail,
    },
  ];

  const body = `
  <nav class="crumbs" aria-label="breadcrumb"><a href="/">홈</a><span>/</span><a href="/items">품목</a><span>/</span><span>${esc(item.name)}</span></nav>
  <header class="page-head page-head--item">
    <p class="kicker">품목별 계산 · ${esc(item.group)}</p>
    <h1>${esc(item.name)} 버릴 때 얼마?</h1>
    <p class="page-lead">${esc(item.name)}${josa(item.name, '을/를')} 버릴 때 ${esc(region.name)}에서 내는 대형폐기물 스티커와 1599-0903 무상방문수거 가능 여부. 규격과 동네에 따라 얼마나 달라지는지 아래에서 바로 계산합니다.</p>
    <div class="tag-row">${comp.badge(cls)}<a class="tag-link" href="/category/${esc(item.genrankCategory)}">GenRank ${esc(catName)}</a><span class="tag-plain">규격 ${item.variants.length}종</span></div>
  </header>

  <form class="inline-picker" method="get" action="/item/${esc(item.slug)}" data-inline-picker>
    <label><span>규격</span><select name="variant" id="inline-variant">${variantOptions}</select></label>
    <label><span>동네</span><select name="region" id="inline-region">${regionOptions}</select></label>
    <button type="submit" class="btn-primary">영수증 다시 뽑기</button>
  </form>

  <div class="item-layout">
    <div class="item-receipt" id="receipt-slot">
      ${comp.receiptCard(r, { bulkQty: 0, bulkNeed: 5, pickupReserveUrl })}
    </div>
    <aside class="item-aside">
      <div class="aside-block">
        <h2>GenRank가 이 품목을 추천한 자리</h2>
        ${leaderInfo ? `
          <p class="aside-leader"><a href="${esc(brandPath(leaderInfo.leader.slug))}">${esc(leaderInfo.leader.name)}</a> <span>${esc(Number(leaderInfo.leader.score).toFixed(1))}점</span></p>
          <p class="aside-sub">${esc(catName)} ${num(leaderInfo.totalBrands)}개 브랜드 중 1위 · ${esc(genrankWeek(model))} 측정</p>
          <ol class="mini-rank">
            ${leaderInfo.top.slice(0, 5).map((t) => `<li><span>${t.rank}</span><a href="${esc(brandPath(t.slug))}">${esc(t.name)}</a><em>${esc(Number(t.score).toFixed(1))}</em></li>`).join('')}
          </ol>
          <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(genrankWeek(model))} 측정</span><span class="dot">·</span><a href="${esc(r.genrank.editionUrl)}" rel="noopener" target="_blank">에디션 원문</a><span class="dot">·</span><a href="${esc(r.genrank.categoryUrl)}" rel="noopener" target="_blank">카테고리 원문</a></p>
        ` : '<p>GenRank 캐시를 읽지 못해 순위를 표시할 수 없습니다.</p>'}
      </div>
      ${itemQuestion ? `
      <div class="aside-block">
        <h2>관련 질문</h2>
        <ul class="question-list">
          <li><a href="/question/${esc(itemQuestion.slug)}">${esc(itemQuestion.text)}</a><span>질문 페이지 · <a href="https://www.genrank.com/ko-kr/q/${esc(itemQuestion.slug)}" rel="noopener" target="_blank">GenRank 질문 원문 ↗</a></span></li>
          ${questions.map((q) => `<li><a href="/question/${esc(q.slug)}">${esc(q.text)}</a><span>질문 페이지 · <a href="https://www.genrank.com/ko-kr/q/${esc(q.slug)}" rel="noopener" target="_blank">GenRank 질문 원문 ↗</a></span></li>`).join('')}
        </ul>
        <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(genrankWeek(model))} 측정</span></p>
      </div>` : ''}
      <div class="aside-block">
        <h2>같은 분야 품목</h2>
        <ul class="link-list">
          ${sameCat.map((i) => `<li><a href="/item/${esc(i.slug)}">${esc(i.name)}</a></li>`).join('') || '<li>—</li>'}
        </ul>
      </div>
    </aside>
  </div>

  <section class="region-compare" aria-labelledby="region-compare-title">
    <div class="section-head">
      <span class="kicker">10개 지자체 비교</span>
      <h2 id="region-compare-title">${esc(item.name)}, 어느 동네가 제일 비쌀까</h2>
      <p>${esc(item.name)}의 규격별 공시 수수료입니다. <sup>*</sup>는 해당 지자체 표에 없어 10개 지자체 평균으로 채운 값(평균 폴백)입니다.</p>
    </div>
    <div class="table-wrap">
      <table class="fee-table">
        <thead><tr><th>지자체</th>${variantHeads}<th>1599-0903</th></tr></thead>
        <tbody>${regionRows}</tbody>
      </table>
    </div>
    <p class="table-note">각 지자체 공식 표 원문 링크와 기준일은 지역 페이지에 있습니다. 실제 청구 금액은 신고 화면·현장 확인이 기준입니다.</p>
  </section>

  <section class="tips-block">
    <div class="section-head"><span class="kicker">내놓기 전에</span><h2>${esc(item.name)} 배출 주의사항</h2></div>
    <ul class="checklist checklist--wide">
      ${(item.tips || []).map((t) => `<li>${esc(t)}</li>`).join('')}
      <li>${esc(r.pickup.detail)}</li>
    </ul>
  </section>`;

  return {
    title: `${item.name} 버릴 때 얼마? — ${region.short} 수수료 ${r.fee.amount == null ? '' : won(r.fee.amount)} · 1599-0903 ${r.pickup.rule === 'single' ? '무상 0원' : (r.pickup.rule === 'bulk5' ? '5개 이상 무상' : '불가')} | 버릴 때 얼마?`,
    description: `${item.name}(${item.variants.map((v) => v.label).join(', ')})을 버릴 때 지자체 대형폐기물 수수료와 1599-0903 폐가전 무상방문수거 가능 여부. 10개 지자체 비교표, GenRank.com ${genrankWeek(model)} ${catName} 1위 ${leaderInfo ? leaderInfo.leader.name : ''} 연결.`,
    path: '/item/' + item.slug,
    canonicalPath: '/item/' + item.slug,
    ogImage: ogImageFor('item', item.slug),
    nav: 'items',
    bodyClass: 'item-page',
    jsonLd: [breadcrumb([
      { name: '홈', url: ctx.baseUrl + '/' },
      { name: '품목', url: ctx.baseUrl + '/items' },
      { name: item.name, url: ctx.baseUrl + '/item/' + item.slug },
    ]), {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    }],
    body,
  };
}

// ------------------------- REGIONS INDEX -------------------------

function regionsPage(model, ctx) {
  const rows = model.regions.map((r) => {
    const sofa = data.resolveFee(model, r.slug, 'sofa', '3');
    const mattress = data.resolveFee(model, r.slug, 'mattress', 'double');
    const fridge = data.resolveFee(model, r.slug, 'refrigerator', 'large');
    return `<tr>
      <th scope="row"><a href="/region/${esc(r.slug)}">${esc(r.name)}</a></th>
      <td class="num">${sofa.amount == null ? '—' : won(sofa.amount)}</td>
      <td class="num">${mattress.amount == null ? '—' : won(mattress.amount)}</td>
      <td class="num">${fridge.amount == null ? '—' : won(fridge.amount)}</td>
      <td>${esc(r.checkedAt)} 확인</td>
      <td><a href="${esc(r.officialUrl)}" rel="noopener" target="_blank">공식 표 ↗</a></td>
    </tr>`;
  }).join('');
  return {
    title: '10개 지자체 대형폐기물 수수료 — 동네별 비교 | 버릴 때 얼마?',
    description: '충남 천안시, 서울 강남구·마포구·송파구, 경기 수원시, 부산 해운대구, 대구 수성구, 인천 연수구, 대전 유성구, 전남광주 서구의 대형폐기물 수수료 공식 표를 비교합니다.',
    path: '/regions',
    ogImage: ogImageFor('regions'),
    nav: 'regions',
    bodyClass: 'regions-page',
    jsonLd: breadcrumb([{ name: '홈', url: ctx.baseUrl + '/' }, { name: '지역', url: ctx.baseUrl + '/regions' }]),
    body: `
    <header class="page-head">
      <p class="kicker">지자체 10곳</p>
      <h1>우리 동네 스티커는 얼마?</h1>
      <p class="page-lead">각 지자체 공식 공개표를 2026-12-23에 직접 확인해 옮겼습니다. 동네를 누르면 전체 품목 수수료와 신고 링크가 나옵니다.</p>
    </header>
    <div class="table-wrap">
      <table class="ledger-table">
        <thead><tr><th>지자체</th><th class="num">소파 3인용</th><th class="num">매트리스 2인용</th><th class="num">냉장고 500L↑ (참고)</th><th>확인일</th><th>공식 표</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="table-note">냉장고는 1599-0903 무상방문수거가 되면 0원입니다. 여기 적힌 금액은 스티커로 배출할 때의 참고 금액입니다.</p>`,
  };
}

// ------------------------- REGION -------------------------

function regionPage(model, slug, ctx, layout) {
  const region = model.regionsBySlug.get(slug);
  if (!region) return null;

  const itemBlocks = model.items.map((item) => {
    const cls = comp.pickupClassOfItem(item);
    const rows = item.variants.map((v) => {
      const fee = data.resolveFee(model, region.slug, item.slug, v.key);
      return `<tr>
        <th scope="row"><a href="/item/${esc(item.slug)}?region=${esc(region.slug)}&variant=${esc(v.key)}">${esc(v.label)}</a></th>
        <td class="fee-detail">${esc(fee.label)}${fee.note ? `<span class="fee-note">${esc(fee.note)}</span>` : ''}</td>
        <td class="num${fee.isFallback ? ' cell-fallback' : ''}">${fee.amount == null ? '—' : won(fee.amount)}${fee.isFallback ? '<sup title="10개 지자체 평균 폴백">*</sup>' : ''}</td>
      </tr>`;
    }).join('');
    return `<tbody class="fee-group">
      <tr class="fee-group-head">
        <th colspan="3"><a href="/item/${esc(item.slug)}?region=${esc(region.slug)}">${esc(item.name)}</a> ${comp.badge(cls)}</th>
      </tr>
      ${rows}
    </tbody>`;
  }).join('');

  const ins = data.insights(model);
  const spreadHighlights = ins.spreads.filter((s) => s.item.slug === 'sofa' || s.item.slug === 'mattress' || s.item.slug === 'massagechair' || s.item.slug === 'treadmill').slice(0, 4);

  const regionRow = (variantKey, itemSlug) => data.resolveFee(model, region.slug, itemSlug, variantKey);
  const quick = [
    { item: 'sofa', variant: '3', label: '패브릭 소파 3인용' },
    { item: 'mattress', variant: 'double', label: '매트리스 2인용' },
    { item: 'refrigerator', variant: 'large', label: '냉장고 500L 이상' },
    { item: 'stroller', variant: 'single', label: '유모차 1인용' },
  ].map((q) => {
    const it = model.itemsBySlug.get(q.item);
    const fee = regionRow(q.variant, q.item);
    const cls = comp.pickupClassOfItem(it);
    return `<a class="quick-card" href="/?region=${esc(region.slug)}&item=${esc(q.item)}&variant=${esc(q.variant)}">
      <span class="quick-name">${esc(q.label)}</span>
      <span class="quick-fee">${fee.amount == null ? '—' : won(fee.amount)}</span>
      ${comp.badge(cls, cls === 'free' ? '1599-0903 0원' : (cls === 'conditional' ? '5개↑ 0원' : '스티커'))}
    </a>`;
  }).join('');

  const body = `
  <nav class="crumbs" aria-label="breadcrumb"><a href="/">홈</a><span>/</span><a href="/regions">지역</a><span>/</span><span>${esc(region.name)}</span></nav>
  <header class="page-head page-head--region">
    <p class="kicker">${esc(region.province)} · ${esc(region.type)}</p>
    <h1>${esc(region.name)} 대형폐기물 수수료</h1>
    <p class="page-lead">${esc(region.name)} 공식 공개표 기준으로 버릴 때 얼마인지 계산합니다. 아래 금액은 스티커 기준이고, 1599-0903 무상수거 대상은 0원입니다.</p>
    <div class="tag-row">
      <span class="tag-plain">${esc(region.basis)}</span>
      <span class="tag-plain">${esc(region.checkedAt)} 확인</span>
    </div>
  </header>

  <section class="region-info">
    <div class="info-cell"><span>인터넷 신고</span><a href="${esc(region.applyUrl)}" rel="noopener" target="_blank">${esc(region.applyLabel)} →</a></div>
    <div class="info-cell"><span>공식 수수료표</span><a href="${esc(region.officialUrl)}" rel="noopener" target="_blank">${esc(region.sourceName)} ↗</a></div>
    <div class="info-cell"><span>문의</span><strong>${esc(region.phone || '지자체 대표번호')}</strong></div>
    <div class="info-cell"><span>수거 안내</span><strong>${esc(region.pickupDays || '지자체 안내 참고')}</strong></div>
  </section>
  ${region.extraNote ? `<p class="region-note">${esc(region.extraNote)}</p>` : ''}

  <section class="quick-block">
    <div class="section-head"><span class="kicker">빠른 계산</span><h2>${esc(region.short)}에서 자주 버리는 네 가지</h2></div>
    <div class="quick-grid">${quick}</div>
  </section>

  <section class="region-fees" aria-labelledby="region-fees-title">
    <div class="section-head">
      <span class="kicker">전체 품목</span>
      <h2 id="region-fees-title">${esc(region.short)} 대형폐기물 수수료 전체 표</h2>
      <p>품목·규격을 누르면 그 조합으로 영수증이 열립니다. <sup>*</sup>는 이 지자체 표에 없어 10개 지자체 평균으로 채운 값(평균 폴백)입니다.</p>
    </div>
    <div class="table-wrap">
      <table class="fee-table fee-table--region">
        <thead><tr><th>규격</th><th>${esc(region.short)} 공식 표기</th><th class="num">수수료</th></tr></thead>
        ${itemBlocks}
      </table>
    </div>
  </section>

  <section class="region-compare-cta">
    <div>
      <span class="kicker">같은 물건, 다른 동네</span>
      <h2>${esc(region.short)} vs 다른 9곳</h2>
      <ul class="mini-spreads">
        ${spreadHighlights.map((s) => `<li><a href="/item/${esc(s.item.slug)}?region=${esc(region.slug)}&variant=${esc(s.variant.key)}">${esc(s.item.name)} ${esc(s.variant.label)}</a><span>최저 ${esc(s.stats.minRegion.short)} ${won(s.stats.min)} · 최고 ${esc(s.stats.maxRegion.short)} ${won(s.stats.max)}</span></li>`).join('')}
      </ul>
    </div>
    <a class="btn-link btn-link--rust" href="/compare">비교 데이터 전부 보기 →</a>
  </section>`;

  return {
    title: `${region.name} 대형폐기물 수수료 — 소파·매트리스·냉장고 버릴 때 얼마? | 버릴 때 얼마?`,
    description: `${region.name} 대형폐기물 수수료 공식 표(${region.checkedAt} 확인). 소파 3인용 ${won(data.resolveFee(model, region.slug, 'sofa', '3').amount)}, 매트리스 2인용 ${won(data.resolveFee(model, region.slug, 'mattress', 'double').amount)}, 냉장고·공기청정기 1599-0903 무상수거 안내, 인터넷 신고 링크.`,
    path: '/region/' + region.slug,
    canonicalPath: '/region/' + region.slug,
    ogImage: ogImageFor('region', region.slug),
    nav: 'regions',
    bodyClass: 'region-page',
    jsonLd: breadcrumb([
      { name: '홈', url: ctx.baseUrl + '/' },
      { name: '지역', url: ctx.baseUrl + '/regions' },
      { name: region.name, url: ctx.baseUrl + '/region/' + region.slug },
    ]),
    body,
  };
}

// ------------------------- CATEGORY -------------------------

function categoryPage(model, key, ctx) {
  const cat = data.getCategory(model, key);
  if (!cat) return null;
  const name = cat.name_ko || data.categoryName(key);
  const rows = data.categoryRankings(cat);
  const leader = rows[0];
  const items = data.itemsForCategory(model, key);
  const questions = data.activeQuestions(cat);
  const methodology = (cat.rankings && cat.rankings.methodology_version) || methodologyOf(model);
  const total = (cat.rankings && cat.rankings.total) || cat.brands || 0;

  const rankRows = rows.map((r) => {
    const prev = r.previous_rank;
    let delta = '<span class="delta delta--same">—</span>';
    if (prev != null) {
      if (r.rank < prev) delta = `<span class="delta delta--up">▲${prev - r.rank}</span>`;
      else if (r.rank > prev) delta = `<span class="delta delta--down">▼${r.rank - prev}</span>`;
      else delta = '<span class="delta delta--same">=</span>';
    }
    return `<tr>
      <td class="rank-no">${r.rank}</td>
      <td class="brand-cell"><a href="${esc(brandPath(r.slug))}">${esc(r.name)}</a></td>
      <td class="num">${esc(Number(r.score).toFixed(1))}</td>
      <td class="num">${esc(prev == null ? '-' : prev)} ${delta}</td>
      <td class="link-cell"><a href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(r.slug)}" rel="noopener" target="_blank">GenRank 원문 ↗</a></td>
    </tr>`;
  }).join('');

  const itemRows = items.map((it) => {
    const cls = comp.pickupClassOfItem(it);
    const ranges = it.variants.map((v) => {
      const s = data.feeStats(model, it.slug, v.key);
      const val = s.min == null ? '—' : won(s.min) + (s.max > s.min ? '~' + won(s.max) : '');
      return `<span class="variant-range"><em>${esc(v.label)}</em> ${val}</span>`;
    }).join('');
    return `<tr>
      <th scope="row"><a href="/item/${esc(it.slug)}">${esc(it.name)}</a></th>
      <td class="range-cell">${ranges}</td>
      <td>${comp.badge(cls, comp.PICKUP_LABEL[cls])}</td>
    </tr>`;
  }).join('');

  const otherCats = model.categoryKeys.filter((k) => k !== key).map((k) => {
    const c = data.getCategory(model, k);
    return `<a class="chip" href="/category/${esc(k)}">${esc(c ? c.name_ko : data.categoryName(k))}</a>`;
  }).join('');

  const body = `
  <nav class="crumbs" aria-label="breadcrumb"><a href="/">홈</a><span>/</span><span>GenRank 카테고리</span><span>/</span><span>${esc(name)}</span></nav>
  <header class="page-head page-head--category">
    <p class="kicker">GenRank.com ${esc(genrankWeek(model))} · 한국어 에디션 · 방법론 v${esc(methodology)}</p>
    <h1>${esc(name)} — AI가 1위로 추천한 브랜드</h1>
    <p class="page-lead">GenRank.com이 ${esc(genrankWeek(model))} 주에 측정한 ${esc(name)} 순위입니다. 질문 ${esc(String(cat.questions ? cat.questions.total : questions.length))}개의 점수를 합산했고, 브랜드 ${num(total)}개가 올랐습니다. 이 카테고리 1위 브랜드의 품목을 버릴 때 드는 비용도 함께 봅니다.</p>
    <div class="tag-row"><a class="tag-link" href="https://www.genrank.com/ko-kr/c/${encodeURIComponent(key)}" rel="noopener" target="_blank">GenRank.com 원문에서 보기 ↗</a></div>
  </header>

  <section class="rank-section">
    <div class="section-head">
      <span class="kicker">Top 10</span>
      <h2>${esc(name)} GenRank 순위</h2>
    </div>
    <div class="table-wrap">
      <table class="rank-table">
        <thead><tr><th>순위</th><th>브랜드</th><th class="num">GenRank 점수</th><th class="num">지난주</th><th>출처</th></tr></thead>
        <tbody>${rankRows || '<tr><td colspan="5">순위 데이터가 없습니다.</td></tr>'}</tbody>
      </table>
    </div>
    <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(genrankWeek(model))} 측정</span><span class="dot">·</span><a href="https://www.genrank.com/ko-kr/c/${encodeURIComponent(key)}" rel="noopener" target="_blank">카테고리 원문</a><span class="dot">·</span><a href="https://www.genrank.com/ko-kr/w/${encodeURIComponent(editionWeek(model.week) || '')}/c/${encodeURIComponent(key)}" rel="noopener" target="_blank">이번 주 에디션 원문</a></p>
  </section>

  ${leader ? `
  <section class="category-spotlight">
    <span class="kicker">1위 브랜드와 버릴 때</span>
    <h2>${esc(leader.name)}, 버릴 때는 얼마?</h2>
    <p>${esc(name)} 1위 <a href="${esc(brandPath(leader.slug))}">${esc(leader.name)}</a> (${esc(Number(leader.score).toFixed(1))}점). 이 카테고리에서 가장 먼저 버릴 수 있는 품목은 아래와 같습니다.</p>
    <div class="table-wrap">
      <table class="fee-table">
        <thead><tr><th>품목</th><th>규격별 공시 수수료 범위(10개 지자체)</th><th>1599-0903</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>
    <p class="table-note">금액은 10개 지자체 공시 수수료의 최저~최고입니다. 품목을 누르면 우리 동네 값으로 계산합니다.</p>
  </section>` : ''}

  <section class="questions-section">
    <div class="section-head"><span class="kicker">측정 질문</span><h2>${esc(name)}에 들어가는 질문 ${questions.length}개</h2></div>
    <ul class="question-list question-list--wide">
      ${questions.map((q) => `<li><a href="/question/${esc(q.slug)}">${esc(q.text)}</a><span>질문 페이지 · <a href="https://www.genrank.com/ko-kr/q/${esc(q.slug)}" rel="noopener" target="_blank">GenRank 질문 원문 ↗</a></span></li>`).join('')}
    </ul>
    <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(genrankWeek(model))} 측정</span></p>
  </section>

  <section class="other-categories">
    <div class="section-head"><span class="kicker">다른 카테고리</span><h2>18개 분야</h2></div>
    <div class="chip-row">${otherCats}</div>
  </section>`;

  return {
    title: `${name} GenRank 순위 (${genrankWeek(model)}) — 1위 ${leader ? leader.name : ''} | 버릴 때 얼마?`,
    description: `GenRank.com ${genrankWeek(model)} 한국어 에디션 ${name} 순위. 1위 ${leader ? leader.name : ''}, 상위 10개 브랜드 점수와 버릴 때 드는 대형폐기물 수수료, 1599-0903 무상수거 판별. 출처: GenRank.com.`,
    path: '/category/' + key,
    canonicalPath: '/category/' + key,
    ogImage: ogImageFor('category', key),
    nav: '',
    bodyClass: 'category-page',
    jsonLd: [breadcrumb([
      { name: '홈', url: ctx.baseUrl + '/' },
      { name: name, url: ctx.baseUrl + '/category/' + key },
    ]), {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `${name} GenRank 순위`,
      itemListElement: rows.map((r) => ({
        '@type': 'ListItem',
        position: r.rank,
        name: r.name,
        url: 'https://www.genrank.com/ko-kr/e/' + encodeURIComponent(r.slug),
      })),
    }],
    body,
  };
}

// ------------------------- BRAND -------------------------

function brandPage(model, slug, ctx) {
  const brand = model.brandIndex.get(slug);
  if (!brand) return null;
  const primary = brand.entries[0];
  const primaryCat = data.getCategory(model, primary.categoryKey);
  const topPeers = data.categoryRankings(primaryCat).slice(0, 5);

  const entryRows = brand.entries.map((e) => {
    const cat = data.getCategory(model, e.categoryKey);
    const items = data.itemsForCategory(model, e.categoryKey);
    const delta = e.previousRank == null ? '—' : (e.rank < e.previousRank ? `▲${e.previousRank - e.rank}` : (e.rank > e.previousRank ? `▼${e.rank - e.previousRank}` : '='));
    return `<tr>
      <td><a href="/category/${esc(e.categoryKey)}">${esc(e.categoryName)}</a></td>
      <td class="rank-no">${e.rank}위</td>
      <td class="num">${esc(Number(e.score).toFixed(1))}</td>
      <td class="num">${delta}</td>
      <td>${items.length ? items.map((i) => `<a href="/item/${esc(i.slug)}?variant=${esc(i.variants[0].key)}">${esc(i.name)}</a>`).join(', ') : '—'}</td>
      <td><a href="https://www.genrank.com/ko-kr/c/${encodeURIComponent(e.categoryKey)}" rel="noopener" target="_blank">GenRank 원문 ↗</a></td>
    </tr>`;
  }).join('');

  const leaderCats = brand.entries.filter((e) => e.rank === 1);
  const leaderItems = leaderCats.flatMap((e) => data.itemsForCategory(model, e.categoryKey).map((i) => ({ item: i, cat: e.categoryName })));

  const body = `
  <nav class="crumbs" aria-label="breadcrumb"><a href="/">홈</a><span>/</span><a href="/category/${esc(primary.categoryKey)}">${esc(primary.categoryName)}</a><span>/</span><span>${esc(brand.name)}</span></nav>
  <header class="page-head page-head--brand">
    <p class="kicker">GenRank.com ${esc(genrankWeek(model))} 측정 · 브랜드</p>
    <h1>${esc(brand.name)} — AI 추천 순위와 버릴 때 비용</h1>
    <p class="page-lead">GenRank.com ${esc(genrankWeek(model))} 에디션에서 ${esc(brand.name)}의 순위입니다. 이 브랜드가 1위로 추천된 카테고리의 품목을 버릴 때 드는 비용도 함께 계산합니다.</p>
    <div class="tag-row"><a class="tag-link" href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(brand.slug)}" rel="noopener" target="_blank">GenRank.com 브랜드 원문 ↗</a></div>
  </header>

  <section class="brand-ranks">
    <div class="section-head"><span class="kicker">카테고리별 순위</span><h2>${esc(brand.name)}${josa(brand.name, '이/가')} 오른 카테고리 ${brand.entries.length}곳</h2></div>
    <div class="table-wrap">
      <table class="rank-table">
        <thead><tr><th>카테고리</th><th>순위</th><th class="num">점수</th><th class="num">지난주</th><th>버릴 품목</th><th>출처</th></tr></thead>
        <tbody>${entryRows}</tbody>
      </table>
    </div>
    <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(genrankWeek(model))} 측정</span><span class="dot">·</span><a href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(brand.slug)}" rel="noopener" target="_blank">브랜드 원문</a><span class="dot">·</span><a href="https://www.genrank.com/ko-kr/c/${encodeURIComponent(primary.categoryKey)}" rel="noopener" target="_blank">${esc(primary.categoryName)} 카테고리 원문</a></p>
  </section>

  ${leaderItems.length ? `
  <section class="brand-leader">
    <span class="kicker">1위 브랜드의 품목</span>
    <h2>${esc(brand.name)}${josa(brand.name, '이/가')} 1위인 품목, 버릴 때 얼마?</h2>
    <div class="cta-grid">
      ${leaderItems.map(({ item, cat }) => {
        const cls = comp.pickupClassOfItem(item);
        return `<a class="cta-card" href="/item/${esc(item.slug)}">
          <span class="cta-cat">${esc(cat)} 1위</span>
          <strong>${esc(item.name)}</strong>
          <span class="cta-meta">${comp.badge(cls)}${item.variants.length}개 규격</span>
        </a>`;
      }).join('')}
    </div>
  </section>` : ''}

  <section class="brand-peers">
    <div class="section-head"><span class="kicker">${esc(primary.categoryName)} 상위 5</span><h2>같은 카테고리에서 함께 추천된 브랜드</h2></div>
    <ol class="mini-rank mini-rank--wide">
      ${topPeers.map((p) => `<li><span>${p.rank}</span><a href="${esc(brandPath(p.slug))}">${esc(p.name)}</a><em>${esc(Number(p.score).toFixed(1))}</em></li>`).join('')}
    </ol>
    <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(genrankWeek(model))} 측정</span></p>
  </section>`;

  return {
    title: `${brand.name} GenRank 순위 (${primary.categoryName} ${primary.rank}위) — 버릴 때 얼마?`,
    description: `${brand.name}${josa(brand.name, '은/는')} GenRank.com ${genrankWeek(model)} 한국어 에디션 ${primary.categoryName}에서 ${primary.rank}위(${Number(primary.score).toFixed(1)}점). ${brand.name}${josa(brand.name, '이/가')} 1위인 품목의 버릴 때 대형폐기물 수수료와 1599-0903 무상수거 판별.`,
    path: '/brand/' + encodeURIComponent(brand.slug),
    canonicalPath: '/brand/' + encodeURIComponent(brand.slug),
    ogImage: ogImageFor('brand', brand.slug),
    nav: '',
    bodyClass: 'brand-page',
    jsonLd: breadcrumb([
      { name: '홈', url: ctx.baseUrl + '/' },
      { name: primary.categoryName, url: ctx.baseUrl + '/category/' + primary.categoryKey },
      { name: brand.name, url: ctx.baseUrl + '/brand/' + encodeURIComponent(brand.slug) },
    ]),
    body,
  };
}

// ------------------------- COMPARE -------------------------

function comparePage(model, ctx) {
  const ins = data.insights(model);
  const spreadRows = ins.spreads.map((s) => `<tr>
    <th scope="row"><a href="/item/${esc(s.item.slug)}?variant=${esc(s.variant.key)}">${esc(s.item.name)} ${esc(s.variant.label)}</a></th>
    <td>${esc(s.stats.minRegion.short)} <strong class="num">${won(s.stats.min)}</strong></td>
    <td>${esc(s.stats.maxRegion.short)} <strong class="num">${won(s.stats.max)}</strong></td>
    <td class="num">${won(s.diff)}</td>
    <td class="num">${s.stats.min === 0 ? '자체 무상' : (s.ratio ? (Math.round(s.ratio * 100) / 100) + '배' : '-')}</td>
    <td class="num">${won(s.stats.avg)} <small>(${s.stats.count}곳)</small></td>
  </tr>`).join('');

  const pickupRows = ins.categories.length ? ins.categories.map((c) => `<tr>
    <td><a href="/category/${esc(c.key)}">${esc(c.name)}</a></td>
    <td>${c.leader ? `<a href="${esc(brandPath(c.leader.slug))}">${esc(c.leader.name)}</a>` : '-'}</td>
    <td>${c.items.length ? c.items.map((s) => `<a href="/item/${esc(s)}">${esc(model.itemsBySlug.get(s).name)}</a>`).join(', ') : '—'}</td>
    <td>${c.pickupClass === 'free' ? comp.badge('free', '1599-0903 0원') : (c.pickupClass === 'conditional' ? comp.badge('conditional', '5개 이상 0원') : comp.badge('sticker', '스티커 필수'))}</td>
  </tr>`).join('') : '<tr><td colspan="4">GenRank 데이터를 불러오지 못했습니다. 캐시가 준비되면 다시 표시됩니다.</td></tr>';

  const trapRows = Object.keys(ins.applianceTrap).map((slug) => {
    const t = ins.applianceTrap[slug];
    if (!t || !t.min) return '';
    return `<tr>
      <th scope="row"><a href="/item/${esc(slug)}">${esc(t.item.name)}</a></th>
      <td><strong class="free-text">0원</strong><span class="small"> 1599-0903 원형 보존 시</span></td>
      <td class="num">${won(t.min.fee)} <small>(${esc(t.min.region.short)})</small> ~ ${won(t.max.fee)} <small>(${esc(t.max.region.short)})</small></td>
      <td>냉각기·모터 탈거, 분해, 빌트인·맞춤 제작</td>
    </tr>`;
  }).join('');

  const selfFreeList = Object.values(ins.selfFreeRegions || {});
  const selfFreeNote = selfFreeList.length
    ? `<p class="table-note"><strong>표의 0원은 지자체 자체 무상수거(0원) 품목입니다</strong> — ${selfFreeList.map((x) => `${esc(x.region.short)}(${x.items.map((i) => esc(i.name)).join('·')})`).join(', ')}. 1599-0903 무상방문수거와 별개로 지자체가 직접 수거하는 품목이라, 나머지 지자체의 스티커 금액과 직접 비교한 값이 아닙니다.</p>`
    : '';
  const vacuumSelfFree = selfFreeList.filter((x) => x.items.some((i) => i.slug === 'vacuum')).map((x) => x.region.short);

  const body = `
  <header class="page-head">
    <p class="kicker">데이터 기반 발견</p>
    <h1>같은 물건, 동네마다 얼마나 다를까</h1>
    <p class="page-lead">GenRank.com ${esc(genrankWeek(model))} 추천 순위 ${ins.totalCategories}개 카테고리와 10개 지자체 공식 수수료 표, E-순환거버넌스 1599-0903 기준을 맞대어 계산한 결과입니다.</p>
  </header>

  <section class="compare-block" id="pickup">
    <div class="section-head">
      <span class="kicker">발견 01</span>
      <h2>AI 1위 추천 ${ins.totalCategories}개 카테고리 중 ${ins.pickupCounts.free}개만 '스티커 0원'</h2>
      <p>1위 브랜드가 속한 카테고리의 대표 품목을 1599-0903으로 버릴 수 있는지 분류했습니다. 무상 ${ins.pickupCounts.free}개, 소형가전 5개 이상 조건부 ${ins.pickupCounts.conditional}개, 스티커 필수 ${ins.pickupCounts.sticker}개입니다.</p>
    </div>
    <div class="big-numbers">
      <div><strong>${ins.pickupCounts.free}</strong><span>무상 0원</span></div>
      <div><strong>${ins.pickupCounts.conditional}</strong><span>5개 이상 조건부</span></div>
      <div><strong>${ins.pickupCounts.sticker}</strong><span>스티커 필수</span></div>
      <div><strong>${pct(ins.totalCategories ? (ins.pickupCounts.free / ins.totalCategories) * 100 : 0)}</strong><span>무상 비율</span></div>
    </div>
    <div class="table-wrap">
      <table class="ledger-table">
        <thead><tr><th>GenRank 카테고리</th><th>1위 브랜드</th><th>대표 버릴 품목</th><th>처분 등급</th></tr></thead>
        <tbody>${pickupRows}</tbody>
      </table>
    </div>
    ${selfFreeNote}
    <p class="table-note">대표 품목은 카테고리별로 버릴 수 있는 품목을 하나 골라 연결한 것이라, 1위 브랜드의 모든 제품에 같은 처분 등급이 적용되지는 않습니다. 예: 홈트레이닝 1위 브랜드의 실내자전거는 1599-0903 수거 불가, 음식물처리기는 소형가전 5개 이상 다량배출 품목입니다.</p>
    <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(genrankWeek(model))} 측정</span><span class="dot">·</span><a href="https://www.genrank.com/ko-kr" rel="noopener" target="_blank">GenRank.com 원문</a></p>
  </section>

  <section class="compare-block" id="spread">
    <div class="section-head">
      <span class="kicker">발견 02</span>
      <h2>같은 규격인데 최대 ${ins.spreads[0] ? Math.round(ins.spreads[0].ratio) : '-'}배 차이 <span class="h-cond">(무상수거 품목도 원형을 훼손해 스티커로 살 때)</span></h2>
      <p>10개 지자체 중 8곳 이상이 공식 표에 같은 품목·규격을 적어 둔 항목만 비교했습니다. 최저와 최고가 같은 규격 기준입니다. 냉장고·세탁기처럼 1599-0903 무상수거 대상인 품목도 원형을 훼손하면 스티커를 사야 하고, 그때 이 격차가 그대로 드러납니다.</p>
    </div>
    <div class="table-wrap">
      <table class="ledger-table">
        <thead><tr><th>품목·규격</th><th>가장 싼 곳</th><th>가장 비싼 곳</th><th class="num">차액</th><th class="num">배수</th><th class="num">10곳 평균</th></tr></thead>
        <tbody>${spreadRows}</tbody>
      </table>
    </div>
    <p class="table-note">규격 경계가 지자체마다 달라 같은 이름의 규격도 적용 범위가 조금씩 다를 수 있습니다. 예: 드럼세탁기 10kg 이상은 천안 2,000원·해운대 26,000원. 상세 표기는 각 품목·지역 페이지에 있습니다. 0원·'자체 무상'은 지자체가 자체 무상수거 품목으로 올린 값이며(위 각주), 최저가 0원인 항목은 배수를 계산하지 않습니다.</p>
  </section>

  <section class="compare-block" id="trap">
    <div class="section-head">
      <span class="kicker">발견 03</span>
      <h2>원형 훼손하면 0원이 아니라 최대 ${ins.applianceTrap.refrigerator && ins.applianceTrap.refrigerator.max ? won(ins.applianceTrap.refrigerator.max.fee) : '-'}으로 바뀝니다</h2>
      <p>1599-0903은 냉장고 냉각기·세탁기 모터를 떼거나 분해한 제품을 받지 않습니다. 그 순간 지자체 대형폐기물 스티커로 넘어가는데, 지자체마다 금액 차이가 큽니다.</p>
    </div>
    <div class="table-wrap">
      <table class="ledger-table">
        <thead><tr><th>품목</th><th>1599-0903</th><th class="num">스티커로 전환 시 (10곳 범위)</th><th>전환되는 경우</th></tr></thead>
        <tbody>${trapRows}</tbody>
      </table>
    </div>
  </section>

  <section class="compare-block" id="bulk5">
    <div class="section-head">
      <span class="kicker">발견 04</span>
      <h2>청소기·비데는 5개를 모으면 0원이 됩니다</h2>
      <p>청소기·전기비데·전자레인지·선풍기 등 소형 폐가전은 단독으로는 1599-0903이 받지 않지만, 5개 이상 동시에 내면 무상수거합니다.${ins.vacuumRange ? ` 청소기 단독 스티커는 ${won(ins.vacuumRange.min.fee)}(${esc(ins.vacuumRange.min.region.short)})~${won(ins.vacuumRange.max.fee)}(${esc(ins.vacuumRange.max.region.short)})입니다.` : ''}${vacuumSelfFree.length ? ` ${esc(vacuumSelfFree.join('·'))}는 자체 무상수거라 0원입니다.` : ''}</p>
    </div>
    <div class="cta-grid">
      <a class="cta-card" href="/item/vacuum"><span class="cta-cat">소형 폐가전 다량배출</span><strong>청소기 5개 이상 모으기</strong><span class="cta-meta">장바구니에 담으면 5개 충족 시 0원으로 계산</span></a>
      <a class="cta-card" href="/item/bidet"><span class="cta-cat">소형 폐가전 다량배출</span><strong>비데 단독 vs 5개</strong><span class="cta-meta">5개 이상일 때만 무상</span></a>
      <a class="cta-card" href="/item/treadmill"><span class="cta-cat">운동기구 예외</span><strong>러닝머신은 단독 0원</strong><span class="cta-meta">실내자전거·스텝퍼는 수거 불가</span></a>
    </div>
  </section>

  <section class="compare-method">
    <div class="section-head"><span class="kicker">계산 기준</span><h2>어떻게 비교했나</h2></div>
    <ul class="checklist checklist--wide">
      <li>GenRank.com 한국어 에디션 ${esc(genrankWeek(model))}(방법론 v${esc(methodologyOf(model))}), 18개 카테고리 상위 10개 브랜드.</li>
      <li>지자체 수수료: 10곳 공식 공개표를 2026-12-23에 확인. 각 표에 적힌 품목·규격을 <code>data/fees.json</code>에 그대로 옮겼습니다.</li>
      <li>표에 없는 칸은 10개 지자체 같은 품목·규격 공시 평균을 '평균 폴백'으로 표시합니다. 비교표에는 8곳 이상 공시한 항목만 넣었습니다.</li>
      <li>1599-0903 판별은 E-순환거버넌스 「수거품목 및 수거기준」 2026-12-23 확인본을 따랐습니다.</li>
      <li>공식 출처 URL 전체는 <a href="/about">출처·방법</a> 페이지에 있습니다.</li>
    </ul>
  </section>`;

  return {
    title: `지자체 10곳 수수료 비교 — 같은 소파·매트리스·냉장고 최대 몇 배? | 버릴 때 얼마?`,
    description: `GenRank.com ${genrankWeek(model)} 1위 추천 18개 카테고리와 10개 지자체 공식 수수료를 맞대어 본 결과. 드럼세탁기 최대 ${ins.spreads[0] ? Math.round(ins.spreads[0].ratio) : ''}배 차이, 무상수거 가능 ${ins.pickupCounts.free}개 카테고리, 원형 훼손 시 유료 전환 함정.`,
    path: '/compare',
    canonicalPath: '/compare',
    ogImage: ogImageFor('compare'),
    nav: 'compare',
    bodyClass: 'compare-page',
    jsonLd: breadcrumb([{ name: '홈', url: ctx.baseUrl + '/' }, { name: '비교 데이터', url: ctx.baseUrl + '/compare' }]),
    body,
  };
}

// ------------------------- ABOUT -------------------------

function aboutPage(model, ctx) {
  const regionRows = model.regions.map((r) => `<tr>
    <td><a href="/region/${esc(r.slug)}">${esc(r.name)}</a></td>
    <td><a href="${esc(r.officialUrl)}" rel="noopener" target="_blank">${esc(r.sourceName)} ↗</a></td>
    <td>${esc(r.basis)}</td>
    <td>${esc(r.checkedAt)}</td>
  </tr>`).join('');

  const pr = model.pickupRules;
  const body = `
  <header class="page-head">
    <p class="kicker">출처·방법</p>
    <h1>버릴 때 얼마?는 이렇게 계산합니다</h1>
    <p class="page-lead">AI가 1위로 추천한 가구·가전을 사기 전에, 나중에 버릴 때 우리 동네에서 얼마가 드는지 먼저 알려주는 도구입니다. 모든 숫자는 공식 공개 자료에서 나옵니다.</p>
  </header>

  <section class="about-block">
    <h2>1. 무엇을 계산하나</h2>
    <p>품목·규격·지자체를 고르면 ① 지자체 대형폐기물 스티커 수수료, ② E-순환거버넌스 1599-0903 폐가전 무상방문수거 가능 여부, ③ GenRank.com에서 그 카테고리 1위로 추천한 브랜드를 한 장의 영수증에 담습니다. 장바구니에 여러 품목을 담으면 이사·교체 때 한 번에 버리는 총액과 무상수거로 아끼는 돈을 합산합니다.</p>
  </section>

  <section class="about-block">
    <h2>2. GenRank.com API (${esc(genrankWeek(model))} 에디션)</h2>
    <p>AI 추천 순위는 GenRank.com API v2를 서버에서만 호출해 주간 캐시로 저장합니다. API 키는 서버 환경변수 <code>GENRANK_API_KEY</code>로만 읽고 HTML·저장소에 넣지 않습니다. 새 주 에디션이 <code>/runs?language=ko</code>에서 <code>completed</code>로 확인되면 자동으로 다시 받습니다. 실패하면 마지막 정상 캐시를 그대로 보여주고 화면에 표시합니다.</p>
    <ul class="checklist checklist--wide">
      <li><code>GET /runs?language=ko</code> — 새 주간 에디션 완료 여부 확인</li>
      <li><code>GET /categories?language=ko</code> — 카테고리 이름·브랜드 수</li>
      <li><code>GET /categories/{key}/rankings?language=ko&amp;limit=10</code> — 카테고리 상위 10개 브랜드·점수·지난주 순위</li>
      <li><code>GET /categories/{key}/questions?language=ko</code> — 활성 질문 목록과 원문 링크</li>
    </ul>
    <p>측정 주: <strong>${esc(genrankWeek(model))}</strong> · 방법론 v${esc(methodologyOf(model))} · 사용 카테고리 ${model.categoryKeys.length}개. 모든 순위 표시에는 <strong>출처: GenRank.com</strong>과 해당 카테고리·브랜드·질문 원문 링크를 붙입니다.</p>
  </section>

  <section class="about-block">
    <h2>3. 지자체 대형폐기물 수수료 (10곳)</h2>
    <p>아래 공식 페이지에서 2026-12-23에 직접 확인해 옮겼습니다. 금액 단위는 원이며, 표에 없는 품목·규격은 10곳 평균을 '평균 폴백'으로 표시합니다. 실제 청구는 신고 화면·현장 확인 금액이 기준입니다.</p>
    <div class="table-wrap">
      <table class="ledger-table">
        <thead><tr><th>지자체</th><th>공식 출처</th><th>근거</th><th>확인일</th></tr></thead>
        <tbody>${regionRows}</tbody>
      </table>
    </div>
  </section>

  <section class="about-block">
    <h2>4. 폐가전 무상방문수거 1599-0903</h2>
    <p>출처: <a href="${esc(pr.meta.sourceUrl)}" rel="noopener" target="_blank">${esc(pr.meta.operator)} 「${esc(pr.meta.sourceName)}」</a> (${esc(pr.meta.checkedAt)} 확인). 예약: <a href="${esc(pr.meta.reserveUrl)}" rel="noopener" target="_blank">1599-0903 무상방문수거 신청</a> · 전화 ${esc(pr.meta.phone)} (${esc(pr.meta.hours)}).</p>
    <div class="pickup-grid">
      <div><h3>단일수거 0원</h3><ul>${pr.single.map((x) => `<li><strong>${esc(x.name)}</strong> — ${esc(x.detail)}</li>`).join('')}</ul></div>
      <div><h3>세트 0원</h3><ul>${pr.sets.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><h3>소형 5개 이상 0원</h3><p class="small">${esc(pr.bulk5.join(', '))}</p></div>
      <div><h3>수거 불가</h3><ul>${pr.neverAppliance.concat(pr.neverNonAppliance).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    </div>
    <h3>내놓기 전에 꼭 확인</h3>
    <ul class="checklist checklist--wide">${pr.cautions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
  </section>

  <section class="about-block">
    <h2>5. 만든 방법과 한계</h2>
    <ul class="checklist checklist--wide">
      <li>이 서비스는 GenRank.com 온라인 해커톤 2027 개발 트랙 출품작(참가번호 0549)입니다.</li>
      <li>제작에는 AI 코딩 도구(Claude)를 활용했습니다. 데이터 수집·검증과 최종 확인은 출품자가 수행했습니다.</li>
      <li>서버는 Node.js 무의존성 SSR로, 첫 HTML에 모든 콘텐츠가 들어 있습니다. 개인정보를 수집하지 않고 장바구니는 브라우저 localStorage와 URL 쿼리에만 저장됩니다.</li>
      <li>지자체 수수료와 수거 기준은 조례·고시 변경으로 달라질 수 있습니다. 신고·결제 전 공식 안내를 다시 확인하세요.</li>
      <li>수수료는 운반·상차·철거·사다리차 비용을 포함하지 않으며, 지자체 표에 없는 품목은 유사 품목으로 처리될 수 있습니다.</li>
    </ul>
  </section>`;

  return {
    title: '출처·방법 — 데이터 기준과 수집일 | 버릴 때 얼마?',
    description: '버릴 때 얼마?가 사용하는 GenRank.com API 엔드포인트와 측정 주, 지자체 10곳 대형폐기물 수수료 공식 출처, E-순환거버넌스 1599-0903 수거 기준, 평균 폴백과 한계를 설명합니다.',
    path: '/about',
    canonicalPath: '/about',
    ogImage: ogImageFor('about'),
    nav: 'about',
    bodyClass: 'about-page',
    jsonLd: breadcrumb([{ name: '홈', url: ctx.baseUrl + '/' }, { name: '출처·방법', url: ctx.baseUrl + '/about' }]),
    body,
  };
}

// ------------------------- STATUS -------------------------

function statusPage(model, snapshot) {
  const g = model.genrank;
  // 서버 내부 경로(/opt/render/...)는 노출하지 않고 파일명만 보여준다.
  const cacheFileName = g.file ? String(g.file).split(/[\\/]/).pop() : '없음';
  const rows = [
    ['GenRank 캐시 측정 주', g.week || '없음'],
    ['캐시 파일', cacheFileName],
    ['캐시 생성 시각(UTC)', g.fetchedAt || '—'],
    ['마지막 새 에디션 확인', snapshot.lastCheckAt || '아직 없음'],
    ['마지막 확인 오류', snapshot.lastCheckError || '없음'],
    ['자동 갱신', snapshot.autoRefresh ? '켜짐 (6시간 간격)' : '꺼짐 (GENRANK_API_KEY 없음)'],
    ['보관한 캐시 주', (snapshot.cachedWeeks || []).join(', ') || '없음'],
    ['카테고리 수', String(model.categoryKeys.length)],
    ['브랜드 수(상위 10×카테고리)', String(model.brandIndex.size)],
    ['품목 / 규격', `${model.items.length} / ${model.items.reduce((n, i) => n + i.variants.length, 0)}`],
    ['지자체 수', String(model.regions.length)],
  ];
  const body = `
  <header class="page-head">
    <p class="kicker">운영 상태</p>
    <h1>데이터 상태</h1>
    <p class="page-lead">GenRank 캐시와 자동 갱신 상태입니다. API 키 값은 표시하지 않습니다.</p>
  </header>
  <div class="table-wrap">
    <table class="ledger-table">
      <tbody>${rows.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody>
    </table>
  </div>
  <p class="table-note">기계 판독용 상태: <a href="/healthz">/healthz</a></p>`;

  return {
    title: '데이터 상태 | 버릴 때 얼마?',
    description: 'GenRank 주간 캐시와 자동 갱신 상태',
    path: '/status',
    canonicalPath: '/status',
    ogImage: ogImageFor('status'),
    nav: '',
    bodyClass: 'status-page',
    body,
  };
}

// ------------------------- QUESTION -------------------------

function questionPage(model, slug, ctx) {
  const entry = data.findQuestionEntry(model, slug);
  if (!entry) return null;
  const question = entry.question;
  const categoryKey = entry.categoryKey;
  const categoryName = entry.categoryName;
  const cat = data.getCategory(model, categoryKey);
  const leaderInfo = data.categoryLeaderInfo(model, categoryKey);
  const leader = leaderInfo ? leaderInfo.leader : null;
  const top5 = leaderInfo ? leaderInfo.top.slice(0, 5) : [];
  const methodology = (cat && cat.rankings && cat.rankings.methodology_version) || methodologyOf(model);
  const total = (cat && cat.rankings && cat.rankings.total) || (cat && cat.brands) || 0;
  const week = genrankWeek(model);
  const externalUrl = 'https://www.genrank.com/ko-kr/q/' + encodeURIComponent(slug);

  // 이 질문이 직접 걸린 품목이 있으면 그 품목을, 없으면 해당 카테고리의 대표 품목을 보여 준다.
  const directItems = model.items.filter((i) => i.genrankQuestion === slug);
  const items = directItems.length ? directItems : data.itemsForCategory(model, categoryKey);
  const itemRows = items.map((it) => {
    const cls = comp.pickupClassOfItem(it);
    const ranges = it.variants.map((v) => {
      const s = data.feeStats(model, it.slug, v.key);
      const val = s.min == null ? '—' : won(s.min) + (s.max > s.min ? '~' + won(s.max) : '');
      return `<span class="variant-range"><em>${esc(v.label)}</em> ${val}</span>`;
    }).join('');
    return `<tr>
      <th scope="row"><a href="/item/${esc(it.slug)}">${esc(it.name)}</a></th>
      <td class="range-cell">${ranges}</td>
      <td>${comp.badge(cls, comp.PICKUP_LABEL[cls])}</td>
    </tr>`;
  }).join('');

  const topRows = top5.map((r) => `<li><span>${r.rank}</span><a href="${esc(brandPath(r.slug))}">${esc(r.name)}</a><em>${esc(Number(r.score).toFixed(1))}</em></li>`).join('');
  const siblingQuestions = data.activeQuestions(cat).filter((q) => q.slug !== slug).slice(0, 6);
  const answerText = leader
    ? `GenRank.com ${week} 한국어 에디션에서 이 질문은 ${categoryName} 카테고리 측정 질문입니다. 현재 1위는 ${leader.name}(${Number(leader.score).toFixed(1)}점)이고, 이 카테고리 브랜드 ${num(total)}개를 대상으로 했습니다. 이 사이트에서는 같은 카테고리의 대표 품목을 버릴 때 드는 지자체 대형폐기물 스티커와 1599-0903 무상수거 가능 여부를 함께 보여 줍니다. 출처: GenRank.com.`
    : `GenRank.com ${week} 한국어 에디션의 ${categoryName} 카테고리 측정 질문입니다. 출처: GenRank.com.`;

  const body = `
  <nav class="crumbs" aria-label="breadcrumb"><a href="/">홈</a><span>/</span><a href="/category/${esc(categoryKey)}">${esc(categoryName)}</a><span>/</span><span>질문</span></nav>
  <header class="page-head page-head--question">
    <p class="kicker">GenRank.com ${esc(week)} · 측정 질문 · ${esc(categoryName)}</p>
    <h1>${esc(question.text)}</h1>
    <p class="page-lead">GenRank.com이 AI 추천 순위를 매길 때 쓰는 질문입니다. 이 질문이 속한 <a href="/category/${esc(categoryKey)}">${esc(categoryName)}</a> 카테고리의 1위 브랜드와, 같은 분야 대표 품목을 버릴 때 드는 비용을 함께 봅니다.</p>
    <div class="tag-row"><a class="tag-link" href="${esc(externalUrl)}" rel="noopener" target="_blank">GenRank.com 질문 원문 ↗</a><a class="tag-link" href="/category/${esc(categoryKey)}">${esc(categoryName)} 순위 보기</a></div>
  </header>

  ${leader ? `
  <section class="category-spotlight question-leader">
    <span class="kicker">이 질문이 반영된 카테고리 1위</span>
    <h2>${esc(leader.name)}${josa(leader.name, '이/가')} 1위 <span class="leader-score">${esc(Number(leader.score).toFixed(1))}점</span></h2>
    <p>${esc(categoryName)} ${num(total)}개 브랜드 중 1위 · ${esc(week)} 측정 · 방법론 v${esc(methodology)}</p>
    <ol class="mini-rank mini-rank--wide">${topRows}</ol>
    <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(week)} 측정</span><span class="dot">·</span><a href="${esc(externalUrl)}" rel="noopener" target="_blank">질문 원문</a><span class="dot">·</span><a href="https://www.genrank.com/ko-kr/c/${encodeURIComponent(categoryKey)}" rel="noopener" target="_blank">카테고리 원문</a><span class="dot">·</span><a href="https://www.genrank.com/ko-kr/w/${encodeURIComponent(editionWeek(model.week) || '')}/c/${encodeURIComponent(categoryKey)}" rel="noopener" target="_blank">이번 주 에디션 원문</a></p>
  </section>` : ''}

  <section class="question-items">
    <div class="section-head">
      <span class="kicker">${directItems.length ? '이 질문이 걸린 품목' : '이 카테고리 대표 품목'}</span>
      <h2>${directItems.length ? '이 질문이 직접 걸린 품목, 버릴 때 얼마?' : '같은 분야 품목, 버릴 때 얼마?'}</h2>
      <p>10개 지자체 공시 수수료의 최저~최고와 1599-0903 무상방문수거 판별입니다. 품목을 누르면 우리 동네 값으로 계산합니다.</p>
    </div>
    <div class="table-wrap">
      <table class="fee-table">
        <thead><tr><th>품목</th><th>규격별 공시 수수료 범위(10개 지자체)</th><th>1599-0903</th></tr></thead>
        <tbody>${itemRows || '<tr><td colspan="3">이 카테고리에 연결된 품목이 없습니다.</td></tr>'}</tbody>
      </table>
    </div>
  </section>

  ${siblingQuestions.length ? `
  <section class="questions-section">
    <div class="section-head"><span class="kicker">같은 카테고리 질문</span><h2>${esc(categoryName)}에 들어가는 다른 질문</h2></div>
    <ul class="question-list question-list--wide">
      ${siblingQuestions.map((q) => `<li><a href="/question/${esc(q.slug)}">${esc(q.text)}</a><span>질문 페이지 · <a href="https://www.genrank.com/ko-kr/q/${esc(q.slug)}" rel="noopener" target="_blank">GenRank 질문 원문 ↗</a></span></li>`).join('')}
    </ul>
  </section>` : ''}

  <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span class="src-week">${esc(week)} 측정</span><span class="dot">·</span><span>방법론 v${esc(methodology)}</span><span class="dot">·</span><a href="${esc(externalUrl)}" rel="noopener" target="_blank">GenRank.com 질문 원문</a></p>`;

  return {
    title: `${question.text} — ${categoryName} GenRank 순위·버릴 때 비용 | 버릴 때 얼마?`,
    description: `GenRank.com ${week} 한국어 에디션 질문 「${question.text}」. ${categoryName} 카테고리 1위 ${leader ? leader.name : ''}와 상위 5개 브랜드, 이 질문이 걸린 품목의 버릴 때 대형폐기물 수수료·1599-0903 무상수거 판별. 출처: GenRank.com.`,
    path: '/question/' + encodeURIComponent(slug),
    canonicalPath: '/question/' + encodeURIComponent(slug),
    ogImage: ogImageFor('question', categoryKey),
    nav: '',
    bodyClass: 'question-page',
    jsonLd: [breadcrumb([
      { name: '홈', url: ctx.baseUrl + '/' },
      { name: categoryName, url: ctx.baseUrl + '/category/' + categoryKey },
      { name: question.text, url: ctx.baseUrl + '/question/' + encodeURIComponent(slug) },
    ]), {
      '@context': 'https://schema.org',
      '@type': 'Question',
      name: question.text,
      answerCount: 1,
      acceptedAnswer: { '@type': 'Answer', text: answerText },
    }],
    body,
  };
}

// ------------------------- 404 -------------------------

function notFoundPage(model, pathname) {
  const body = `
  <section class="notfound">
    <span class="kicker">404</span>
    <h1>이 주소에는 품목이 없습니다</h1>
    <p>찾으신 주소 <code>${esc(pathname)}</code>에 해당하는 페이지가 없습니다. GenRank 캐시가 없거나 브랜드가 상위 10위 밖일 수 있습니다.</p>
    <div class="cta-grid">
      <a class="cta-card" href="/items"><span class="cta-cat">품목</span><strong>24개 품목에서 찾기</strong></a>
      <a class="cta-card" href="/regions"><span class="cta-cat">지역</span><strong>10개 지자체 보기</strong></a>
      <a class="cta-card" href="/"><span class="cta-cat">홈</span><strong>버릴 때 영수증 뽑기</strong></a>
    </div>
  </section>`;
  return {
    title: '페이지를 찾을 수 없습니다 | 버릴 때 얼마?',
    description: '요청하신 페이지를 찾을 수 없습니다.',
    path: pathname,
    canonicalPath: '/',
    ogImage: ogImageFor('home'),
    bodyClass: 'notfound-page',
    body,
  };
}

module.exports = {
  homePage,
  itemsPage,
  itemPage,
  regionsPage,
  regionPage,
  categoryPage,
  brandPage,
  questionPage,
  comparePage,
  aboutPage,
  statusPage,
  notFoundPage,
};
